import 'server-only';

import { PortalProvider } from '@/app/generated/prisma/enums';
import {
  inferCountryCode,
  isRecord,
  normalizeEmploymentType,
  normalizeWorkMode,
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
  const slug = providerKey.trim().toLocaleLowerCase();

  if (
    !slug ||
    slug.length > 100 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(slug)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Rippling board slug is invalid.',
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
    (typeof value.uuid !== 'string' && typeof value.id !== 'string') ||
    typeof value.name !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Rippling returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const jobId = optionalString(value.uuid) ?? optionalString(value.id)!;
  const department = isRecord(value.department)
    ? optionalString(value.department.label) ?? optionalString(value.department.name)
    : optionalString(value.department);
  const workLocation = isRecord(value.workLocation) ? value.workLocation : null;
  const city = workLocation ? optionalString(workLocation.city) : null;
  const country = workLocation ? optionalString(workLocation.country) : null;
  const locationText = workLocation
    ? optionalString(workLocation.label) ??
      ([city, optionalString(workLocation.state), country]
        .filter(Boolean)
        .join(', ') || null)
    : null;
  const urlString =
    optionalString(value.url) ?? `https://ats.rippling.com/${slug}/jobs/${jobId}`;

  return {
    sourceJobId: jobId,
    title: value.name.trim(),
    companyName,
    department,
    descriptionText: null,
    locationText,
    countryCode: inferCountryCode(country, locationText),
    cities: city ? [city] : [],
    workMode: normalizeWorkMode(
      optionalString(value.workplaceType) ?? locationText,
    ),
    employmentType: normalizeEmploymentType(optionalString(value.employmentType)),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(urlString, 'Rippling'),
    publishedAt: parseOptionalDate(value.createdOn ?? value.createdAt),
  };
}

export const ripplingJobProvider: JobProviderAdapter = {
  provider: PortalProvider.RIPPLING,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Rippling',
      url: `https://api.rippling.com/platform/api/ats/v1/board/${encodeURIComponent(slug)}/jobs`,
      signal,
    });

    const items = Array.isArray(payload)
      ? payload
      : isRecord(payload) && Array.isArray(payload.items)
        ? payload.items
        : null;

    if (!items) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Rippling returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: safeNormalizeList(items, (job, index) =>
        normalizeJob(job, companyName, slug, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
