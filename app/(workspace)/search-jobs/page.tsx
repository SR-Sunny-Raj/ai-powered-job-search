import Link from 'next/link';
import { Suspense } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { PortalStatus } from '@/app/generated/prisma/enums';
import { SearchJobsPortalSelector } from '@/features/job-search/components/search-jobs-portal-selector';
import { hasJobProviderAdapter } from '@/features/job-search/providers';
import { isSearchablePortalStatus } from '@/lib/portals/is-searchable-portal-status';
import { getJobSearchProgress } from '@/features/job-search/server/get-job-search-progress';
import type { SearchPortalOption } from '@/features/job-search/types';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import type { WorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';
import { getCountryOptions } from '@/lib/locations/server';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';

const emptyFilters: JobPreferencesInput = {
  jobTitles: [], keywords: [], skills: [], countryCode: null, cities: [],
  workModes: [], minExperienceYears: null, maxExperienceYears: null,
  employmentTypes: [], seniorityLevels: [],
};

export default function SearchJobsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-6xl space-y-6">
          <div className="h-24 animate-pulse rounded-2xl bg-muted" />
          <div
            aria-label="Loading search portal selection"
            className="h-72 animate-pulse rounded-2xl bg-muted"
          />
        </div>
      }
    >
      <SearchJobsContent />
    </Suspense>
  );
}

async function SearchJobsContent() {
  const viewer = await getWorkspaceViewer();

  return (
    <SearchJobsLayout isGuest={viewer.kind === 'guest'}>
      <SearchJobsPortalOptions viewer={viewer} />
    </SearchJobsLayout>
  );
}

async function SearchJobsPortalOptions({
  viewer,
}: {
  viewer: WorkspaceViewer;
}) {
  if (viewer.kind === 'guest') {
    const catalogPortals = await prisma.careerPortal.findMany({
      where: {
        companyId: {
          not: null,
        },
      },
      select: {
        id: true,
        canonicalUrl: true,
        status: true,
        provider: true,
        providerKey: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    const sortedPortals: SearchPortalOption[] = catalogPortals
      .map((portal) => ({
        id: portal.id,
        name: portal.company?.name ?? new URL(portal.canonicalUrl).hostname,
        url: portal.canonicalUrl,
        source: 'catalog' as const,
        following: false,
        quickSearchSelected: false,
        recommended: false,
        searchable:
          isSearchablePortalStatus(portal.status) &&
          (portal.provider === null ||
            (Boolean(portal.providerKey?.trim()) &&
              hasJobProviderAdapter(portal.provider))),
        coverage:
          portal.status === PortalStatus.PARTIAL
            ? ('partial' as const)
            : portal.status === PortalStatus.SUPPORTED
              ? ('reliable' as const)
              : ('unavailable' as const),
      }))
      .sort(
        (firstPortal, secondPortal) =>
          firstPortal.name.localeCompare(secondPortal.name) ||
          firstPortal.url.localeCompare(secondPortal.url),
      );

    const recommendedIds = new Set(
      sortedPortals
        .filter((portal) => portal.searchable)
        .slice(0, 5)
        .map((portal) => portal.id),
    );

    const portals = sortedPortals.map((portal) => ({
      ...portal,
      recommended: recommendedIds.has(portal.id),
    }));

    return (
      <SearchJobsPortalSelector
        viewer="guest"
        portals={portals}
        initialProgress={null}
        initialFilters={emptyFilters}
        jobPreferences={null}
        countryOptions={getCountryOptions()}
      />
    );
  }

  const userId = viewer.user.id;

  const [databasePortals, initialProgress, savedPreferences, latestRun] =
    await Promise.all([
    prisma.careerPortal.findMany({
      where: {
        OR: [
          {
            companyId: {
              not: null,
            },
          },
          {
            privatePortalEntries: {
              some: {
                userId,
              },
            },
          },
        ],
      },
      select: {
        id: true,
        canonicalUrl: true,
        status: true,
        provider: true,
        providerKey: true,
        company: {
          select: {
            name: true,
          },
        },
        privatePortalEntries: {
          where: {
            userId,
          },
          take: 1,
          select: {
            companyName: true,
          },
        },
        follows: {
          where: {
            userId,
          },
          take: 1,
          select: {
            createdAt: true,
          },
        },
        quickSearchSelections: {
          where: {
            userId,
          },
          take: 1,
          select: {
            createdAt: true,
          },
        },
      },
    }),
    getJobSearchProgress({ userId }),
    prisma.jobPreference.findUnique({ where: { userId } }),
    prisma.jobSearchRun.findFirst({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { preferenceSnapshot: true },
    }),
  ]);

  const snapshot =
    latestRun?.preferenceSnapshot &&
    typeof latestRun.preferenceSnapshot === 'object' &&
    !Array.isArray(latestRun.preferenceSnapshot)
      ? (latestRun.preferenceSnapshot as Partial<JobPreferencesInput>)
      : null;

  const initialFilters: JobPreferencesInput = snapshot
    ? {
        jobTitles: Array.isArray(snapshot.jobTitles) ? snapshot.jobTitles : [],
        keywords: Array.isArray(snapshot.keywords) ? snapshot.keywords : [],
        skills: Array.isArray(snapshot.skills) ? snapshot.skills : [],
        countryCode:
          typeof snapshot.countryCode === 'string' ? snapshot.countryCode : null,
        cities: Array.isArray(snapshot.cities) ? snapshot.cities : [],
        workModes: Array.isArray(snapshot.workModes) ? snapshot.workModes : [],
        minExperienceYears:
          typeof snapshot.minExperienceYears === 'number'
            ? snapshot.minExperienceYears
            : null,
        maxExperienceYears:
          typeof snapshot.maxExperienceYears === 'number'
            ? snapshot.maxExperienceYears
            : null,
        employmentTypes: Array.isArray(snapshot.employmentTypes)
          ? snapshot.employmentTypes
          : [],
        seniorityLevels: Array.isArray(snapshot.seniorityLevels)
          ? snapshot.seniorityLevels
          : [],
      }
    : emptyFilters;

  const jobPreferences: JobPreferencesInput | null = savedPreferences
    ? {
        jobTitles: savedPreferences.jobTitles,
        keywords: savedPreferences.keywords,
        skills: savedPreferences.skills,
        countryCode: savedPreferences.countryCode,
        cities: savedPreferences.cities,
        workModes: savedPreferences.workModes,
        minExperienceYears: savedPreferences.minExperienceYears,
        maxExperienceYears: savedPreferences.maxExperienceYears,
        employmentTypes: savedPreferences.employmentTypes,
        seniorityLevels: savedPreferences.seniorityLevels,
      }
    : emptyFilters;

  const starredPortalIds = new Set(
    databasePortals
      .filter(
        (portal) =>
          portal.quickSearchSelections.length > 0 &&
          isSearchablePortalStatus(portal.status) &&
          (portal.provider === null ||
            (Boolean(portal.providerKey?.trim()) &&
              hasJobProviderAdapter(portal.provider))),
      )
      .map((portal) => portal.id),
  );

  const fallbackRecommendedIds = new Set(
    databasePortals
      .filter((portal) => portal.follows.length > 0)
      .filter(
        (portal) =>
          isSearchablePortalStatus(portal.status) &&
          (portal.provider === null ||
            (Boolean(portal.providerKey?.trim()) &&
              hasJobProviderAdapter(portal.provider))),
      )
      .sort((firstPortal, secondPortal) => {
        const firstDate = firstPortal.follows[0]?.createdAt.getTime() ?? 0;
        const secondDate = secondPortal.follows[0]?.createdAt.getTime() ?? 0;

        return secondDate - firstDate;
      })
      .slice(0, 10)
      .map((portal) => portal.id),
  );

  const recommendedIds =
    starredPortalIds.size > 0 ? starredPortalIds : fallbackRecommendedIds;

  const portals: SearchPortalOption[] = databasePortals
    .map((portal): SearchPortalOption => {
      const privateEntry = portal.privatePortalEntries[0];

      return {
        id: portal.id,
        name:
          privateEntry?.companyName ??
          portal.company?.name ??
          new URL(portal.canonicalUrl).hostname,
        url: portal.canonicalUrl,
        source: privateEntry ? 'private' : 'catalog',
        following: portal.follows.length > 0,
        quickSearchSelected: starredPortalIds.has(portal.id),
        recommended: recommendedIds.has(portal.id),
        searchable:
          isSearchablePortalStatus(portal.status) &&
          (portal.provider === null ||
            (Boolean(portal.providerKey?.trim()) &&
              hasJobProviderAdapter(portal.provider))),
        coverage:
          portal.status === PortalStatus.PARTIAL
            ? 'partial'
            : portal.status === PortalStatus.SUPPORTED
              ? 'reliable'
              : 'unavailable',
      };
    })
    .sort(
      (firstPortal, secondPortal) =>
        firstPortal.name.localeCompare(secondPortal.name) ||
        firstPortal.url.localeCompare(secondPortal.url),
    );

  return (
    <SearchJobsPortalSelector
      viewer="authenticated"
      portals={portals}
      initialProgress={initialProgress}
      initialFilters={initialFilters}
      jobPreferences={jobPreferences}
      countryOptions={getCountryOptions()}
    />
  );
}

function SearchJobsLayout({
  children,
  isGuest,
}: {
  children: React.ReactNode;
  isGuest: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
          <Search className="size-4" aria-hidden="true" />
          Search Jobs
        </p>

        {isGuest ? (
          <>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold tracking-tight">
                Discover your next role
              </h2>
              <span className="rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-mustard">
                Session only
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Set your filters and choose career portals to find matching roles.
              Your filters, results, and saved jobs are available for this
              session only.
            </p>
            <p className="mt-3 inline-flex items-start gap-2 rounded-xl bg-gold/10 px-3.5 py-2 text-xs font-medium leading-5 text-mustard sm:items-center">
              <Sparkles
                className="mt-0.5 size-3.5 shrink-0 sm:mt-0"
                aria-hidden="true"
              />
              <span>
                Take advantage of AI job-fit analysis and resume auto-fill after{' '}
                <Link
                  href="/sign-in"
                  className="font-semibold hover:text-foreground"
                >
                  signing in
                </Link>
                .
              </span>
            </p>
          </>
        ) : (
          <>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">
              Find jobs that fit your search
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Set your job filters and choose the career portals to search. You
              can also load your saved preferences; selecting a portal does not
              follow it or add it to background monitoring.
            </p>
          </>
        )}
      </header>

      {children}
    </div>
  );
}
