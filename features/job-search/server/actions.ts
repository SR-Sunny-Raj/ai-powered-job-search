'use server';

import { headers } from 'next/headers';
import type { Prisma } from '@/app/generated/prisma/client';
import { hasJobProviderAdapter } from '@/features/job-search/providers';
import { isSearchablePortalStatus } from '@/lib/portals/is-searchable-portal-status';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

const MAX_INTERACTIVE_PORTALS = 10;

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

function normalizePortalIds(value: unknown) {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_INTERACTIVE_PORTALS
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

export async function createJobSearchRun(input: {
  portalIds: unknown;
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

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const preferences = await tx.jobPreference.findUnique({
          where: {
            userId: session.user.id,
          },
          select: {
            jobTitles: true,
            keywords: true,
            skills: true,
            countryCode: true,
            cities: true,
            workModes: true,
            minExperienceYears: true,
            maxExperienceYears: true,
            employmentTypes: true,
            seniorityLevels: true,
          },
        });

        if (!preferences || preferences.jobTitles.length === 0) {
          return {
            kind: 'missing-preferences' as const,
          };
        }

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
            portal.provider === null ||
            !portal.providerKey?.trim() ||
            !hasJobProviderAdapter(portal.provider),
        );

        if (hasUnsearchablePortal) {
          return {
            kind: 'unsupported-portals' as const,
          };
        }

        const preferenceSnapshot = {
          jobTitles: preferences.jobTitles,
          keywords: preferences.keywords,
          skills: preferences.skills,
          countryCode: preferences.countryCode,
          cities: preferences.cities,
          workModes: preferences.workModes,
          minExperienceYears: preferences.minExperienceYears,
          maxExperienceYears: preferences.maxExperienceYears,
          employmentTypes: preferences.employmentTypes,
          seniorityLevels: preferences.seniorityLevels,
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

    if (result.kind === 'missing-preferences') {
      return {
        ok: false,
        message: 'Complete your job preferences before searching.',
      };
    }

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
