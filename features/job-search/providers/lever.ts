import 'server-only';

import {
  EmploymentType,
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { htmlToPlainText } from '@/features/job-search/providers/html-to-plain-text';
import {
  ProviderAdapterError,
  type FetchProviderJobsInput,
  type JobProviderAdapter,
  type NormalizedProviderJob,
  type ProviderFetchResult,
} from '@/features/job-search/providers/types';

type LeverPosting = {
  id: string;
  text: string;
  country: string | null;
  workplaceType: string | null;
  createdAt: number | null;
  descriptionPlain: string | null;
  hostedUrl: string;
  categories: {
    commitment: string | null;
    department: string | null;
    location: string | null;
    team: string | null;
    allLocations: string[];
  };
  lists: Array<{
    text: string | null;
    content: string | null;
  }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function parsePosting(value: unknown, index: number): LeverPosting {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.text !== 'string' ||
    typeof value.hostedUrl !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Lever returned an invalid posting at position ${index}.`,
      retryable: false,
    });
  }

  const categories = isRecord(value.categories) ? value.categories : {};
  const allLocations = Array.isArray(categories.allLocations)
    ? categories.allLocations.filter(
        (location): location is string =>
          typeof location === 'string' && Boolean(location.trim()),
      )
    : [];
  const lists = Array.isArray(value.lists)
    ? value.lists.map((list) => ({
        text: isRecord(list) ? optionalString(list.text) : null,
        content: isRecord(list) ? optionalString(list.content) : null,
      }))
    : [];

  return {
    id: value.id,
    text: value.text,
    country: optionalString(value.country),
    workplaceType: optionalString(value.workplaceType),
    createdAt:
      typeof value.createdAt === 'number' &&
      Number.isFinite(value.createdAt)
        ? value.createdAt
        : null,
    descriptionPlain: optionalString(value.descriptionPlain),
    hostedUrl: value.hostedUrl,
    categories: {
      commitment: optionalString(categories.commitment),
      department: optionalString(categories.department),
      location: optionalString(categories.location),
      team: optionalString(categories.team),
      allLocations,
    },
    lists,
  };
}

function requireValidProviderKey(providerKey: string) {
  const slug = providerKey.trim();

  if (!slug || slug.length > 120 || !/^[a-z0-9_-]+$/i.test(slug)) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Lever company slug is invalid.',
      retryable: false,
    });
  }

  return slug;
}

function requireSecureUrl(value: string) {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Lever returned an invalid application URL.',
      retryable: false,
    });
  }

  if (url.protocol !== 'https:') {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Lever returned a non-HTTPS application URL.',
      retryable: false,
    });
  }

  return url.toString();
}

function normalizeEmploymentType(value: string | null) {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (normalized.includes('part')) {
    return EmploymentType.PART_TIME;
  }

  if (normalized.includes('contract')) {
    return EmploymentType.CONTRACT;
  }

  if (normalized.includes('temp')) {
    return EmploymentType.TEMPORARY;
  }

  if (normalized.includes('intern')) {
    return EmploymentType.INTERNSHIP;
  }

  if (normalized.includes('freelance')) {
    return EmploymentType.FREELANCE;
  }

  if (normalized.includes('full')) {
    return EmploymentType.FULL_TIME;
  }

  return null;
}

function normalizeWorkMode(value: string | null) {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (normalized.includes('remote')) {
    return WorkMode.REMOTE;
  }

  if (normalized.includes('hybrid')) {
    return WorkMode.HYBRID;
  }

  if (normalized.includes('onsite') || normalized.includes('on-site')) {
    return WorkMode.ONSITE;
  }

  return null;
}

function normalizePosting(
  posting: LeverPosting,
  companyName: string,
): NormalizedProviderJob {
  const locationText =
    posting.categories.allLocations.join(' / ') ||
    posting.categories.location;
  const descriptionText = [
    posting.descriptionPlain,
    ...posting.lists.flatMap((list) => [
      list.text,
      list.content ? htmlToPlainText(list.content) : null,
    ]),
  ]
    .filter((value): value is string => Boolean(value))
    .join('\n\n');
  const publishedAt =
    posting.createdAt === null ? null : new Date(posting.createdAt);
  const countryCode = posting.country?.trim().toUpperCase() ?? null;

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Lever returned an invalid posting date.',
      retryable: false,
    });
  }

  return {
    sourceJobId: posting.id,
    title: posting.text.trim(),
    companyName,
    department:
      posting.categories.department ?? posting.categories.team,
    descriptionText: descriptionText || null,
    locationText,
    countryCode:
      countryCode && /^[A-Z]{2}$/.test(countryCode) ? countryCode : null,
    cities: posting.categories.allLocations,
    workMode: normalizeWorkMode(posting.workplaceType),
    employmentType: normalizeEmploymentType(
      posting.categories.commitment,
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureUrl(posting.hostedUrl),
    publishedAt,
  };
}

async function fetchLeverJobs({
  providerKey,
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const slug = requireValidProviderKey(providerKey);
  let response: Response;

  try {
    response = await fetch(
      `https://api.lever.co/v0/postings/${encodeURIComponent(
        slug,
      )}?mode=json`,
      {
        headers: {
          Accept: 'application/json',
        },
        cache: 'no-store',
        signal,
      },
    );
  } catch (error) {
    if (signal.aborted) {
      throw new ProviderAdapterError({
        code: 'REQUEST_ABORTED',
        message: 'The Lever request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('Lever postings request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Lever could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: 'The configured Lever company was not found.',
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'Lever temporarily rate-limited this request.',
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Lever returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error) {
    console.error('Lever response parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Lever returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }

  if (!Array.isArray(payload)) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Lever returned an invalid postings response.',
      retryable: false,
      status: response.status,
    });
  }

  return {
    jobs: payload
      .map(parsePosting)
      .map((posting) => normalizePosting(posting, companyName)),
    snapshotType: 'FULL',
  };
}

export const leverJobProvider: JobProviderAdapter = {
  provider: PortalProvider.LEVER,
  fetchJobs: fetchLeverJobs,
};
