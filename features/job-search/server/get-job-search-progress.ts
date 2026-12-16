import {
  JobSearchRunStatus,
  PortalSearchRunStatus,
} from '@/app/generated/prisma/enums';
import type { Prisma } from '@/app/generated/prisma/client';
import type { JobSearchProgressResponse } from '@/features/job-search/types';
import { prisma } from '@/lib/db/prisma';

const STALE_RUN_TIMEOUT_MS = 310_000;
const STALE_PORTAL_INACTIVITY_MS = 210_000;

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

  if (searchRun.status === JobSearchRunStatus.RUNNING) {
    const now = Date.now();
    const runStartedAtMs = (searchRun.startedAt ?? searchRun.createdAt).getTime();
    const lastPortalActivityMs = searchRun.portalRuns.reduce((latest, portal) => {
      const startedMs = portal.startedAt?.getTime() ?? 0;
      const completedMs = portal.completedAt?.getTime() ?? 0;
      return Math.max(latest, startedMs, completedMs);
    }, runStartedAtMs);

    const isStaleRun =
      now - runStartedAtMs > STALE_RUN_TIMEOUT_MS ||
      (searchRun.portalRuns.some(
        (portal) =>
          portal.status === PortalSearchRunStatus.RUNNING ||
          portal.status === PortalSearchRunStatus.PENDING,
      ) &&
        now - lastPortalActivityMs > STALE_PORTAL_INACTIVITY_MS);

    if (isStaleRun) {
      const completedAt = new Date(now);
      const completedPortalCount = searchRun.portalRuns.filter(
        (portal) =>
          portal.status === PortalSearchRunStatus.COMPLETED ||
          portal.status === PortalSearchRunStatus.CACHED,
      ).length;
      const terminalStatus =
        completedPortalCount === 0
          ? JobSearchRunStatus.FAILED
          : JobSearchRunStatus.PARTIAL;

      await prisma.$transaction([
        prisma.jobSearchPortalRun.updateMany({
          where: {
            searchRunId: searchRun.id,
            status: {
              in: [
                PortalSearchRunStatus.PENDING,
                PortalSearchRunStatus.RUNNING,
              ],
            },
          },
          data: {
            status: PortalSearchRunStatus.TIMED_OUT,
            completedAt,
            errorCode: 'REQUEST_ABORTED',
            errorMessage: 'The portal search timed out.',
          },
        }),
        prisma.jobSearchRun.update({
          where: {
            id: searchRun.id,
          },
          data: {
            status: terminalStatus,
            completedAt,
          },
        }),
      ]);

      searchRun.status = terminalStatus;
      searchRun.completedAt = completedAt;

      for (const portalRun of searchRun.portalRuns) {
        if (
          portalRun.status === PortalSearchRunStatus.PENDING ||
          portalRun.status === PortalSearchRunStatus.RUNNING
        ) {
          portalRun.status = PortalSearchRunStatus.TIMED_OUT;
          portalRun.completedAt = completedAt;
          portalRun.errorCode = 'REQUEST_ABORTED';
          portalRun.errorMessage = 'The portal search timed out.';
        }
      }
    }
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
