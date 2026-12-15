'use server';

import { headers } from 'next/headers';
import type { Prisma } from '@/app/generated/prisma/client';
import {
  EmploymentType,
  JobSearchRunStatus,
  PortalProvider,
  PortalSearchRunStatus,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';
import { hasSearchTextFilters } from '@/features/job-search/matching/has-configured-preferences';
import { matchJobToPreferences } from '@/features/job-search/matching/match-job-to-preferences';
import { getJobProviderAdapter, hasJobProviderAdapter } from '@/features/job-search/providers';
import { fetchProviderJobsWithFallback } from '@/features/job-search/providers/fetch-provider-jobs';
import { detectJobProvider } from '@/lib/portals/detect-job-provider';
import { ProviderAdapterError } from '@/features/job-search/providers/types';
import type { NormalizedProviderJob } from '@/features/job-search/providers/types';
import type { JobSearchProgressResponse } from '@/features/job-search/types';
import { isSearchablePortalStatus } from '@/lib/portals/is-searchable-portal-status';
import { getValidCityValues, hasTechHubCoverage, isValidCountryCode } from '@/lib/locations/server';
import { normalizeCareerUrl } from '@/lib/portals/normalize-career-url';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

const MAX_INTERACTIVE_PORTALS = 30;
const MAX_GUEST_PORTALS = 15;
const GUEST_PORTAL_TIMEOUT_MS = 180_000;

type GuestJobSearchResult =
  | { ok: true; progress: JobSearchProgressResponse }
  | { ok: false; message: string };

export type CreateJobSearchRunResult =
  | {
      ok: true;
      searchRunId: string;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

function normalizePortalIds(
  value: unknown,
  maxPortals = MAX_INTERACTIVE_PORTALS,
  allowEmpty = false,
) {
  if (
    !Array.isArray(value) ||
    (!allowEmpty && value.length === 0) ||
    value.length > maxPortals
  ) {
    return null;
  }

  const portalIds: string[] = [];

  for (const portalId of value) {
    if (typeof portalId !== 'string' || !portalId.trim()) {
      return null;
    }

    portalIds.push(portalId.trim());
  }

  return [...new Set(portalIds)];
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
) {
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex++;
        await worker(items[index], index);
      }
    }),
  );
}

export async function searchJobsAsGuest(input: {
  portalIds: unknown;
  customPortals: unknown;
  filters: unknown;
}): Promise<GuestJobSearchResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.emailVerified) {
    return { ok: false, message: 'Use the account search for signed-in users.' };
  }

  const portalIds = normalizePortalIds(input.portalIds, MAX_GUEST_PORTALS, true);
  if (!portalIds) {
    return { ok: false, message: `Select up to ${MAX_GUEST_PORTALS} portals.` };
  }

  if (!Array.isArray(input.customPortals) || input.customPortals.length > MAX_GUEST_PORTALS) {
    return { ok: false, message: 'The selected custom portals are invalid.' };
  }

  const customPortals: Array<{ id: string; companyName: string; url: string }> = [];
  for (const value of input.customPortals) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, message: 'The selected custom portals are invalid.' };
    }
    const entry = value as Record<string, unknown>;
    if (
      typeof entry.id !== 'string' || !/^[\w-]{1,80}$/.test(entry.id) ||
      typeof entry.companyName !== 'string' || !entry.companyName.trim() || entry.companyName.length > 120 ||
      typeof entry.url !== 'string' || entry.url.length > 2048
    ) {
      return { ok: false, message: 'The selected custom portals are invalid.' };
    }
    const normalizedUrl = normalizeCareerUrl(entry.url);
    if (!normalizedUrl.ok) {
      return { ok: false, message: normalizedUrl.error };
    }
    customPortals.push({
      id: entry.id,
      companyName: entry.companyName.trim(),
      url: normalizedUrl.canonicalUrl,
    });
  }

  if (
    portalIds.length + customPortals.length === 0 ||
    portalIds.length + customPortals.length > MAX_GUEST_PORTALS ||
    new Set(customPortals.map((portal) => portal.id)).size !== customPortals.length ||
    customPortals.some((portal) => portalIds.includes(portal.id))
  ) {
    return { ok: false, message: `Select between 1 and ${MAX_GUEST_PORTALS} portals.` };
  }

  const filters = normalizeFilters(input.filters);
  if (!filters) {
    return { ok: false, message: 'Add at least one job title, keyword, or skill and check your search criteria.' };
  }

  try {
    const catalogPortals = await prisma.careerPortal.findMany({
      where: { id: { in: portalIds }, companyId: { not: null } },
      select: {
        id: true,
        canonicalUrl: true,
        status: true,
        provider: true,
        providerKey: true,
        company: { select: { name: true } },
      },
    });

    if (catalogPortals.length !== portalIds.length) {
      return { ok: false, message: 'One or more selected portals are unavailable for guest search.' };
    }

    if (catalogPortals.some((portal) =>
      !isSearchablePortalStatus(portal.status) ||
      (portal.provider !== null &&
        (!portal.providerKey?.trim() ||
          !hasJobProviderAdapter(portal.provider))),
    )) {
      return { ok: false, message: 'One or more selected portals are not ready for searching.' };
    }

    const portals = [
      ...catalogPortals.map((portal) => ({
        id: portal.id,
        canonicalUrl: portal.canonicalUrl,
        provider: portal.provider ?? PortalProvider.STRUCTURED_WEB,
        providerKey:
          portal.provider && portal.providerKey?.trim()
            ? portal.providerKey.trim()
            : portal.canonicalUrl,
        companyName: portal.company?.name ?? new URL(portal.canonicalUrl).hostname,
      })),
      ...customPortals.map((portal) => {
        let detected = null;

        try {
          detected = detectJobProvider(portal.url);
        } catch {
          detected = null;
        }

        return {
          id: portal.id,
          canonicalUrl: detected?.canonicalUrl ?? portal.url,
          provider: detected?.provider ?? PortalProvider.STRUCTURED_WEB,
          providerKey: detected?.providerKey ?? portal.url,
          companyName: portal.companyName,
        };
      }),
    ];

    type GuestPortal = (typeof portals)[number];
    type GuestMatch = { portal: GuestPortal; job: NormalizedProviderJob; score: number; reasons: string[] };
    const matches: GuestMatch[] = [];
    const matchedCounts = new Array<number>(portals.length).fill(0);
    const portalResults: JobSearchProgressResponse['portals'] = new Array(portals.length);
    const preferences = filters;

    await runWithConcurrency(portals, 4, async (portal, index) => {
      const startedAt = new Date().toISOString();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), GUEST_PORTAL_TIMEOUT_MS);
      const companyName = portal.companyName;
      try {
        const provider = getJobProviderAdapter(portal.provider);
        let jobsToMatch: NormalizedProviderJob[];

        try {
          const { result: response } = await fetchProviderJobsWithFallback(
            provider,
            {
              providerKey: portal.providerKey,
              companyName,
              signal: controller.signal,
              fallbackUrl: portal.canonicalUrl,
            },
          );
          jobsToMatch = response.jobs;
        } catch (error) {
          const isNonRetryableConfigError =
            error instanceof ProviderAdapterError &&
            (error.code === 'INVALID_CONFIGURATION' ||
              error.code === 'UNSUPPORTED_PROVIDER');

          if (isNonRetryableConfigError) {
            throw error;
          }

          const cachedJobs = await prisma.jobPosting.findMany({
            where: {
              portalId: portal.id,
              isActive: true,
            },
            select: {
              sourceJobId: true,
              title: true,
              companyName: true,
              department: true,
              descriptionText: true,
              locationText: true,
              countryCode: true,
              cities: true,
              workMode: true,
              employmentType: true,
              seniorityLevel: true,
              minExperienceYears: true,
              maxExperienceYears: true,
              skills: true,
              applicationUrl: true,
              publishedAt: true,
            },
          });

          jobsToMatch = cachedJobs;
        }

        for (const job of jobsToMatch) {
          const match = matchJobToPreferences(job, preferences);
          if (!match.matches) continue;
          matchedCounts[index] += 1;
          matches.push({ portal, job, score: match.score, reasons: match.reasons });
        }
        portalResults[index] = {
          portalId: portal.id,
          name: companyName,
          url: portal.canonicalUrl,
          status: PortalSearchRunStatus.COMPLETED,
          attemptCount: 1,
          jobsFound: jobsToMatch.length,
          matchedJobsCount: matchedCounts[index],
          errorCode: null,
          errorMessage: null,
          startedAt,
          completedAt: new Date().toISOString(),
        };
      } catch (error) {
        const timedOut = controller.signal.aborted;
        portalResults[index] = {
          portalId: portal.id,
          name: companyName,
          url: portal.canonicalUrl,
          status: timedOut ? PortalSearchRunStatus.TIMED_OUT : PortalSearchRunStatus.FAILED,
          attemptCount: 1,
          jobsFound: 0,
          errorCode: error instanceof ProviderAdapterError ? error.code : timedOut ? 'REQUEST_ABORTED' : 'UPSTREAM_UNAVAILABLE',
          errorMessage: timedOut ? 'The portal search timed out.' : 'Could not search this portal right now.',
          startedAt,
          completedAt: new Date().toISOString(),
        };
      } finally {
        clearTimeout(timeout);
      }
    });

    matches.sort((first, second) =>
      second.score - first.score ||
      (second.job.publishedAt?.getTime() ?? 0) - (first.job.publishedAt?.getTime() ?? 0),
    );
    const results: JobSearchProgressResponse['results'] = matches.slice(0, 1_500).map(({ portal, job, score, reasons }) => ({
      id: `guest:${portal.id}:${job.sourceJobId}`,
      portalId: portal.id,
      title: job.title,
      companyName: job.companyName || portal.companyName || 'Unknown company',
      department: job.department,
      locationText: job.locationText,
      workMode: job.workMode,
      employmentType: job.employmentType,
      seniorityLevel: job.seniorityLevel,
      applicationUrl: job.applicationUrl,
      publishedAt: job.publishedAt?.toISOString() ?? null,
      matchScore: score,
      matchReasons: reasons,
      discoveredAt: new Date().toISOString(),
      isSaved: false,
    }));
    const failedPortalCount = portalResults.filter((portal) =>
      portal.status === PortalSearchRunStatus.FAILED || portal.status === PortalSearchRunStatus.TIMED_OUT,
    ).length;
    const now = new Date().toISOString();

    return {
      ok: true,
      progress: {
        run: {
          id: `guest:${crypto.randomUUID()}`,
          status: failedPortalCount === portals.length
            ? JobSearchRunStatus.FAILED
            : failedPortalCount > 0
              ? JobSearchRunStatus.PARTIAL
              : JobSearchRunStatus.COMPLETED,
          portalCount: portals.length,
          resultCount: results.length,
          createdAt: now,
          startedAt: now,
          completedAt: now,
        },
        portals: portalResults,
        results,
      },
    };
  } catch (error) {
    console.error('Guest job search failed:', error);
    return { ok: false, message: 'We could not search jobs right now. Please try again.' };
  }
}

function normalizeFilters(value: unknown): JobPreferencesInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const list = (field: string) => input[field];
  const stringLists = ['jobTitles', 'keywords', 'skills', 'cities'] as const;
  for (const field of stringLists) {
    const entries = list(field);
    if (!Array.isArray(entries) || entries.length > (field === 'cities' ? 10 : 20) || entries.some((entry) => typeof entry !== 'string' || !entry.trim() || entry.length > 80)) return null;
  }
  const unique = (entries: unknown[]) => [...new Map((entries as string[]).map((entry) => [entry.trim().toLocaleLowerCase(), entry.trim()])).values()];
  const workModes = list('workModes');
  const employmentTypes = list('employmentTypes');
  const seniorityLevels = list('seniorityLevels');
  if (!Array.isArray(workModes) || workModes.some((entry) => !Object.values(WorkMode).includes(entry as never))) return null;
  if (!Array.isArray(employmentTypes) || employmentTypes.length > 3 || employmentTypes.some((entry) => !Object.values(EmploymentType).includes(entry as never))) return null;
  if (!Array.isArray(seniorityLevels) || seniorityLevels.length > 3 || seniorityLevels.some((entry) => !Object.values(SeniorityLevel).includes(entry as never))) return null;
  const min = input.minExperienceYears;
  const max = input.maxExperienceYears;
  const validExperience = (entry: unknown) => entry === null || (typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry <= 50);
  if (!validExperience(min) || !validExperience(max) || (min !== null && max !== null && (min as number) > (max as number))) return null;
  const countryCode = input.countryCode;
  if (countryCode !== null && typeof countryCode !== 'string') return null;
  const normalizedCountry = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() || null : null;
  if (normalizedCountry && (!isValidCountryCode(normalizedCountry) || !hasTechHubCoverage(normalizedCountry))) return null;
  const cities = unique(list('cities') as string[]);
  if (cities.length && (!normalizedCountry || cities.some((city) => !getValidCityValues(normalizedCountry).has(city)))) return null;
  const jobTitles = unique(list('jobTitles') as string[]);
  const normalizedFilters: JobPreferencesInput = {
    jobTitles,
    keywords: unique(list('keywords') as string[]),
    skills: unique(list('skills') as string[]),
    countryCode: normalizedCountry,
    cities,
    workModes: [...new Set(workModes)] as JobPreferencesInput['workModes'],
    minExperienceYears: min as number | null,
    maxExperienceYears: max as number | null,
    employmentTypes: [...new Set(employmentTypes)] as JobPreferencesInput['employmentTypes'],
    seniorityLevels: [...new Set(seniorityLevels)] as JobPreferencesInput['seniorityLevels'],
  };
  if (!hasSearchTextFilters(normalizedFilters)) return null;
  return normalizedFilters;
}

export async function createJobSearchRun(input: {
  portalIds: unknown;
  filters: unknown;
}): Promise<CreateJobSearchRunResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to search jobs.',
    };
  }

  const portalIds = normalizePortalIds(input.portalIds);

  if (!portalIds) {
    return {
      ok: false,
      message: `Select between 1 and ${MAX_INTERACTIVE_PORTALS} portals.`,
    };
  }

  const filters = normalizeFilters(input.filters);
  if (!filters) return { ok: false, message: 'Add at least one job title, keyword, or skill and check your search criteria.' };

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const portals = await tx.careerPortal.findMany({
          where: {
            id: {
              in: portalIds,
            },
            OR: [
              {
                companyId: {
                  not: null,
                },
              },
              {
                privatePortalEntries: {
                  some: {
                    userId: session.user.id,
                  },
                },
              },
            ],
          },
          select: {
            id: true,
            status: true,
            provider: true,
            providerKey: true,
          },
        });

        if (portals.length !== portalIds.length) {
          return {
            kind: 'unavailable-portals' as const,
          };
        }

        const hasUnsearchablePortal = portals.some(
          (portal) =>
            !isSearchablePortalStatus(portal.status) ||
            (portal.provider !== null &&
              (!portal.providerKey?.trim() ||
                !hasJobProviderAdapter(portal.provider))),
        );

        if (hasUnsearchablePortal) {
          return {
            kind: 'unsupported-portals' as const,
          };
        }

        const preferenceSnapshot = {
          jobTitles: filters.jobTitles,
          keywords: filters.keywords,
          skills: filters.skills,
          countryCode: filters.countryCode,
          cities: filters.cities,
          workModes: filters.workModes,
          minExperienceYears: filters.minExperienceYears,
          maxExperienceYears: filters.maxExperienceYears,
          employmentTypes: filters.employmentTypes,
          seniorityLevels: filters.seniorityLevels,
        } satisfies Prisma.InputJsonObject;

        const searchRun = await tx.jobSearchRun.create({
          data: {
            userId: session.user.id,
            preferenceSnapshot,
            portalCount: portalIds.length,
            portalRuns: {
              create: portalIds.map((portalId) => ({
                portalId,
              })),
            },
          },
          select: {
            id: true,
          },
        });

        return {
          kind: 'created' as const,
          searchRunId: searchRun.id,
        };
      },
      {
        isolationLevel: 'Serializable',
      },
    );

    if (result.kind === 'unavailable-portals') {
      return {
        ok: false,
        message:
          'One or more selected portals are no longer available to your account.',
      };
    }

    if (result.kind === 'unsupported-portals') {
      return {
        ok: false,
        message:
          'One or more selected portals are not ready for automated searching yet.',
      };
    }

    return {
      ok: true,
      searchRunId: result.searchRunId,
      message: 'Job search created.',
    };
  } catch (error) {
    console.error('Failed to create job search run:', error);

    return {
      ok: false,
      message: 'We could not create this job search. Please try again.',
    };
  }
}
