import 'server-only';

import { PortalProvider } from '@/app/generated/prisma/enums';
import { htmlToPlainText } from './html-to-plain-text';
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
    slug.length > 80 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(slug)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Pinpoint company slug is invalid.',
      retryable: false,
    });
  }

  return slug;
}

function normalizeJob(
  value: unknown,
  companyName: string,
  index: number,
): NormalizedProviderJob {
  if (
    !isRecord(value) ||
    (typeof value.id !== 'string' && typeof value.id !== 'number') ||
    typeof value.title !== 'string' ||
    typeof value.url !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Pinpoint returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const location = isRecord(value.location) ? value.location : null;
  const department = isRecord(value.department) ? value.department : null;
  const city = location ? optionalString(location.city) : null;
  const locationText = location
    ? optionalString(location.name) ??
      ([city, optionalString(location.province), optionalString(location.country)]
        .filter(Boolean)
        .join(', ') || null)
    : null;
  const description = optionalString(value.description);

  return {
    sourceJobId: String(value.id),
    title: value.title.trim(),
    companyName,
    department: department ? optionalString(department.name) : optionalString(value.department),
    descriptionText: description ? htmlToPlainText(description) : null,
    locationText,
    countryCode: inferCountryCode(
      location ? optionalString(location.country) : null,
      locationText,
    ),
    cities: city ? [city] : [],
    workMode: normalizeWorkMode(
      optionalString(value.workplace_type_text) ?? optionalString(value.workplace_type),
    ),
    employmentType: normalizeEmploymentType(
      optionalString(value.employment_type_text) ?? optionalString(value.employment_type),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(value.url, 'Pinpoint'),
    publishedAt: parseOptionalDate(value.created_at),
  };
}

export const pinpointJobProvider: JobProviderAdapter = {
  provider: PortalProvider.PINPOINT,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Pinpoint',
      url: `https://${slug}.pinpointhq.com/postings.json`,
      signal,
    });

    const postings = Array.isArray(payload)
      ? payload
      : isRecord(payload) && Array.isArray(payload.data)
        ? payload.data
        : null;

    if (!postings) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Pinpoint returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: safeNormalizeList(postings, (job, index) =>
        normalizeJob(job, companyName, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
