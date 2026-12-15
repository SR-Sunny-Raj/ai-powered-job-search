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
      message: 'The Manatal career page slug is invalid.',
      retryable: false,
    });
  }

  return slug;
}

function normalizeJob(
  value: unknown,
  companyName: string,
  slug: string,
): NormalizedProviderJob | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = optionalString(value.position_name) ?? optionalString(value.title);
  const rawId = value.id ?? value.hash;
  const jobId =
    typeof rawId === 'string' || typeof rawId === 'number'
      ? String(rawId).trim()
      : null;

  if (!title || !jobId) {
    return null;
  }

  const rawUrl =
    optionalString(value.url) ??
    `https://www.careers-page.com/${encodeURIComponent(slug)}/job/${encodeURIComponent(jobId)}`;

  let applicationUrl: string;

  try {
    applicationUrl = requireSecureProviderUrl(rawUrl, 'Manatal');
  } catch {
    return null;
  }

  const city = optionalString(value.city);
  const state = optionalString(value.state);
  const country = optionalString(value.country);
  const locationText =
    optionalString(value.location_display) ??
    ([city, state, country].filter(Boolean).join(', ') || null);
  const description = optionalString(value.description);

  return {
    sourceJobId: jobId,
    title,
    companyName,
    department: optionalString(value.department),
    descriptionText: description ? htmlToPlainText(description) : null,
    locationText,
    countryCode: inferCountryCode(country, locationText),
    cities: city ? [city] : [],
    workMode: value.is_remote === true ? WorkMode.REMOTE : null,
    employmentType: normalizeEmploymentType(
      optionalString(value.contract_details),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl,
    publishedAt: parseOptionalDate(value.created_at),
  };
}

export const manatalJobProvider: JobProviderAdapter = {
  provider: PortalProvider.MANATAL,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Manatal',
      url: `https://api.careers-page.com/open/v1/career-pages/${encodeURIComponent(slug)}/job-posts`,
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
        message: 'Manatal returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: results
        .map((job) => normalizeJob(job, companyName, slug))
        .filter((job): job is NormalizedProviderJob => job !== null),
      snapshotType: 'FULL',
    };
  },
};
