import 'server-only';

import {
  hasConfiguredPreferences,
  matchJobToPreferences,
  type JobPreferenceSnapshot,
} from '@/features/job-search/matching/match-job-to-preferences';
import {
  getJobProviderAdapter,
  hasJobProviderAdapter,
} from '@/features/job-search/providers';
import { fetchProviderJobsWithFallback } from '@/features/job-search/providers/fetch-provider-jobs';
import type { NormalizedProviderJob } from '@/features/job-search/providers/types';
import { DEFAULT_MAILING_PREFERENCES } from '@/features/mailing-preferences/constants';
import { persistProviderJobs } from '@/features/job-search/server/persist-provider-jobs';
import { prisma } from '@/lib/db/prisma';
import { sendJobMatchDigestEmail } from '@/lib/email/send-job-match-digest-email';
import { SEARCHABLE_PORTAL_STATUSES } from '@/lib/portals/is-searchable-portal-status';

const PORTAL_CONCURRENCY_LIMIT = 8;
const PROVIDER_TIMEOUT_MS = 45_000;
const RUN_DEADLINE_MS = 220_000;
const MATCH_WRITE_BATCH_SIZE = 25;
const EMAIL_MATCH_LIMIT = 20;
const WEEKLY_DIGEST_INTERVAL_MS = 6.5 * 24 * 60 * 60 * 1000;

type PortalDiscoveryFailure = {
  portalId: string;
  portalName: string;
  message: string;
};

export type BackgroundJobDiscoveryResult = {
  discoveredPortalCount: number;
  failedPortalCount: number;
  fetchedJobCount: number;
  currentMatchCount: number;
  newMatchCount: number;
  emailCount: number;
  emailFailureCount: number;
  failures: PortalDiscoveryFailure[];
};

function splitIntoBatches<T>(values: T[], batchSize: number) {
  const batches: T[][] = [];

  for (let index = 0; index < values.length; index += batchSize) {
    batches.push(values.slice(index, index + batchSize));
  }

  return batches;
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

  await Promise.all(workers);
}

function toPreferenceSnapshot(
  preference: JobPreferenceSnapshot,
): JobPreferenceSnapshot {
  return {
    jobTitles: preference.jobTitles,
    keywords: preference.keywords,
    skills: preference.skills,
    countryCode: preference.countryCode,
    cities: preference.cities,
    workModes: preference.workModes,
    minExperienceYears: preference.minExperienceYears,
    maxExperienceYears: preference.maxExperienceYears,
    employmentTypes: preference.employmentTypes,
    seniorityLevels: preference.seniorityLevels,
  };
}

async function updateUserPortalMatches({
  userId,
  portalId,
  jobs,
  preferences,
  matchedAt,
}: {
  userId: string;
  portalId: string;
  jobs: Array<NormalizedProviderJob & { id: string }>;
  preferences: JobPreferenceSnapshot;
  matchedAt: Date;
}) {
  const currentMatches = jobs.flatMap((job) => {
    const match = matchJobToPreferences(job, preferences);

    return match.matches
      ? [
          {
            jobId: job.id,
            matchScore: match.score,
            matchReasons: match.reasons,
          },
        ]
      : [];
  });
  const currentJobIds = currentMatches.map((match) => match.jobId);
  const existingMatches =
    currentJobIds.length > 0
      ? await prisma.userJobMatch.findMany({
          where: {
            userId,
            jobId: {
              in: currentJobIds,
            },
          },
          select: {
            jobId: true,
          },
        })
      : [];
  const existingJobIds = new Set(
    existingMatches.map((match) => match.jobId),
  );

  for (const batch of splitIntoBatches(
    currentMatches,
    MATCH_WRITE_BATCH_SIZE,
  )) {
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

  await prisma.userJobMatch.deleteMany({
    where: {
      userId,
      dismissedAt: null,
      job: {
        portalId,
      },
      ...(currentJobIds.length > 0
        ? {
            jobId: {
              notIn: currentJobIds,
            },
          }
        : {}),
    },
  });

  return {
    currentMatchCount: currentMatches.length,
    newMatchCount: currentMatches.filter(
      (match) => !existingJobIds.has(match.jobId),
    ).length,
  };
}

async function sendPendingMatchEmails(userIds: Set<string>) {
  if (userIds.size === 0) {
    return {
      emailCount: 0,
      emailFailureCount: 0,
    };
  }

  const users = await prisma.user.findMany({
    where: {
      id: {
        in: [...userIds],
      },
      emailVerified: true,
      jobPreference: {
        isNot: null,
      },
      portalFollows: {
        some: {},
      },
      jobMatches: {
        some: {
          emailedAt: null,
          dismissedAt: null,
          job: {
            isActive: true,
          },
        },
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      portalFollows: {
        select: {
          portalId: true,
        },
      },
      jobPreference: {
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
      },
      mailingPreference: {
        select: {
          enabled: true,
          frequency: true,
          minMatchScore: true,
          maxJobsPerDigest: true,
          lastDigestSentAt: true,
        },
      },
      jobMatches: {
        where: {
          emailedAt: null,
          dismissedAt: null,
          job: {
            isActive: true,
          },
        },
        orderBy: [
          {
            matchScore: 'desc',
          },
          {
            lastMatchedAt: 'desc',
          },
        ],
        take: EMAIL_MATCH_LIMIT * 3,
        select: {
          jobId: true,
          matchScore: true,
          job: {
            select: {
              id: true,
              portalId: true,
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
          },
        },
      },
    },
  });
  const configuredAppUrl = process.env.BETTER_AUTH_URL?.trim();
  const dashboardUrl = configuredAppUrl
    ? new URL('/dashboard', configuredAppUrl).toString()
    : null;
  let emailCount = 0;
  let emailFailureCount = 0;

  for (const user of users) {
    const mailingPreference =
      user.mailingPreference ?? DEFAULT_MAILING_PREFERENCES;

    if (!mailingPreference.enabled || !user.jobPreference) {
      continue;
    }

    const savedPreferences = toPreferenceSnapshot(user.jobPreference);
    if (!hasConfiguredPreferences(savedPreferences)) {
      continue;
    }

    const followedPortalIds = new Set(
      user.portalFollows.map((follow) => follow.portalId),
    );
    if (followedPortalIds.size === 0) {
      continue;
    }

    if (
      mailingPreference.frequency === 'WEEKLY' &&
      user.mailingPreference?.lastDigestSentAt &&
      Date.now() - user.mailingPreference.lastDigestSentAt.getTime() <
        WEEKLY_DIGEST_INTERVAL_MS
    ) {
      continue;
    }

    const eligibleMatches = user.jobMatches
      .filter((match) => followedPortalIds.has(match.job.portalId))
      .flatMap((match) => {
        const evaluated = matchJobToPreferences(match.job, savedPreferences);
        if (
          !evaluated.matches ||
          evaluated.score < mailingPreference.minMatchScore
        ) {
          return [];
        }

        return [
          {
            jobId: match.jobId,
            matchScore: evaluated.score,
            matchReasons: evaluated.reasons,
            job: match.job,
          },
        ];
      })
      .sort((first, second) => second.matchScore - first.matchScore)
      .slice(0, mailingPreference.maxJobsPerDigest);

    if (eligibleMatches.length === 0) {
      continue;
    }

    if (!dashboardUrl) {
      console.error(
        `Could not email job matches to user ${user.id}: BETTER_AUTH_URL is missing.`,
      );
      emailFailureCount += 1;
      continue;
    }

    try {
      await sendJobMatchDigestEmail({
        to: user.email,
        name: user.name,
        dashboardUrl,
        matches: eligibleMatches.map((match) => ({
          title: match.job.title,
          companyName: match.job.companyName,
          locationText: match.job.locationText,
          matchScore: match.matchScore,
          applicationUrl: match.job.applicationUrl,
        })),
      });

      const sentAt = new Date();

      await prisma.$transaction([
        ...eligibleMatches.map((match) =>
          prisma.userJobMatch.update({
            where: {
              userId_jobId: {
                userId: user.id,
                jobId: match.jobId,
              },
            },
            data: {
              matchScore: match.matchScore,
              matchReasons: match.matchReasons,
              emailedAt: sentAt,
            },
          }),
        ),
        prisma.mailingPreference.upsert({
          where: {
            userId: user.id,
          },
          create: {
            userId: user.id,
            enabled: mailingPreference.enabled,
            frequency: mailingPreference.frequency,
            minMatchScore: mailingPreference.minMatchScore,
            maxJobsPerDigest: mailingPreference.maxJobsPerDigest,
            lastDigestSentAt: sentAt,
          },
          update: {
            lastDigestSentAt: sentAt,
          },
        }),
      ]);

      emailCount += 1;
    } catch (error) {
      console.error(`Failed to email job matches to user ${user.id}:`, error);
      emailFailureCount += 1;
    }
  }

  return {
    emailCount,
    emailFailureCount,
  };
}

export async function runBackgroundJobDiscovery({
  sendEmails = true,
}: {
  sendEmails?: boolean;
} = {}): Promise<BackgroundJobDiscoveryResult> {
  const portals = await prisma.careerPortal.findMany({
    where: {
      status: {
        in: [...SEARCHABLE_PORTAL_STATUSES],
      },
      provider: {
        not: null,
      },
      providerKey: {
        not: null,
      },
      follows: {
        some: {
          user: {
            emailVerified: true,
            jobPreference: {
              isNot: null,
            },
          },
        },
      },
    },
    select: {
      id: true,
      canonicalUrl: true,
      provider: true,
      providerKey: true,
      company: {
        select: {
          name: true,
        },
      },
      privatePortalEntries: {
        take: 1,
        select: {
          companyName: true,
        },
      },
      follows: {
        where: {
          user: {
            emailVerified: true,
            jobPreference: {
              isNot: null,
            },
          },
        },
        select: {
          user: {
            select: {
              id: true,
              jobPreference: {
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
              },
            },
          },
        },
      },
    },
  });
  const eligiblePortals = portals.filter(
    (portal) =>
      portal.provider !== null &&
      Boolean(portal.providerKey?.trim()) &&
      hasJobProviderAdapter(portal.provider),
  );
  const result: BackgroundJobDiscoveryResult = {
    discoveredPortalCount: 0,
    failedPortalCount: 0,
    fetchedJobCount: 0,
    currentMatchCount: 0,
    newMatchCount: 0,
    emailCount: 0,
    emailFailureCount: 0,
    failures: [],
  };
  const matchedUserIds = new Set<string>();
  const runDeadlineAt = Date.now() + RUN_DEADLINE_MS;

  for (const portal of eligiblePortals) {
    for (const follow of portal.follows) {
      matchedUserIds.add(follow.user.id);
    }
  }

  await runWithConcurrency(
    eligiblePortals,
    PORTAL_CONCURRENCY_LIMIT,
    async (portal) => {
      const portalName =
        portal.company?.name ||
        portal.privatePortalEntries[0]?.companyName?.trim() ||
        new URL(portal.canonicalUrl).hostname;
      const providerKey = portal.providerKey?.trim();

      if (!portal.provider || !providerKey) {
        return;
      }

      const remainingRunMs = runDeadlineAt - Date.now();
      if (remainingRunMs <= 0) {
        result.failedPortalCount += 1;
        result.failures.push({
          portalId: portal.id,
          portalName,
          message: 'Skipped after overall cron time budget was reached.',
        });
        return;
      }

      const effectiveTimeoutMs = Math.min(PROVIDER_TIMEOUT_MS, remainingRunMs);
      const controller = new AbortController();
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          controller.abort();
          reject(new Error(`Portal discovery timed out after ${effectiveTimeoutMs}ms.`));
        }, effectiveTimeoutMs);
      });

      try {
        await Promise.race([
          timeoutPromise,
          (async () => {
        const adapter = getJobProviderAdapter(portal.provider!);
        const { result: providerResult } = await fetchProviderJobsWithFallback(
          adapter,
          {
            providerKey,
            companyName: portalName,
            signal: controller.signal,
            fallbackUrl: portal.canonicalUrl,
          },
        );
        const persistenceResult = await persistProviderJobs({
          portalId: portal.id,
          jobs: providerResult.jobs,
          snapshotType: providerResult.snapshotType,
        });
        const jobs = await prisma.jobPosting.findMany({
          where: {
            id: {
              in: persistenceResult.jobIds,
            },
            isActive: true,
          },
          select: {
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
          },
        });
        const matchedAt = new Date();

        for (const follow of portal.follows) {
          const preference = follow.user.jobPreference;

          if (
            !preference ||
            !hasConfiguredPreferences(toPreferenceSnapshot(preference))
          ) {
            continue;
          }

          const matchResult = await updateUserPortalMatches({
            userId: follow.user.id,
            portalId: portal.id,
            jobs,
            preferences: toPreferenceSnapshot(preference),
            matchedAt,
          });

          result.currentMatchCount += matchResult.currentMatchCount;
          result.newMatchCount += matchResult.newMatchCount;
          matchedUserIds.add(follow.user.id);
        }

        result.discoveredPortalCount += 1;
        result.fetchedJobCount += providerResult.jobs.length;
          })(),
        ]);
      } catch (error) {
        console.error(
          `Background discovery failed for portal ${portal.id}:`,
          error,
        );
        result.failedPortalCount += 1;
        result.failures.push({
          portalId: portal.id,
          portalName,
          message:
            error instanceof Error
              ? error.message
              : 'Unexpected background discovery error.',
        });
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
      }
    },
  );

  if (sendEmails) {
    const emailResult = await sendPendingMatchEmails(matchedUserIds);

    result.emailCount = emailResult.emailCount;
    result.emailFailureCount = emailResult.emailFailureCount;
  }

  return result;
}
