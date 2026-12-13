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

function requireSubdomain(providerKey: string) {
  const subdomain = providerKey.trim();

  if (
    !subdomain ||
    subdomain.length > 63 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(subdomain)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Recruitee company subdomain is invalid.',
      retryable: false,
    });
  }

  return subdomain;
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
    (typeof value.id !== 'number' && typeof value.id !== 'string') ||
    typeof value.title !== 'string' ||
    typeof value.careers_url !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Recruitee returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const locationEntries = Array.isArray(value.locations)
    ? value.locations.filter(isRecord)
    : [];
  const cities = locationEntries
    .map((location) => optionalString(location.city))
    .filter((city): city is string => Boolean(city));
  const countryCode = optionalString(value.country_code);
  const descriptionHtml = [
    optionalString(value.description),
    optionalString(value.requirements),
  ]
    .filter((entry): entry is string => Boolean(entry))
    .join('\n');
  const publishedValue = optionalString(value.published_at);
  const publishedAt = publishedValue ? new Date(publishedValue) : null;

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Recruitee returned an invalid publication date.',
      retryable: false,
    });
  }

  return {
    sourceJobId: String(value.id),
    title: value.title.trim(),
    companyName,
    department: optionalString(value.department),
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
    locationText: optionalString(value.location),
    countryCode:
      countryCode && /^[A-Z]{2}$/i.test(countryCode)
        ? countryCode.toUpperCase()
        : null,
    cities,
    workMode:
      value.remote === true
        ? WorkMode.REMOTE
        : value.hybrid === true
          ? WorkMode.HYBRID
          : value.on_site === true
            ? WorkMode.ONSITE
            : null,
    employmentType: normalizeEmploymentType(
      optionalString(value.employment_type_code),
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: Array.isArray(value.tags)
      ? value.tags.filter(
          (tag): tag is string =>
            typeof tag === 'string' && Boolean(tag.trim()),
        )
      : [],
    applicationUrl: requireSecureProviderUrl(
      optionalString(value.careers_apply_url) ?? value.careers_url,
      'Recruitee',
    ),
    publishedAt,
  };
}

export const recruiteeJobProvider: JobProviderAdapter = {
  provider: PortalProvider.RECRUITEE,
  async fetchJobs({ providerKey, companyName, signal }) {
    const subdomain = requireSubdomain(providerKey);
    const payload = await requestProviderJson({
      providerName: 'Recruitee',
      url: `https://${subdomain}.recruitee.com/api/offers/`,
      signal,
    });

    if (!isRecord(payload) || !Array.isArray(payload.offers)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Recruitee returned an invalid jobs response.',
        retryable: false,
      });
    }

    return {
      jobs: payload.offers.map((job, index) =>
        normalizeJob(job, companyName, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
