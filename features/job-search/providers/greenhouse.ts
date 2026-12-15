import 'server-only';

import {
  EmploymentType,
  PortalProvider,
  SeniorityLevel,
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
import { techHubNamesByCountry } from '@/lib/locations/tech-hubs';

const INDIA_CITIES = [
  ...(techHubNamesByCountry.get('IN')?.keys() ?? []),
  'Bangalore',
];

type GreenhouseDepartment = {
  id: number;
  name: string;
};

type GreenhouseMetadata = {
  name: string;
  value: string | null;
};

type GreenhouseJob = {
  id: number;
  title: string;
  updated_at: string;
  first_published?: string | null;
  absolute_url: string;
  content?: string | null;
  location?: {
    name?: string | null;
  } | null;
  departments?: GreenhouseDepartment[] | null;
  metadata?: GreenhouseMetadata[];
};

type GreenhouseJobsResponse = {
  jobs: GreenhouseJob[];
  meta?: {
    total?: number;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseGreenhouseResponse(value: unknown): GreenhouseJobsResponse {
  if (!isRecord(value) || !Array.isArray(value.jobs)) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Greenhouse returned an invalid jobs response.',
      retryable: false,
    });
  }

  const jobs = value.jobs.map((job, index) => {
    if (
      !isRecord(job) ||
      typeof job.id !== 'number' ||
      typeof job.title !== 'string' ||
      typeof job.updated_at !== 'string' ||
      typeof job.absolute_url !== 'string'
    ) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: `Greenhouse returned an invalid job at position ${index}.`,
        retryable: false,
      });
    }

    const location =
      isRecord(job.location) && typeof job.location.name === 'string'
        ? {
            name: job.location.name,
          }
        : null;

    const departments = Array.isArray(job.departments)
      ? job.departments.map((department) => {
          if (
            !isRecord(department) ||
            typeof department.id !== 'number' ||
            typeof department.name !== 'string'
          ) {
            throw new ProviderAdapterError({
              code: 'INVALID_RESPONSE',
              message:
                'Greenhouse returned an invalid department in a job response.',
              retryable: false,
            });
          }

          return {
            id: department.id,
            name: department.name,
          };
        })
      : null;
    const metadata = Array.isArray(job.metadata)
      ? job.metadata.flatMap((entry) => {
          if (!isRecord(entry) || typeof entry.name !== 'string') {
            return [];
          }

          return [
            {
              name: entry.name,
              value:
                typeof entry.value === 'string' && entry.value.trim()
                  ? entry.value.trim()
                  : null,
            },
          ];
        })
      : [];

    return {
      id: job.id,
      title: job.title,
      updated_at: job.updated_at,
      first_published:
        typeof job.first_published === 'string' ? job.first_published : null,
      absolute_url: job.absolute_url,
      content: typeof job.content === 'string' ? job.content : null,
      location,
      departments,
      metadata,
    };
  });

  return {
    jobs,
  };
}

function getMetadataValues(
  job: GreenhouseJob,
  namePattern: RegExp,
) {
  return (job.metadata ?? [])
    .filter((entry) => namePattern.test(entry.name))
    .map((entry) => entry.value)
    .filter((value): value is string => Boolean(value));
}

function normalizeWorkMode(job: GreenhouseJob) {
  const metadata = getMetadataValues(
    job,
    /work\s*place|work\s*location|work\s*mode|work\s*arrangement|remote/i,
  ).join(' ');
  const value = `${job.location?.name ?? ''} ${job.title} ${metadata}`
    .toLocaleLowerCase()
    .replace(/[\u2013\u2014]/g, '-');

  if (/\bremote\b/.test(value)) {
    return WorkMode.REMOTE;
  }

  if (/\bhybrid\b/.test(value)) {
    return WorkMode.HYBRID;
  }

  if (/\bon[- ]?site\b|\bin[- ]office\b/.test(value)) {
    return WorkMode.ONSITE;
  }

  return null;
}

function normalizeEmploymentType(job: GreenhouseJob) {
  const metadata = getMetadataValues(
    job,
    /employment|job\s*type|schedule/i,
  ).join(' ');
  const value = `${job.title} ${metadata}`.toLocaleLowerCase();

  if (/\bintern(ship)?\b/.test(value)) {
    return EmploymentType.INTERNSHIP;
  }

  if (/\bpart[- ]time\b/.test(value)) {
    return EmploymentType.PART_TIME;
  }

  if (/\btemporary\b|\btemp\b/.test(value)) {
    return EmploymentType.TEMPORARY;
  }

  if (/\bcontract(or)?\b/.test(value)) {
    return EmploymentType.CONTRACT;
  }

  if (/\bfreelance\b/.test(value)) {
    return EmploymentType.FREELANCE;
  }

  if (/\bfull[- ]time\b|\bpermanent\b/.test(value)) {
    return EmploymentType.FULL_TIME;
  }

  return null;
}

function normalizeSeniority(job: GreenhouseJob) {
  const metadata = getMetadataValues(
    job,
    /seniority|experience|career\s*level|job\s*level/i,
  ).join(' ');
  const value = `${job.title} ${metadata}`.toLocaleLowerCase();

  if (/\bexecutive\b|\bvice president\b|\bchief\b/.test(value)) {
    return SeniorityLevel.EXECUTIVE;
  }

  if (/\bdirector\b/.test(value)) {
    return SeniorityLevel.DIRECTOR;
  }

  if (/\bmanager\b/.test(value)) {
    return SeniorityLevel.MANAGER;
  }

  if (/\blead\b|\bprincipal\b/.test(value)) {
    return SeniorityLevel.LEAD;
  }

  if (/\bsenior\b|\bstaff\b/.test(value)) {
    return SeniorityLevel.SENIOR_LEVEL;
  }

  if (/\bmid[- ]level\b/.test(value)) {
    return SeniorityLevel.MID_LEVEL;
  }

  if (/\bassociate\b/.test(value)) {
    return SeniorityLevel.ASSOCIATE;
  }

  if (/\bentry[- ]level\b|\bjunior\b|\bgraduate\b/.test(value)) {
    return SeniorityLevel.ENTRY_LEVEL;
  }

  return null;
}

function requireValidProviderKey(providerKey: string) {
  const normalizedProviderKey = providerKey.trim();

  if (
    !normalizedProviderKey ||
    normalizedProviderKey.length > 120 ||
    !/^[a-z0-9_-]+$/i.test(normalizedProviderKey)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Greenhouse board token is invalid.',
      retryable: false,
    });
  }

  return normalizedProviderKey;
}

function requireSecureApplicationUrl(value: string) {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Greenhouse returned an invalid application URL.',
      retryable: false,
    });
  }

  if (url.protocol !== 'https:') {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Greenhouse returned a non-HTTPS application URL.',
      retryable: false,
    });
  }

  return url.toString();
}

function parseOptionalDate(value: string | null) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Greenhouse returned an invalid publication date.',
      retryable: false,
    });
  }

  return date;
}

function normalizeGreenhouseJob(
  job: GreenhouseJob,
  companyName: string,
): NormalizedProviderJob {
  const locationText = job.location?.name?.trim() || null;
  const normalizedLocation = locationText?.toLocaleLowerCase() ?? '';
  const locationSegments = normalizedLocation
    .split(',')
    .map((segment) => segment.trim());
  const cities = INDIA_CITIES.filter((city) =>
    normalizedLocation.includes(city.toLocaleLowerCase()),
  ).map((city) => (city === 'Bangalore' ? 'Bengaluru' : city));
  const countryCode =
    locationSegments.some((segment) =>
      ['india', 'in', 'ind'].includes(segment),
    ) || cities.length > 0
      ? 'IN'
      : null;

  return {
    sourceJobId: String(job.id),
    title: job.title.trim(),
    companyName,
    department:
      job.departments
        ?.map((department) => department.name.trim())
        .filter(Boolean)
        .join(' / ') || null,
    descriptionText: job.content ? htmlToPlainText(job.content) : null,
    locationText,
    countryCode,
    cities: [...new Set(cities)],
    workMode: normalizeWorkMode(job),
    employmentType: normalizeEmploymentType(job),
    seniorityLevel: normalizeSeniority(job),
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureApplicationUrl(job.absolute_url),
    publishedAt: parseOptionalDate(job.first_published ?? null),
  };
}

async function fetchGreenhouseJobs({
  providerKey,
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const boardToken = requireValidProviderKey(providerKey);

  let response: Response;

  try {
    response = await fetch(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(
        boardToken,
      )}/jobs?content=true`,
      {
        method: 'GET',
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
        message: 'The Greenhouse request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('Greenhouse jobs request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Greenhouse could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: 'The configured Greenhouse job board was not found.',
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'Greenhouse temporarily rate-limited this request.',
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Greenhouse returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error) {
    console.error('Greenhouse response parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Greenhouse returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }

  const parsedResponse = parseGreenhouseResponse(payload);

  return {
    jobs: parsedResponse.jobs.map((job) =>
      normalizeGreenhouseJob(job, companyName),
    ),
    snapshotType: 'FULL',
  };
}

export const greenhouseJobProvider: JobProviderAdapter = {
  provider: PortalProvider.GREENHOUSE,
  fetchJobs: fetchGreenhouseJobs,
};
