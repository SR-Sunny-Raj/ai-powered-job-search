import 'server-only';

import {
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { htmlToPlainText } from './html-to-plain-text';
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
  const slug = providerKey.trim().toLocaleLowerCase();

  if (
    !slug ||
    slug.length > 80 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(slug)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Breezy HR company slug is invalid.',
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
    typeof value.name !== 'string' ||
    typeof value.url !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Breezy HR returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const location = isRecord(value.location) ? value.location : null;
  const countryObj = location && isRecord(location.country) ? location.country : null;
  const city = location ? optionalString(location.city) : null;
  const locationText = location
    ? optionalString(location.name) ??
      ([city, optionalString(location.state), countryObj ? optionalString(countryObj.name) : null]
        .filter(Boolean)
        .join(', ') || null)
    : null;
  const typeObj = isRecord(value.type) ? value.type : null;
  const employmentText = typeObj
    ? optionalString(typeObj.name) ?? optionalString(typeObj.id)
    : optionalString(value.type);
  const description = optionalString(value.description);

  return {
    sourceJobId: String(value.id),
    title: value.name.trim(),
    companyName,
    department: optionalString(value.department),
    descriptionText: description ? htmlToPlainText(description) : null,
    locationText,
    countryCode: inferCountryCode(
      countryObj ? optionalString(countryObj.id) ?? optionalString(countryObj.name) : null,
      locationText,
    ),
    cities: city ? [city] : [],
    workMode: location?.is_remote === true ? WorkMode.REMOTE : null,
    employmentType: normalizeEmploymentType(employmentText),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(value.url, 'Breezy HR'),
    publishedAt: parseOptionalDate(value.published_date),
  };
}

export const breezyJobProvider: JobProviderAdapter = {
  provider: PortalProvider.BREEZY,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Breezy HR',
      url: `https://${slug}.breezy.hr/json`,
      signal,
    });

    if (!Array.isArray(payload)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Breezy HR returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: safeNormalizeList(payload, (job, index) =>
        normalizeJob(job, companyName, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
