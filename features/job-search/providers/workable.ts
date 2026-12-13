import 'server-only';

import {
  EmploymentType,
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { htmlToPlainText } from './html-to-plain-text';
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
      message: 'The Workable account slug is invalid.',
      retryable: false,
    });
  }

  return slug;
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
    typeof value.shortcode !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.application_url !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Workable returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const locations = Array.isArray(value.locations)
    ? value.locations.filter(isRecord)
    : [];
  const cities = locations
    .map((location) => optionalString(location.city))
    .filter((city): city is string => Boolean(city));
  const countryCode =
    locations
      .map((location) => optionalString(location.countryCode))
      .find(Boolean) ?? null;
  const publishedValue = optionalString(value.published_on);
  const publishedAt = publishedValue ? new Date(publishedValue) : null;
  const descriptionHtml = optionalString(value.description);

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Workable returned an invalid publication date.',
      retryable: false,
    });
  }

  return {
    sourceJobId: value.shortcode,
    title: value.title.trim(),
    companyName,
    department: optionalString(value.department),
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
    locationText:
      [optionalString(value.city), optionalString(value.state)]
        .filter(Boolean)
        .join(', ') || optionalString(value.country),
    countryCode:
      countryCode && /^[A-Z]{2}$/i.test(countryCode)
        ? countryCode.toUpperCase()
        : null,
    cities,
    workMode: value.telecommuting === true ? WorkMode.REMOTE : null,
    employmentType: normalizeEmploymentType(
      optionalString(value.employment_type),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(
      value.application_url,
      'Workable',
    ),
    publishedAt,
  };
}

export const workableJobProvider: JobProviderAdapter = {
  provider: PortalProvider.WORKABLE,
  async fetchJobs({ providerKey, companyName, signal }) {
    const slug = requireSlug(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Workable',
      url: `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}?details=true`,
      signal,
    });

    if (!isRecord(payload) || !Array.isArray(payload.jobs)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Workable returned an invalid jobs response.',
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
