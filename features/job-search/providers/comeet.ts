import 'server-only';

import { PortalProvider } from '@/app/generated/prisma/enums';
import {
  inferCountryCode,
  isRecord,
  normalizeEmploymentType,
  normalizeWorkMode,
  optionalString,
  parseOptionalDate,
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

function requireConfiguration(providerKey: string) {
  const parts = providerKey.split('|').map((part) => part.trim());

  if (
    parts.length !== 2 ||
    parts.some((part) => !part || part.length > 120 || !/^[a-z0-9._-]+$/i.test(part))
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Comeet company configuration is invalid.',
      retryable: false,
    });
  }

  return {
    companyUid: parts[0],
    token: parts[1],
  };
}

function normalizeJob(
  value: unknown,
  companyName: string,
): NormalizedProviderJob | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = optionalString(value.name);
  const uid = optionalString(value.uid);
  const rawUrl = optionalString(value.url_active_page) ?? optionalString(value.url_detected_page);

  if (!title || !uid || !rawUrl) {
    return null;
  }

  let applicationUrl: string;

  try {
    applicationUrl = requireSecureProviderUrl(rawUrl, 'Comeet');
  } catch {
    return null;
  }

  const location = isRecord(value.location) ? value.location : null;
  const city = location ? optionalString(location.city) : null;
  const country = location ? optionalString(location.country) : null;
  const locationText = location
    ? optionalString(location.name) ??
      ([city, country].filter(Boolean).join(', ') || null)
    : null;

  return {
    sourceJobId: uid,
    title,
    companyName,
    department: optionalString(value.department),
    descriptionText: null,
    locationText,
    countryCode: inferCountryCode(country, locationText),
    cities: city ? [city] : [],
    workMode: normalizeWorkMode(
      location && location.is_remote === true ? 'remote' : locationText,
    ),
    employmentType: normalizeEmploymentType(
      optionalString(value.employment_type),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl,
    publishedAt: parseOptionalDate(value.time_updated),
  };
}

export const comeetJobProvider: JobProviderAdapter = {
  provider: PortalProvider.COMEET,
  async fetchJobs({ providerKey, companyName, signal }) {
    const { companyUid, token } = requireConfiguration(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Comeet',
      url: `https://www.comeet.co/careers-api/2.0/company/${encodeURIComponent(companyUid)}/positions?token=${encodeURIComponent(token)}`,
      signal,
    });

    if (!Array.isArray(payload)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Comeet returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: payload
        .map((job) => normalizeJob(job, companyName))
        .filter((job): job is NormalizedProviderJob => job !== null),
      snapshotType: 'FULL',
    };
  },
};
