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
      message: 'The Jobvite company slug is invalid.',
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

  const title = optionalString(value.title);
  const id = optionalString(value.id) ?? optionalString(value.eId);

  if (!title || !id) {
    return null;
  }

  const rawUrl =
    optionalString(value.applyUrl) ??
    optionalString(value.detailUrl) ??
    `https://jobs.jobvite.com/${encodeURIComponent(slug)}/job/${encodeURIComponent(id)}`;

  let applicationUrl: string;

  try {
    applicationUrl = requireSecureProviderUrl(rawUrl, 'Jobvite');
  } catch {
    return null;
  }

  const city = optionalString(value.city);
  const state = optionalString(value.state);
  const country = optionalString(value.country);
  const locationText =
    optionalString(value.location) ??
    ([city, state, country].filter(Boolean).join(', ') || null);
  const description = optionalString(value.description);

  return {
    sourceJobId: id,
    title,
    companyName,
    department: optionalString(value.category) ?? optionalString(value.department),
    descriptionText: description ? htmlToPlainText(description) : null,
    locationText,
    countryCode: inferCountryCode(country, locationText),
    cities: city ? [city] : [],
    workMode: normalizeWorkMode(optionalString(value.remoteType) ?? locationText),
    employmentType: normalizeEmploymentType(optionalString(value.jobType)),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl,
    publishedAt: parseOptionalDate(value.date ?? value.postedDate),
  };
}

export const jobviteJobProvider: JobProviderAdapter = {
  provider: PortalProvider.JOBVITE,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Jobvite',
      url: `https://jobs.jobvite.com/api/company/${encodeURIComponent(slug)}/jobs`,
      signal,
    });

    const requisitions = Array.isArray(payload)
      ? payload
      : isRecord(payload) && Array.isArray(payload.requisitions)
        ? payload.requisitions
        : isRecord(payload) && Array.isArray(payload.jobs)
          ? payload.jobs
          : null;

    if (!requisitions) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Jobvite returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: requisitions
        .map((job) => normalizeJob(job, companyName, slug))
        .filter((job): job is NormalizedProviderJob => job !== null),
      snapshotType: 'FULL',
    };
  },
};
