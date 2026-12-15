import type { Prisma } from '@/app/generated/prisma/client';
import type { JobSearchProgressResponse } from '@/features/job-search/types';
import { prisma } from '@/lib/db/prisma';

type GetJobSearchProgressInput = {
  userId: string;
  searchRunId?: string;
};

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => typeof entry === 'string')
  );
}

function getMatchReasons(value: Prisma.JsonValue | null) {
  return isStringArray(value) ? value : [];
}

export async function getJobSearchProgress({
  userId,
  searchRunId,
}: GetJobSearchProgressInput): Promise<JobSearchProgressResponse | null> {
  const searchRun = await prisma.jobSearchRun.findFirst({
    where: {
      userId,
      ...(searchRunId ? { id: searchRunId } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      status: true,
      portalCount: true,
      resultCount: true,
      createdAt: true,
      startedAt: true,
      completedAt: true,
      portalRuns: {
        orderBy: {
          portalId: 'asc',
        },
        select: {
          portalId: true,
          status: true,
          attemptCount: true,
          jobsFound: true,
          errorCode: true,
          errorMessage: true,
          startedAt: true,
          completedAt: true,
          portal: {
            select: {
              canonicalUrl: true,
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
            },
          },
        },
      },
      results: {
        take: 1_500,
        orderBy: [
          {
            matchScore: {
              sort: 'desc',
              nulls: 'last',
            },
          },
          {
            discoveredAt: 'desc',
          },
        ],
        select: {
          matchScore: true,
          matchReasons: true,
          discoveredAt: true,
          job: {
            select: {
              id: true,
              portalId: true,
              title: true,
              companyName: true,
              department: true,
              locationText: true,
              workMode: true,
              employmentType: true,
              seniorityLevel: true,
              applicationUrl: true,
              publishedAt: true,
              savedBy: {
                where: {
                  userId,
                },
                select: {
                  userId: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!searchRun) {
    return null;
  }

  const allRunResults = await prisma.jobSearchResult.findMany({
    where: {
      searchRunId: searchRun.id,
    },
    select: {
      job: {
        select: {
          portalId: true,
        },
      },
    },
  });

  const matchedCountByPortal = new Map<string, number>();

  for (const row of allRunResults) {
    const portalId = row.job.portalId;
    matchedCountByPortal.set(
      portalId,
      (matchedCountByPortal.get(portalId) ?? 0) + 1,
    );
  }

  return {
    run: {
      id: searchRun.id,
      status: searchRun.status,
      portalCount: searchRun.portalCount,
      resultCount: searchRun.resultCount,
      createdAt: searchRun.createdAt.toISOString(),
      startedAt: searchRun.startedAt?.toISOString() ?? null,
      completedAt: searchRun.completedAt?.toISOString() ?? null,
    },
    portals: searchRun.portalRuns.map((portalRun) => ({
      portalId: portalRun.portalId,
      name:
        portalRun.portal.privatePortalEntries[0]?.companyName?.trim() ||
        portalRun.portal.company?.name ||
        new URL(portalRun.portal.canonicalUrl).hostname,
      url: portalRun.portal.canonicalUrl,
      status: portalRun.status,
      attemptCount: portalRun.attemptCount,
      jobsFound: portalRun.jobsFound,
      matchedJobsCount: matchedCountByPortal.get(portalRun.portalId) ?? 0,
      errorCode: portalRun.errorCode,
      errorMessage: portalRun.errorMessage,
      startedAt: portalRun.startedAt?.toISOString() ?? null,
      completedAt: portalRun.completedAt?.toISOString() ?? null,
    })),
    results: searchRun.results.map((result) => ({
      id: result.job.id,
      portalId: result.job.portalId,
      title: result.job.title,
      companyName: result.job.companyName,
      department: result.job.department,
      locationText: result.job.locationText,
      workMode: result.job.workMode,
      employmentType: result.job.employmentType,
      seniorityLevel: result.job.seniorityLevel,
      applicationUrl: result.job.applicationUrl,
      publishedAt: result.job.publishedAt?.toISOString() ?? null,
      matchScore: result.matchScore,
      matchReasons: getMatchReasons(result.matchReasons),
      discoveredAt: result.discoveredAt.toISOString(),
      isSaved: result.job.savedBy.length > 0,
    })),
  };
}
