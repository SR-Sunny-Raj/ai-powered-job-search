import 'server-only';

import { revalidatePath } from 'next/cache';
import {
  EmploymentType,
  JobSearchRunStatus,
  PortalProvider,
  PortalSearchRunStatus,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import type { Prisma } from '@/app/generated/prisma/client';
import {
  matchJobToPreferences,
  NO_TEXT_MATCH_REJECTION,
  type JobPreferenceSnapshot,
} from '@/features/job-search/matching/match-job-to-preferences';
import { getJobProviderAdapter } from '@/features/job-search/providers';
import { fetchProviderJobsWithFallback } from '@/features/job-search/providers/fetch-provider-jobs';
import {
  JobPersistenceError,
  persistProviderJobs,
} from '@/features/job-search/server/persist-provider-jobs';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
  type NormalizedProviderJob,
} from '@/features/job-search/providers/types';
import { prisma } from '@/lib/db/prisma';

const PORTAL_CONCURRENCY_LIMIT = 8;
const PORTAL_TIMEOUT_MS = 180_000;
const RUN_TIMEOUT_MS = 240_000;
const DETAIL_ENRICHMENT_LIMIT = 20;
const PORTAL_FRESH_CACHE_WINDOW_MS = 20 * 60 * 1000;
const MATCH_WRITE_BATCH_SIZE = 25;
const jobForMatchingSelect = {
  id: true,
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
} satisfies Prisma.JobPostingSelect;

export type ExecuteJobSearchRunResult = {
  searchRunId: string;
  status:
    | typeof JobSearchRunStatus.COMPLETED
    | typeof JobSearchRunStatus.PARTIAL
    | typeof JobSearchRunStatus.FAILED;
  resultCount: number;
  completedPortalCount: number;
  cachedPortalCount: number;
  failedPortalCount: number;
};

export class JobSearchExecutionError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus = 500) {
    super(message);

    this.name = 'JobSearchExecutionError';
    this.httpStatus = httpStatus;
  }
}

function splitIntoBatches<T>(values: T[], batchSize: number) {
  const batches: T[][] = [];

  for (let index = 0; index < values.length; index += batchSize) {
    batches.push(values.slice(index, index + batchSize));
  }

  return batches;
}

async function upsertUserJobMatches({
  userId,
  matches,
  matchedAt,
}: {
  userId: string;
  matches: Array<{
    jobId: string;
    matchScore: number;
    matchReasons: Prisma.InputJsonValue;
  }>;
  matchedAt: Date;
}) {
  for (const batch of splitIntoBatches(matches, MATCH_WRITE_BATCH_SIZE)) {
    await prisma.$transaction(
      batch.map((match) =>
        prisma.userJobMatch.upsert({
          where: {
            userId_jobId: {
              userId,
              jobId: match.jobId,
            },
          },
          create: {
            userId,
            jobId: match.jobId,
            matchScore: match.matchScore,
            matchReasons: match.matchReasons,
            firstMatchedAt: matchedAt,
            lastMatchedAt: matchedAt,
          },
          update: {
            matchScore: match.matchScore,
            matchReasons: match.matchReasons,
            lastMatchedAt: matchedAt,
          },
        }),
      ),
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireStringArray(value: unknown, fieldName: string): string[] {
  if (
    !Array.isArray(value) ||
    value.some((entry) => typeof entry !== 'string')
  ) {
    throw new JobSearchExecutionError(
      `${fieldName} is invalid in the preference snapshot.`,
    );
  }

  return value;
}

function requireNullableString(
  value: unknown,
  fieldName: string,
): string | null {
  if (value !== null && typeof value !== 'string') {
    throw new JobSearchExecutionError(
      `${fieldName} is invalid in the preference snapshot.`,
    );
  }

  return value;
}

function requireNullableExperience(
  value: unknown,
  fieldName: string,
): number | null {
  if (
    value !== null &&
    (typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 50)
  ) {
    throw new JobSearchExecutionError(
      `${fieldName} is invalid in the preference snapshot.`,
    );
  }

  return value;
}

function requireEnumArray<T extends string>(
  value: unknown,
  allowedValues: ReadonlySet<string>,
  fieldName: string,
): T[] {
  if (
    !Array.isArray(value) ||
    value.some(
      (entry) => typeof entry !== 'string' || !allowedValues.has(entry),
    )
  ) {
    throw new JobSearchExecutionError(
      `${fieldName} is invalid in the preference snapshot.`,
    );
  }

  return value as T[];
}

function parsePreferenceSnapshot(
  value: Prisma.JsonValue,
): JobPreferenceSnapshot {
  if (!isRecord(value)) {
    throw new JobSearchExecutionError(
      'The job preference snapshot is invalid.',
    );
  }

  const minExperienceYears = requireNullableExperience(
    value.minExperienceYears,
    'Minimum experience',
  );
  const maxExperienceYears = requireNullableExperience(
    value.maxExperienceYears,
    'Maximum experience',
  );

  if (
    minExperienceYears !== null &&
    maxExperienceYears !== null &&
    minExperienceYears > maxExperienceYears
  ) {
    throw new JobSearchExecutionError(
      'The preference snapshot contains an invalid experience range.',
    );
  }

  return {
    jobTitles: requireStringArray(value.jobTitles, 'Job titles'),
    keywords: requireStringArray(value.keywords, 'Keywords'),
    skills: requireStringArray(value.skills, 'Skills'),
    countryCode: requireNullableString(value.countryCode, 'Country code'),
    cities: requireStringArray(value.cities, 'Cities'),
    workModes: requireEnumArray<WorkMode>(
      value.workModes,
      new Set(Object.values(WorkMode)),
      'Work modes',
    ),
    minExperienceYears,
    maxExperienceYears,
    employmentTypes: requireEnumArray<EmploymentType>(
      value.employmentTypes,
      new Set(Object.values(EmploymentType)),
      'Employment types',
    ),
    seniorityLevels: requireEnumArray<SeniorityLevel>(
      value.seniorityLevels,
      new Set(Object.values(SeniorityLevel)),
      'Seniority levels',
    ),
  };
}

function hasTextPreferences(preferences: JobPreferenceSnapshot) {
  return (
    preferences.jobTitles.length > 0 ||
    preferences.keywords.length > 0 ||
    preferences.skills.length > 0
  );
}

function selectDetailEnrichmentCandidates(
  jobs: NormalizedProviderJob[],
  preferences: JobPreferenceSnapshot,
) {
  if (!hasTextPreferences(preferences)) {
    return [];
  }

  return jobs
    .filter((job) => job.descriptionText === null)
    .map((job) => ({
      job,
      preliminaryMatch: matchJobToPreferences(job, preferences),
    }))
    .filter(
      ({ preliminaryMatch }) =>
        !preliminaryMatch.matches &&
        preliminaryMatch.rejectedBy.every(
          (rejection) => rejection === NO_TEXT_MATCH_REJECTION,
        ),
    )
    .sort(
      (firstCandidate, secondCandidate) =>
        secondCandidate.preliminaryMatch.score -
          firstCandidate.preliminaryMatch.score ||
        (secondCandidate.job.publishedAt?.getTime() ?? 0) -
          (firstCandidate.job.publishedAt?.getTime() ?? 0) ||
        firstCandidate.job.sourceJobId.localeCompare(
          secondCandidate.job.sourceJobId,
        ),
    )
    .slice(0, DETAIL_ENRICHMENT_LIMIT)
    .map(({ job }) => job);
}

async function enrichProviderJobs({
  adapter,
  portalId,
  providerKey,
  companyName,
  signal,
  jobs,
  preferences,
}: {
  adapter: JobProviderAdapter;
  portalId: string;
  providerKey: string;
  companyName: string;
  signal: AbortSignal;
  jobs: NormalizedProviderJob[];
  preferences: JobPreferenceSnapshot;
}) {
  if (!adapter.enrichJobs || !hasTextPreferences(preferences)) {
    return jobs;
  }

  const storedJobs = await prisma.jobPosting.findMany({
    where: {
      portalId,
      sourceJobId: {
        in: jobs.map((job) => job.sourceJobId),
      },
      descriptionText: {
        not: null,
      },
    },
    select: {
      sourceJobId: true,
      descriptionText: true,
    },
  });
  const storedDescriptions = new Map(
    storedJobs.map((job) => [job.sourceJobId, job.descriptionText]),
  );
  const jobsWithStoredDescriptions = jobs.map((job) => ({
    ...job,
    descriptionText:
      job.descriptionText ??
      storedDescriptions.get(job.sourceJobId) ??
      null,
  }));
  const candidates = selectDetailEnrichmentCandidates(
    jobsWithStoredDescriptions,
    preferences,
  );

  if (candidates.length === 0) {
    return jobsWithStoredDescriptions;
  }

  const enrichedCandidates = await adapter.enrichJobs({
    providerKey,
    companyName,
    signal,
    jobs: candidates,
  });
  const requestedSourceJobIds = new Set(
    candidates.map((job) => job.sourceJobId),
  );
  const enrichedBySourceJobId = new Map<string, NormalizedProviderJob>();

  for (const job of enrichedCandidates) {
    if (
      !requestedSourceJobIds.has(job.sourceJobId) ||
      enrichedBySourceJobId.has(job.sourceJobId)
    ) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'The provider returned invalid enriched job details.',
        retryable: false,
      });
    }

    enrichedBySourceJobId.set(job.sourceJobId, job);
  }

  if (enrichedBySourceJobId.size !== candidates.length) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'The provider did not return every requested job detail.',
      retryable: false,
    });
  }

  return jobsWithStoredDescriptions.map(
    (job) => enrichedBySourceJobId.get(job.sourceJobId) ?? job,
  );
}

async function runWithConcurrency<T>(
  values: T[],
  concurrency: number,
  worker: (value: T) => Promise<void>,
) {
  let nextIndex = 0;

  const workers = Array.from(
    {
      length: Math.min(concurrency, values.length),
    },
    async () => {
      while (nextIndex < values.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;

        await worker(values[currentIndex]);
      }
    },
  );

  const workerResults = await Promise.allSettled(workers);
  const rejectedWorker = workerResults.find(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );

  if (rejectedWorker) {
    throw rejectedWorker.reason;
  }
}

function getPortalFailure(error: unknown, requestAborted: boolean) {
  if (requestAborted) {
    return {
      status: PortalSearchRunStatus.TIMED_OUT,
      errorCode: 'REQUEST_ABORTED',
      errorMessage: 'The portal search timed out.',
    } as const;
  }

  if (error instanceof ProviderAdapterError) {
    return {
      status:
        error.code === 'REQUEST_ABORTED'
          ? PortalSearchRunStatus.TIMED_OUT
          : PortalSearchRunStatus.FAILED,
      errorCode: error.code,
      errorMessage: error.message,
    } as const;
  }

  if (error instanceof JobPersistenceError) {
    return {
      status: PortalSearchRunStatus.FAILED,
      errorCode: 'JOB_PERSISTENCE_FAILED',
      errorMessage: error.message,
    } as const;
  }

  return {
    status: PortalSearchRunStatus.FAILED,
    errorCode: 'UNEXPECTED_ERROR',
    errorMessage: 'An unexpected portal search error occurred.',
  } as const;
}

function getCachedFallbackMessage(error: ProviderAdapterError) {
  if (error.code === 'RATE_LIMITED') {
    return 'Live refresh was rate-limited. Results came from the last successful portal refresh.';
  }

  if (error.code === 'REQUEST_ABORTED') {
    return 'Live refresh timed out. Results came from the last successful portal refresh.';
  }

  return 'The live provider was temporarily unavailable. Results came from the last successful portal refresh.';
}

export async function executeJobSearchRun({
  searchRunId: searchRunIdInput,
  userId: userIdInput,
}: {
  searchRunId: string;
  userId: string;
}): Promise<ExecuteJobSearchRunResult> {
  const searchRunId = searchRunIdInput.trim();
  const userId = userIdInput.trim();

  if (!searchRunId || !userId) {
    throw new JobSearchExecutionError(
      'A search run and authenticated user are required.',
      400,
    );
  }

  const startedAt = new Date();

  const claimedRun = await prisma.jobSearchRun.updateMany({
    where: {
      id: searchRunId,
      userId,
      status: JobSearchRunStatus.CREATED,
    },
    data: {
      status: JobSearchRunStatus.RUNNING,
      startedAt,
      completedAt: null,
    },
  });

  if (claimedRun.count === 0) {
    const existingRun = await prisma.jobSearchRun.findFirst({
      where: {
        id: searchRunId,
        userId,
      },
      select: {
        status: true,
      },
    });

    if (!existingRun) {
      throw new JobSearchExecutionError(
        'The requested job search does not exist.',
        404,
      );
    }

    throw new JobSearchExecutionError(
      `This job search cannot start from the ${existingRun.status} state.`,
      409,
    );
  }

  try {
    const searchRun = await prisma.jobSearchRun.findUniqueOrThrow({
      where: {
        id: searchRunId,
      },
      select: {
        userId: true,
        preferenceSnapshot: true,
        portalRuns: {
          orderBy: {
            portalId: 'asc',
          },
          select: {
            portalId: true,
            portal: {
              select: {
                provider: true,
                providerKey: true,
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
      },
    });

    if (searchRun.userId !== userId) {
      throw new JobSearchExecutionError(
        'The requested job search does not belong to this user.',
        404,
      );
    }

    const preferences = parsePreferenceSnapshot(searchRun.preferenceSnapshot);

    if (searchRun.portalRuns.length === 0) {
      throw new JobSearchExecutionError(
        'The job search does not contain any portals.',
      );
    }

    const runDeadlineAt = startedAt.getTime() + RUN_TIMEOUT_MS;

    await runWithConcurrency(
      searchRun.portalRuns,
      PORTAL_CONCURRENCY_LIMIT,
      async (portalRun) => {
        const remainingRunMs = runDeadlineAt - Date.now();

        if (remainingRunMs <= 0) {
          await prisma.jobSearchPortalRun.update({
            where: {
              searchRunId_portalId: {
                searchRunId,
                portalId: portalRun.portalId,
              },
            },
            data: {
              status: PortalSearchRunStatus.TIMED_OUT,
              completedAt: new Date(),
              errorCode: 'RUN_TIMEOUT',
              errorMessage:
                'The job search reached its overall time limit before this portal could finish.',
            },
          });
          return;
        }

        const effectiveTimeoutMs = Math.min(PORTAL_TIMEOUT_MS, remainingRunMs);

        await prisma.jobSearchPortalRun.update({
          where: {
            searchRunId_portalId: {
              searchRunId,
              portalId: portalRun.portalId,
            },
          },
          data: {
            status: PortalSearchRunStatus.RUNNING,
            attemptCount: {
              increment: 1,
            },
            startedAt: new Date(),
            completedAt: null,
            errorCode: null,
            errorMessage: null,
          },
        });

        const controller = new AbortController();
        let timeoutId: ReturnType<typeof setTimeout> | undefined;

        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            controller.abort();
            reject(
              new ProviderAdapterError({
                code: 'REQUEST_ABORTED',
                message: 'The portal search timed out.',
                retryable: true,
              }),
            );
          }, effectiveTimeoutMs);
        });

        try {
          await Promise.race([
            timeoutPromise,
            (async () => {
          const provider = portalRun.portal.provider ?? PortalProvider.STRUCTURED_WEB;
          const providerKey =
            portalRun.portal.provider && portalRun.portal.providerKey?.trim()
              ? portalRun.portal.providerKey.trim()
              : portalRun.portal.canonicalUrl;

          if (!providerKey) {
            throw new ProviderAdapterError({
              code: 'INVALID_CONFIGURATION',
              message:
                'The portal does not have a complete provider configuration.',
              retryable: false,
            });
          }

          const adapter = getJobProviderAdapter(provider);
          const privateCompanyName =
            portalRun.portal.privatePortalEntries[0]?.companyName?.trim();
          const companyName =
            privateCompanyName ||
            portalRun.portal.company?.name ||
            new URL(portalRun.portal.canonicalUrl).hostname;

          let cachedFailure: ProviderAdapterError | null = null;
          let providerJobs: NormalizedProviderJob[] = [];
          let persistedJobs: Array<
            Prisma.JobPostingGetPayload<{
              select: typeof jobForMatchingSelect;
            }>
          > = [];
          let usedFreshCache = false;

          const freshCutoff = new Date(Date.now() - PORTAL_FRESH_CACHE_WINDOW_MS);
          const recentCompletedRun = await prisma.jobSearchPortalRun.findFirst({
            where: {
              portalId: portalRun.portalId,
              status: PortalSearchRunStatus.COMPLETED,
              completedAt: {
                gte: freshCutoff,
              },
            },
            orderBy: {
              completedAt: 'desc',
            },
            select: {
              jobsFound: true,
            },
          });

          if (recentCompletedRun) {
            const freshPersistedJobs = await prisma.jobPosting.findMany({
              where: {
                portalId: portalRun.portalId,
                isActive: true,
              },
              select: jobForMatchingSelect,
            });

            if (
              freshPersistedJobs.length > 0 ||
              recentCompletedRun.jobsFound === 0
            ) {
              persistedJobs = freshPersistedJobs;
              providerJobs = freshPersistedJobs;
              usedFreshCache = true;
            }
          }

          if (!usedFreshCache) {
            try {
              const { result: providerResult, usedFallback } =
                await fetchProviderJobsWithFallback(adapter, {
                  providerKey,
                  companyName,
                  signal: controller.signal,
                  fallbackUrl: portalRun.portal.canonicalUrl,
                });

              if (usedFallback) {
                providerJobs = providerResult.jobs;
              } else {
                try {
                  providerJobs = await enrichProviderJobs({
                    adapter,
                    portalId: portalRun.portalId,
                    providerKey,
                    companyName,
                    signal: controller.signal,
                    jobs: providerResult.jobs,
                    preferences,
                  });
                } catch (error) {
                  console.info(
                    `Job detail enrichment was skipped for ${portalRun.portalId}:`,
                    error instanceof ProviderAdapterError ? error.code : error,
                  );
                  providerJobs = providerResult.jobs;
                }
              }

              const persistenceResult = await persistProviderJobs({
                portalId: portalRun.portalId,
                jobs: providerJobs,
                snapshotType: providerResult.snapshotType,
              });

              persistedJobs = await prisma.jobPosting.findMany({
                where: {
                  id: {
                    in: persistenceResult.jobIds,
                  },
                },
                select: jobForMatchingSelect,
              });
            } catch (error) {
              if (controller.signal.aborted) {
                throw error;
              }

              const isNonRetryableConfigError =
                error instanceof ProviderAdapterError &&
                (error.code === 'INVALID_CONFIGURATION' ||
                  error.code === 'UNSUPPORTED_PROVIDER');

              if (isNonRetryableConfigError) {
                throw error;
              }

              persistedJobs = await prisma.jobPosting.findMany({
                where: {
                  portalId: portalRun.portalId,
                  isActive: true,
                },
                select: jobForMatchingSelect,
              });

              if (persistedJobs.length === 0) {
                throw error;
              } else {
                cachedFailure =
                  error instanceof ProviderAdapterError
                    ? error
                    : new ProviderAdapterError({
                        code: 'UPSTREAM_UNAVAILABLE',
                        message: 'The live provider was temporarily unavailable.',
                        retryable: true,
                      });
                providerJobs = persistedJobs;
              }
            }
          }

          const matchingResults = persistedJobs.flatMap((job) => {
            const match = matchJobToPreferences(job, preferences);

            if (!match.matches) {
              return [];
            }

            return [
              {
                searchRunId,
                jobId: job.id,
                matchScore: match.score,
                matchReasons: match.reasons,
              },
            ];
          });

          if (matchingResults.length > 0) {
            await prisma.jobSearchResult.createMany({
              data: matchingResults,
              skipDuplicates: true,
            });

            await upsertUserJobMatches({
              userId,
              matches: matchingResults,
              matchedAt: new Date(),
            });
          }

          await prisma.jobSearchPortalRun.update({
            where: {
              searchRunId_portalId: {
                searchRunId,
                portalId: portalRun.portalId,
              },
            },
            data: {
              status: cachedFailure
                ? PortalSearchRunStatus.CACHED
                : PortalSearchRunStatus.COMPLETED,
              jobsFound: providerJobs.length,
              completedAt: new Date(),
              errorCode: cachedFailure?.code ?? null,
              errorMessage: cachedFailure
                ? getCachedFallbackMessage(cachedFailure)
                : null,
            },
          });
            })(),
          ]);
        } catch (error) {
          console.error(
            `Job search portal execution failed for ${portalRun.portalId}:`,
            error,
          );

          const failure = getPortalFailure(error, controller.signal.aborted);

          await prisma.jobSearchPortalRun.update({
            where: {
              searchRunId_portalId: {
                searchRunId,
                portalId: portalRun.portalId,
              },
            },
            data: {
              status: failure.status,
              completedAt: new Date(),
              errorCode: failure.errorCode,
              errorMessage: failure.errorMessage,
            },
          });
        } finally {
          if (timeoutId !== undefined) {
            clearTimeout(timeoutId);
          }
        }
      },
    );

    const finalResult = await prisma.$transaction(async (tx) => {
      const portalRuns = await tx.jobSearchPortalRun.findMany({
        where: {
          searchRunId,
        },
        select: {
          status: true,
        },
      });

      const resultCount = await tx.jobSearchResult.count({
        where: {
          searchRunId,
        },
      });

      const completedPortalCount = portalRuns.filter(
        (portalRun) =>
          portalRun.status === PortalSearchRunStatus.COMPLETED ||
          portalRun.status === PortalSearchRunStatus.CACHED,
      ).length;
      const cachedPortalCount = portalRuns.filter(
        (portalRun) => portalRun.status === PortalSearchRunStatus.CACHED,
      ).length;

      const failedPortalCount = portalRuns.filter(
        (portalRun) =>
          portalRun.status === PortalSearchRunStatus.FAILED ||
          portalRun.status === PortalSearchRunStatus.TIMED_OUT,
      ).length;

      const status =
        completedPortalCount === 0
          ? JobSearchRunStatus.FAILED
          : failedPortalCount > 0 || cachedPortalCount > 0
            ? JobSearchRunStatus.PARTIAL
            : JobSearchRunStatus.COMPLETED;

      await tx.jobSearchRun.update({
        where: {
          id: searchRunId,
        },
        data: {
          status,
          resultCount,
          completedAt: new Date(),
        },
      });

      return {
        status,
        resultCount,
        completedPortalCount,
        cachedPortalCount,
        failedPortalCount,
      };
    });

    if (finalResult.resultCount > 0) {
      revalidatePath('/dashboard');
    }

    return {
      searchRunId,
      ...finalResult,
    };
  } catch (error) {
    console.error(`Job search execution failed for ${searchRunId}:`, error);

    try {
      await prisma.jobSearchRun.updateMany({
        where: {
          id: searchRunId,
          userId,
          status: JobSearchRunStatus.RUNNING,
        },
        data: {
          status: JobSearchRunStatus.FAILED,
          completedAt: new Date(),
        },
      });
    } catch (statusError) {
      console.error(
        `Failed to mark job search ${searchRunId} as failed:`,
        statusError,
      );
    }

    if (error instanceof JobSearchExecutionError) {
      throw error;
    }

    throw new JobSearchExecutionError('The job search could not be completed.');
  }
}
