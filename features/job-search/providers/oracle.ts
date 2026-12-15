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

const PAGE_SIZE = 25;
const MAX_POSTINGS = 500;

type OracleConfiguration = {
  host: string;
  siteNumber: string;
  careerSiteUrl: string;
};

type OracleLocationFacet = {
  id: string;
  name: string;
};

type OraclePosting = {
  id: string;
  title: string;
  postedDate: string | null;
  primaryLocationCountry: string | null;
  primaryLocation: string | null;
  workplaceType: string | null;
  jobSchedule: string | null;
  jobFunction: string | null;
  shortDescription: string | null;
  qualifications: string | null;
  responsibilities: string | null;
};

type OracleSearchResponse = {
  totalJobsCount: number;
  locations: OracleLocationFacet[];
  jobs: OraclePosting[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function requireConfiguration(providerKey: string): OracleConfiguration {
  const [hostInput, siteNumberInput, careerSiteUrlInput, ...extraParts] =
    providerKey.split('|').map((part) => part.trim());

  if (
    extraParts.length > 0 ||
    !hostInput ||
    !siteNumberInput ||
    !careerSiteUrlInput ||
    hostInput.length > 180 ||
    !/^[a-z0-9.-]+$/i.test(hostInput) ||
    !/^[a-z0-9_-]+$/i.test(siteNumberInput)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Oracle career site configuration is invalid.',
      retryable: false,
    });
  }

  let careerSiteUrl: URL;

  try {
    careerSiteUrl = new URL(careerSiteUrlInput);
  } catch {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Oracle career site URL is invalid.',
      retryable: false,
    });
  }

  if (
    careerSiteUrl.protocol !== 'https:' ||
    careerSiteUrl.username ||
    careerSiteUrl.password
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Oracle career site URL must use HTTPS.',
      retryable: false,
    });
  }

  return {
    host: hostInput.toLocaleLowerCase(),
    siteNumber: /^CX_\d+$/i.test(siteNumberInput)
      ? siteNumberInput.toUpperCase()
      : siteNumberInput,
    careerSiteUrl: careerSiteUrl.toString(),
  };
}

function parseSearchResponse(value: unknown): OracleSearchResponse {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    !isRecord(value.items[0])
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Oracle returned an invalid jobs response.',
      retryable: false,
    });
  }

  const search = value.items[0];

  if (
    typeof search.TotalJobsCount !== 'number' ||
    !Number.isInteger(search.TotalJobsCount) ||
    search.TotalJobsCount < 0
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Oracle returned an invalid job count.',
      retryable: false,
    });
  }

  const locations = Array.isArray(search.locationsFacet)
    ? search.locationsFacet.map((location, index) => {
        if (
          !isRecord(location) ||
          (typeof location.Id !== 'number' &&
            typeof location.Id !== 'string') ||
          typeof location.Name !== 'string'
        ) {
          throw new ProviderAdapterError({
            code: 'INVALID_RESPONSE',
            message: `Oracle returned an invalid location at position ${index}.`,
            retryable: false,
          });
        }

        return {
          id: String(location.Id),
          name: location.Name.trim(),
        };
      })
    : [];
  const jobs = Array.isArray(search.requisitionList)
    ? search.requisitionList.map((job, index) => {
        if (
          !isRecord(job) ||
          (typeof job.Id !== 'string' && typeof job.Id !== 'number') ||
          typeof job.Title !== 'string'
        ) {
          throw new ProviderAdapterError({
            code: 'INVALID_RESPONSE',
            message: `Oracle returned an invalid job at position ${index}.`,
            retryable: false,
          });
        }

        return {
          id: String(job.Id),
          title: job.Title,
          postedDate: optionalString(job.PostedDate),
          primaryLocationCountry: optionalString(
            job.PrimaryLocationCountry,
          ),
          primaryLocation: optionalString(job.PrimaryLocation),
          workplaceType: optionalString(job.WorkplaceType),
          jobSchedule: optionalString(job.JobSchedule),
          jobFunction: optionalString(job.JobFunction),
          shortDescription: optionalString(job.ShortDescriptionStr),
          qualifications: optionalString(job.ExternalQualificationsStr),
          responsibilities: optionalString(
            job.ExternalResponsibilitiesStr,
          ),
        };
      })
    : [];

  return {
    totalJobsCount: search.TotalJobsCount,
    locations,
    jobs,
  };
}

function normalizeWorkMode(value: string | null) {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (normalized.includes('remote')) {
    return WorkMode.REMOTE;
  }

  if (normalized.includes('hybrid')) {
    return WorkMode.HYBRID;
  }

  if (normalized.includes('site')) {
    return WorkMode.ONSITE;
  }

  return null;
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

  if (normalized.includes('full')) {
    return EmploymentType.FULL_TIME;
  }

  return null;
}

function normalizePosting(
  posting: OraclePosting,
  companyName: string,
  configuration: OracleConfiguration,
): NormalizedProviderJob {
  const descriptionHtml = [
    posting.shortDescription,
    posting.responsibilities,
    posting.qualifications,
  ]
    .filter((entry): entry is string => Boolean(entry))
    .join('\n');
  const publishedAt = posting.postedDate
    ? new Date(posting.postedDate)
    : null;

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Oracle returned an invalid posting date.',
      retryable: false,
    });
  }

  return {
    sourceJobId: posting.id,
    title: posting.title.trim(),
    companyName,
    department: posting.jobFunction,
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
    locationText: posting.primaryLocation,
    countryCode:
      posting.primaryLocationCountry?.toUpperCase() === 'IN'
        ? 'IN'
        : null,
    cities: [],
    workMode: normalizeWorkMode(posting.workplaceType),
    employmentType: normalizeEmploymentType(posting.jobSchedule),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: new URL(
      `job/${encodeURIComponent(posting.id)}`,
      configuration.careerSiteUrl.endsWith('/')
        ? configuration.careerSiteUrl
        : `${configuration.careerSiteUrl}/`,
    ).toString(),
    publishedAt,
  };
}

async function requestSearch({
  configuration,
  limit,
  offset,
  selectedLocationId,
  signal,
}: {
  configuration: OracleConfiguration;
  limit: number;
  offset: number;
  selectedLocationId?: string;
  signal: AbortSignal;
}) {
  const finderParts = [
    `siteNumber=${configuration.siteNumber}`,
    `limit=${limit}`,
    `offset=${offset}`,
    ...(selectedLocationId
      ? [`selectedLocationsFacet=${selectedLocationId}`]
      : []),
  ];
  const searchParams = new URLSearchParams({
    onlyData: 'true',
    expand: 'requisitionList',
    finder: `findReqs;${finderParts.join(',')}`,
  });
  const url = `https://${
    configuration.host
  }/hcmRestApi/resources/latest/recruitingCEJobRequisitions?${searchParams}`;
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
        message: 'The Oracle request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('Oracle careers request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Oracle Recruiting could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: 'The configured Oracle career site was not found.',
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'Oracle Recruiting temporarily rate-limited this request.',
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Oracle Recruiting returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error) {
    console.error('Oracle careers response parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Oracle Recruiting returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }

  return parseSearchResponse(payload);
}

async function fetchOracleJobs({
  providerKey,
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const configuration = requireConfiguration(providerKey);
  const facetResponse = await requestSearch({
    configuration,
    limit: 1,
    offset: 0,
    signal,
  });
  const indiaLocation = facetResponse.locations.find(
    (location) => location.name.toLocaleLowerCase() === 'india',
  );

  if (!indiaLocation) {
    return {
      jobs: [],
      snapshotType: 'FULL',
    };
  }

  const postingsById = new Map<string, OraclePosting>();
  let offset = 0;
  let total = 0;

  do {
    let page: OracleSearchResponse;

    try {
      page = await requestSearch({
        configuration,
        limit: PAGE_SIZE,
        offset,
        selectedLocationId: indiaLocation.id,
        signal,
      });
    } catch (error) {
      if (postingsById.size > 0) {
        break;
      }

      throw error;
    }

    total = page.totalJobsCount;

    for (const job of page.jobs) {
      postingsById.set(job.id, job);
    }

    offset += page.jobs.length;

    if (page.jobs.length === 0 || signal.aborted) {
      break;
    }
  } while (offset < total && postingsById.size < MAX_POSTINGS);

  return {
    jobs: [...postingsById.values()].map((posting) =>
      normalizePosting(posting, companyName, configuration),
    ),
    snapshotType:
      postingsById.size >= total && total <= MAX_POSTINGS
        ? 'FULL'
        : 'PARTIAL',
  };
}

export const oracleJobProvider: JobProviderAdapter = {
  provider: PortalProvider.ORACLE,
  fetchJobs: fetchOracleJobs,
};
