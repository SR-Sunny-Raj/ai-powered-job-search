import 'server-only';

import {
  EmploymentType,
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import {
  requestProviderJson,
  requireSecureProviderUrl,
} from './provider-request';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
  type NormalizedProviderJob,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function requireSlug(providerKey: string) {
  const slug = providerKey.trim();

  if (!slug || slug.length > 120 || !/^[a-z0-9-]+$/i.test(slug)) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Ashby job board slug is invalid.',
      retryable: false,
    });
  }

  return slug;
}

function normalizeWorkMode(value: string | null) {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (normalized.includes('remote')) return WorkMode.REMOTE;
  if (normalized.includes('hybrid')) return WorkMode.HYBRID;
  if (normalized.includes('site')) return WorkMode.ONSITE;
  return null;
}

function normalizeEmploymentType(value: string | null) {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (normalized.includes('part')) return EmploymentType.PART_TIME;
  if (normalized.includes('contract')) return EmploymentType.CONTRACT;
  if (normalized.includes('intern')) return EmploymentType.INTERNSHIP;
  if (normalized.includes('temp')) return EmploymentType.TEMPORARY;
  if (normalized.includes('freelance')) return EmploymentType.FREELANCE;
  if (normalized.includes('full')) return EmploymentType.FULL_TIME;
  return null;
}

function normalizeJob(
  value: unknown,
  companyName: string,
  index: number,
): NormalizedProviderJob {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.applyUrl !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Ashby returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const address = isRecord(value.address) ? value.address : null;
  const postalAddress =
    address && isRecord(address.postalAddress)
      ? address.postalAddress
      : null;
  const countryCode = optionalString(postalAddress?.addressCountry);
  const location = optionalString(value.location);
  const publishedValue = optionalString(value.publishedAt);
  const publishedAt = publishedValue ? new Date(publishedValue) : null;

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Ashby returned an invalid publication date.',
      retryable: false,
    });
  }

  return {
    sourceJobId: value.id,
    title: value.title.trim(),
    companyName,
    department:
      optionalString(value.department) ?? optionalString(value.team),
    descriptionText: optionalString(value.descriptionPlain),
    locationText: location,
    countryCode:
      countryCode?.toLocaleLowerCase() === 'india'
        ? 'IN'
        : countryCode && /^[A-Z]{2}$/i.test(countryCode)
          ? countryCode.toUpperCase()
          : null,
    cities: [],
    workMode: normalizeWorkMode(optionalString(value.workplaceType)),
    employmentType: normalizeEmploymentType(
      optionalString(value.employmentType),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(value.applyUrl, 'Ashby'),
    publishedAt,
  };
}

export const ashbyJobProvider: JobProviderAdapter = {
  provider: PortalProvider.ASHBY,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Ashby',
      url: `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
      signal,
    });

    if (!isRecord(payload) || !Array.isArray(payload.jobs)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Ashby returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: payload.jobs.map((job, index) =>
        normalizeJob(job, companyName, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
