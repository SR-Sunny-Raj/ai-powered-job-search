import 'server-only';

import { prisma } from '@/lib/db/prisma';
import type {
  NormalizedProviderJob,
  ProviderSnapshotType,
} from '@/features/job-search/providers/types';

const UPSERT_BATCH_SIZE = 15;
const MAX_SOURCE_JOB_ID_LENGTH = 255;
const MAX_TITLE_LENGTH = 500;
const MAX_COMPANY_NAME_LENGTH = 300;
const MAX_APPLICATION_URL_LENGTH = 4_000;

type PersistProviderJobsInput = {
  portalId: string;
  jobs: NormalizedProviderJob[];
  snapshotType: ProviderSnapshotType;
  fetchedAt?: Date;
};

export type PersistProviderJobsResult = {
  jobIds: string[];
  activeJobCount: number;
  closedJobCount: number;
};

export class JobPersistenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JobPersistenceError';
  }
}

function requireNonEmptyString(
  value: string,
  fieldName: string,
  maximumLength: number,
) {
  const normalizedValue = value.trim();

  if (!normalizedValue) {
    throw new JobPersistenceError(`${fieldName} cannot be empty.`);
  }

  if (normalizedValue.length > maximumLength) {
    throw new JobPersistenceError(
      `${fieldName} cannot exceed ${maximumLength} characters.`,
    );
  }

  return normalizedValue;
}

function normalizeOptionalString(value: string | null) {
  const normalizedValue = value?.trim();

  return normalizedValue || null;
}

function normalizeStringList(values: string[]) {
  const normalizedValues = values.map((value) => value.trim()).filter(Boolean);

  return [...new Set(normalizedValues)];
}

function requireSecureApplicationUrl(value: string) {
  const normalizedValue = requireNonEmptyString(
    value,
    'Application URL',
    MAX_APPLICATION_URL_LENGTH,
  );

  let url: URL;

  try {
    url = new URL(normalizedValue);
  } catch {
    throw new JobPersistenceError('Application URL must be a valid URL.');
  }

  if (url.protocol !== 'https:') {
    throw new JobPersistenceError('Application URL must use HTTPS.');
  }

  return url.toString();
}

function validateExperienceRange(job: NormalizedProviderJob) {
  const values = [
    ['Minimum experience', job.minExperienceYears],
    ['Maximum experience', job.maxExperienceYears],
  ] as const;

  for (const [label, value] of values) {
    if (
      value !== null &&
      (!Number.isInteger(value) || value < 0 || value > 50)
    ) {
      throw new JobPersistenceError(
        `${label} must be a whole number between 0 and 50.`,
      );
    }
  }

  if (
    job.minExperienceYears !== null &&
    job.maxExperienceYears !== null &&
    job.minExperienceYears > job.maxExperienceYears
  ) {
    throw new JobPersistenceError(
      'Minimum experience cannot exceed maximum experience.',
    );
  }
}

function normalizeProviderJob(
  job: NormalizedProviderJob,
): NormalizedProviderJob {
  validateExperienceRange(job);

  const countryCode = job.countryCode?.trim().toUpperCase() || null;

  if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) {
    throw new JobPersistenceError(
      'A normalized job country code must use two ISO letters.',
    );
  }

  if (job.publishedAt && Number.isNaN(job.publishedAt.getTime())) {
    throw new JobPersistenceError(
      'A normalized job publication date is invalid.',
    );
  }

  return {
    ...job,
    sourceJobId: requireNonEmptyString(
      job.sourceJobId,
      'Source job ID',
      MAX_SOURCE_JOB_ID_LENGTH,
    ),
    title: requireNonEmptyString(job.title, 'Job title', MAX_TITLE_LENGTH),
    companyName: requireNonEmptyString(
      job.companyName,
      'Company name',
      MAX_COMPANY_NAME_LENGTH,
    ),
    department: normalizeOptionalString(job.department),
    descriptionText: normalizeOptionalString(job.descriptionText),
    locationText: normalizeOptionalString(job.locationText),
    countryCode,
    cities: normalizeStringList(job.cities),
    skills: normalizeStringList(job.skills),
    applicationUrl: requireSecureApplicationUrl(job.applicationUrl),
  };
}

function splitIntoBatches<T>(values: T[], batchSize: number) {
  const batches: T[][] = [];

  for (let index = 0; index < values.length; index += batchSize) {
    batches.push(values.slice(index, index + batchSize));
  }

  return batches;
}

export async function persistProviderJobs({
  portalId: portalIdInput,
  jobs: inputJobs,
  snapshotType,
  fetchedAt = new Date(),
}: PersistProviderJobsInput): Promise<PersistProviderJobsResult> {
  const portalId = portalIdInput.trim();

  if (!portalId) {
    throw new JobPersistenceError('A portal ID is required.');
  }

  if (Number.isNaN(fetchedAt.getTime())) {
    throw new JobPersistenceError('The provider fetch timestamp is invalid.');
  }

  const portal = await prisma.careerPortal.findUnique({
    where: {
      id: portalId,
    },
    select: {
      id: true,
    },
  });

  if (!portal) {
    throw new JobPersistenceError('The career portal no longer exists.');
  }

  const normalizedRawJobs: NormalizedProviderJob[] = [];
  const seenSourceJobIds = new Set<string>();

  for (const rawJob of inputJobs) {
    try {
      const normalized = normalizeProviderJob({
        ...rawJob,
        sourceJobId: rawJob.sourceJobId.trim().slice(0, MAX_SOURCE_JOB_ID_LENGTH),
        title: rawJob.title.trim().slice(0, MAX_TITLE_LENGTH),
        companyName: rawJob.companyName.trim().slice(0, MAX_COMPANY_NAME_LENGTH),
      });

      if (!seenSourceJobIds.has(normalized.sourceJobId)) {
        seenSourceJobIds.add(normalized.sourceJobId);
        normalizedRawJobs.push(normalized);
      }
    } catch {
      // Skip individual malformed jobs instead of failing the entire portal persistence.
    }
  }

  const jobs = normalizedRawJobs;

  const persistedJobs: Array<{
    id: string;
    sourceJobId: string;
  }> = [];

  async function upsertBatch(batch: NormalizedProviderJob[]) {
    return prisma.$transaction(
      batch.map((job) =>
        prisma.jobPosting.upsert({
          where: {
            portalId_sourceJobId: {
              portalId,
              sourceJobId: job.sourceJobId,
            },
          },
          create: {
            portalId,
            sourceJobId: job.sourceJobId,
            title: job.title,
            companyName: job.companyName,
            department: job.department,
            descriptionText: job.descriptionText,
            locationText: job.locationText,
            countryCode: job.countryCode,
            cities: job.cities,
            workMode: job.workMode,
            employmentType: job.employmentType,
            seniorityLevel: job.seniorityLevel,
            minExperienceYears: job.minExperienceYears,
            maxExperienceYears: job.maxExperienceYears,
            skills: job.skills,
            applicationUrl: job.applicationUrl,
            publishedAt: job.publishedAt,
            firstSeenAt: fetchedAt,
            lastSeenAt: fetchedAt,
            closedAt: null,
            isActive: true,
          },
          update: {
            title: job.title,
            companyName: job.companyName,
            department: job.department,
            ...(job.descriptionText !== null
              ? { descriptionText: job.descriptionText }
              : {}),
            locationText: job.locationText,
            countryCode: job.countryCode,
            cities: job.cities,
            workMode: job.workMode,
            employmentType: job.employmentType,
            seniorityLevel: job.seniorityLevel,
            minExperienceYears: job.minExperienceYears,
            maxExperienceYears: job.maxExperienceYears,
            skills: job.skills,
            applicationUrl: job.applicationUrl,
            publishedAt: job.publishedAt,
            lastSeenAt: fetchedAt,
            closedAt: null,
            isActive: true,
          },
          select: {
            id: true,
            sourceJobId: true,
          },
        }),
      ),
    );
  }

  for (const batch of splitIntoBatches(jobs, UPSERT_BATCH_SIZE)) {
    try {
      const batchResults = await upsertBatch(batch);
      persistedJobs.push(...batchResults);
    } catch {
      // Retry smaller sub-batches so a transient Neon transaction timeout does not fail the portal.
      for (const subBatch of splitIntoBatches(batch, 5)) {
        try {
          const subResults = await upsertBatch(subBatch);
          persistedJobs.push(...subResults);
        } catch (subError) {
          console.error(
            `Skipped failing persistence sub-batch for portal ${portalId}:`,
            subError,
          );
        }
      }
    }
  }

  let closedJobCount = 0;

  if (snapshotType === 'FULL') {
    const fetchedSourceJobIds = jobs.map((job) => job.sourceJobId);

    const closedJobs = await prisma.jobPosting.updateMany({
      where: {
        portalId,
        isActive: true,
        lastSeenAt: {
          lt: fetchedAt,
        },
        ...(fetchedSourceJobIds.length > 0
          ? {
              sourceJobId: {
                notIn: fetchedSourceJobIds,
              },
            }
          : {}),
      },
      data: {
        isActive: false,
        closedAt: fetchedAt,
      },
    });

    closedJobCount = closedJobs.count;
  }

  return {
    jobIds: persistedJobs.map((job) => job.id),
    activeJobCount: persistedJobs.length,
    closedJobCount,
  };
}
