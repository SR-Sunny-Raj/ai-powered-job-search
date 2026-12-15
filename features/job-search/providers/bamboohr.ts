import 'server-only';

import {
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import {
  inferCountryCode,
  isRecord,
  normalizeEmploymentType,
  optionalString,
  safeNormalizeList,
} from './provider-normalize';
import {
  requestProviderJson,
  requireSecureProviderUrl,
} from './provider-request';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
  type NormalizedProviderJob,
} from './types';

function requireSubdomain(providerKey: string) {
  const slug = providerKey.trim().toLocaleLowerCase();

  if (
    !slug ||
    slug.length > 80 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(slug)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The BambooHR company subdomain is invalid.',
      retryable: false,
    });
  }

  return slug;
}

function normalizeJob(
  value: unknown,
  companyName: string,
  slug: string,
  index: number,
): NormalizedProviderJob {
  if (
    !isRecord(value) ||
    (typeof value.id !== 'string' && typeof value.id !== 'number') ||
    typeof value.jobOpeningName !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `BambooHR returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const jobId = String(value.id).trim();
  const location = isRecord(value.location) ? value.location : null;
  const city = location ? optionalString(location.city) : null;
  const state = location ? optionalString(location.state) : null;
  const country = location ? optionalString(location.country) : null;
  const locationText =
    [city, state, country].filter(Boolean).join(', ') ||
    optionalString(value.locationLabel) ||
    null;

  return {
    sourceJobId: jobId,
    title: value.jobOpeningName.trim(),
    companyName,
    department: optionalString(value.departmentLabel),
    descriptionText: null,
    locationText,
    countryCode: inferCountryCode(country, locationText),
    cities: city ? [city] : [],
    workMode: value.isRemote === true ? WorkMode.REMOTE : null,
    employmentType: normalizeEmploymentType(
      optionalString(value.employmentStatusLabel),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(
      `https://${slug}.bamboohr.com/careers/${encodeURIComponent(jobId)}`,
      'BambooHR',
    ),
    publishedAt: null,
  };
}

export const bambooHrJobProvider: JobProviderAdapter = {
  provider: PortalProvider.BAMBOOHR,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSubdomain(providerKey);
    const payload = await requestProviderJson({
      providerName: 'BambooHR',
      url: `https://${slug}.bamboohr.com/careers/list`,
      signal,
    });

    if (!isRecord(payload) || !Array.isArray(payload.result)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'BambooHR returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: safeNormalizeList(payload.result, (job, index) =>
        normalizeJob(job, companyName, slug, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
