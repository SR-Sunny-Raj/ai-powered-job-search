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
  parseOptionalDate,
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

function requireSlug(providerKey: string) {
  const slug = providerKey.trim();

  if (!slug || slug.length > 100 || !/^[a-z0-9_-]+$/i.test(slug)) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Dover company slug is invalid.',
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
    typeof value.title !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Dover returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const jobId = String(value.id).trim();
  const locations = Array.isArray(value.locations)
    ? value.locations
        .map((loc) =>
          typeof loc === 'string'
            ? loc.trim()
            : isRecord(loc)
              ? optionalString(loc.name) ?? optionalString(loc.city)
              : null,
        )
        .filter((loc): loc is string => Boolean(loc))
    : [];
  const locationText =
    locations.join(' / ') || optionalString(value.location) || null;

  return {
    sourceJobId: jobId,
    title: value.title.trim(),
    companyName,
    department: optionalString(value.department),
    descriptionText: null,
    locationText,
    countryCode: inferCountryCode(null, locationText),
    cities: locations
      .map((loc) => loc.split(',')[0]?.trim())
      .filter((city): city is string => Boolean(city)),
    workMode: value.is_remote === true ? WorkMode.REMOTE : null,
    employmentType: normalizeEmploymentType(optionalString(value.employment_type)),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(
      optionalString(value.url) ??
        `https://app.dover.com/apply/${encodeURIComponent(slug)}/${encodeURIComponent(jobId)}`,
      'Dover',
    ),
    publishedAt: parseOptionalDate(value.created_at),
  };
}

export const doverJobProvider: JobProviderAdapter = {
  provider: PortalProvider.DOVER,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Dover',
      url: `https://app.dover.com/api/v1/careers-page/${encodeURIComponent(slug)}/jobs`,
      signal,
    });

    const results = Array.isArray(payload)
      ? payload
      : isRecord(payload) && Array.isArray(payload.results)
        ? payload.results
        : null;

    if (!results) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Dover returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: safeNormalizeList(results, (job, index) =>
        normalizeJob(job, companyName, slug, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
