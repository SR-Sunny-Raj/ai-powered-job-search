import 'server-only';

import {
  EmploymentType,
  PortalProvider,
} from '@/app/generated/prisma/enums';
import { htmlToPlainText } from '@/features/job-search/providers/html-to-plain-text';
import {
  ProviderAdapterError,
  type FetchProviderJobsInput,
  type JobProviderAdapter,
  type NormalizedProviderJob,
  type ProviderFetchResult,
} from '@/features/job-search/providers/types';

const AMAZON_MAX_POSTINGS = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function parseDate(value: string | null) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

async function requestJson(url: string, signal: AbortSignal) {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal,
    });
  } catch (error) {
    if (signal.aborted) {
      throw new ProviderAdapterError({
        code: 'REQUEST_ABORTED',
        message: 'The company careers request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('Custom careers request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'The company careers service could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'The company careers service temporarily rate-limited requests.',
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: response.status === 404
        ? 'PROVIDER_NOT_FOUND'
        : 'UPSTREAM_UNAVAILABLE',
      message: `The company careers service returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  try {
    return (await response.json()) as unknown;
  } catch (error) {
    console.error('Custom careers response parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'The company careers service returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }
}

function normalizeAmazonJob(
  value: unknown,
  companyName: string,
  index: number,
): NormalizedProviderJob {
  if (
    !isRecord(value) ||
    typeof value.id_icims !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.job_path !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Amazon returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const countryCode = optionalString(value.country_code);
  const cities = optionalString(value.city)
    ? [optionalString(value.city) as string]
    : [];
  const descriptionHtml = [
    optionalString(value.description),
    optionalString(value.basic_qualifications),
    optionalString(value.preferred_qualifications),
  ]
    .filter((entry): entry is string => Boolean(entry))
    .join('\n');

  return {
    sourceJobId: value.id_icims,
    title: value.title.trim(),
    companyName,
    department:
      optionalString(value.job_category) ??
      optionalString(value.business_category),
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
    locationText:
      optionalString(value.normalized_location) ??
      optionalString(value.location),
    countryCode:
      countryCode === 'IND'
        ? 'IN'
        : countryCode && /^[A-Z]{2}$/.test(countryCode)
          ? countryCode
          : null,
    cities,
    workMode: null,
    employmentType:
      optionalString(value.job_schedule_type)?.toLocaleLowerCase() ===
      'full-time'
        ? EmploymentType.FULL_TIME
        : null,
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: new URL(value.job_path, 'https://www.amazon.jobs').toString(),
    publishedAt: parseDate(optionalString(value.posted_date)),
  };
}

function normalizeAtlassianJob(
  value: unknown,
  companyName: string,
  index: number,
): NormalizedProviderJob | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.title !== 'string' ||
    !isRecord(value.portalJobPost) ||
    typeof value.portalJobPost.portalUrl !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Atlassian returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const locations = Array.isArray(value.locations)
    ? value.locations.filter(
        (location): location is string =>
          typeof location === 'string' && Boolean(location.trim()),
      )
    : [];

  if (
    !locations.some((location) =>
      location.toLocaleLowerCase().includes('india'),
    )
  ) {
    return null;
  }

  const descriptionHtml = [
    optionalString(value.overview),
    optionalString(value.responsibilities),
    optionalString(value.qualifications),
  ]
    .filter((entry): entry is string => Boolean(entry))
    .join('\n');

  return {
    sourceJobId: String(value.id),
    title: value.title.trim(),
    companyName,
    department: optionalString(value.category),
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
    locationText: locations.join(' / ') || null,
    countryCode: 'IN',
    cities: [],
    workMode: null,
    employmentType: null,
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: value.portalJobPost.portalUrl,
    publishedAt: parseDate(
      optionalString(value.portalJobPost.updatedDate),
    ),
  };
}

async function fetchAmazonJobs({
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const payload = await requestJson(
    `https://www.amazon.jobs/en/search.json?country=IND&result_limit=${AMAZON_MAX_POSTINGS}`,
    signal,
  );

  if (
    !isRecord(payload) ||
    typeof payload.hits !== 'number' ||
    !Array.isArray(payload.jobs)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Amazon returned an invalid jobs response.',
      retryable: false,
    });
  }

  return {
    jobs: payload.jobs.map((job, index) =>
      normalizeAmazonJob(job, companyName, index),
    ),
    snapshotType:
      payload.jobs.length >= payload.hits &&
      payload.hits <= AMAZON_MAX_POSTINGS
        ? 'FULL'
        : 'PARTIAL',
  };
}

async function fetchAtlassianJobs({
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const payload = await requestJson(
    'https://www.atlassian.com/endpoint/careers/listings',
    signal,
  );

  if (!Array.isArray(payload)) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Atlassian returned an invalid jobs response.',
      retryable: false,
    });
  }

  return {
    jobs: payload
      .map((job, index) =>
        normalizeAtlassianJob(job, companyName, index),
      )
      .filter((job): job is NormalizedProviderJob => job !== null),
    snapshotType: 'FULL',
  };
}

async function fetchCustomJobs(input: FetchProviderJobsInput) {
  if (input.providerKey === 'amazon-india') {
    return fetchAmazonJobs(input);
  }

  if (input.providerKey === 'atlassian-india') {
    return fetchAtlassianJobs(input);
  }

  throw new ProviderAdapterError({
    code: 'INVALID_CONFIGURATION',
    message: 'The custom career portal configuration is not supported.',
    retryable: false,
  });
}

export const customJobProvider: JobProviderAdapter = {
  provider: PortalProvider.CUSTOM,
  fetchJobs: fetchCustomJobs,
};
