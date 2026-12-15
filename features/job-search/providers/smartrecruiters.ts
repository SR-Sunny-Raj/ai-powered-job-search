import 'server-only';

import {
  EmploymentType,
  PortalProvider,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import {
  ProviderAdapterError,
  type EnrichProviderJobsInput,
  type FetchProviderJobsInput,
  type JobProviderAdapter,
  type NormalizedProviderJob,
  type ProviderFetchResult,
} from '@/features/job-search/providers/types';
import { htmlToPlainText } from '@/features/job-search/providers/html-to-plain-text';

const PAGE_SIZE = 100;
const MAX_POSTINGS = 1_000;
const DETAIL_CONCURRENCY = 5;

type SmartRecruitersPosting = {
  id: string;
  name: string;
  releasedDate: string | null;
  location: {
    city: string | null;
    country: string | null;
    fullLocation: string | null;
    remote: boolean | null;
    hybrid: boolean | null;
  } | null;
  departmentLabel: string | null;
  functionLabel: string | null;
  employmentId: string | null;
  employmentLabel: string | null;
  experienceId: string | null;
  experienceLabel: string | null;
};

type SmartRecruitersListResponse = {
  totalFound: number;
  content: SmartRecruitersPosting[];
};

type SmartRecruitersPostingDetail = {
  id: string;
  descriptionText: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function optionalBoolean(value: unknown) {
  return typeof value === 'boolean' ? value : null;
}

function getNestedLabel(value: unknown) {
  return isRecord(value) ? optionalString(value.label) : null;
}

function getNestedId(value: unknown) {
  return isRecord(value) ? optionalString(value.id) : null;
}

function parsePosting(
  value: unknown,
  index: number,
): SmartRecruitersPosting {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `SmartRecruiters returned an invalid posting at position ${index}.`,
      retryable: false,
    });
  }

  const location = isRecord(value.location)
    ? {
        city: optionalString(value.location.city),
        country: optionalString(value.location.country),
        fullLocation: optionalString(value.location.fullLocation),
        remote: optionalBoolean(value.location.remote),
        hybrid: optionalBoolean(value.location.hybrid),
      }
    : null;

  return {
    id: value.id,
    name: value.name,
    releasedDate: optionalString(value.releasedDate),
    location,
    departmentLabel: getNestedLabel(value.department),
    functionLabel: getNestedLabel(value.function),
    employmentId: getNestedId(value.typeOfEmployment),
    employmentLabel: getNestedLabel(value.typeOfEmployment),
    experienceId: getNestedId(value.experienceLevel),
    experienceLabel: getNestedLabel(value.experienceLevel),
  };
}

function parseListResponse(value: unknown): SmartRecruitersListResponse {
  if (
    !isRecord(value) ||
    typeof value.totalFound !== 'number' ||
    !Number.isInteger(value.totalFound) ||
    value.totalFound < 0 ||
    !Array.isArray(value.content)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'SmartRecruiters returned an invalid postings response.',
      retryable: false,
    });
  }

  return {
    totalFound: value.totalFound,
    content: value.content.map(parsePosting),
  };
}

function getSectionText(
  sections: Record<string, unknown>,
  sectionName: string,
) {
  const section = sections[sectionName];

  if (!isRecord(section)) {
    return null;
  }

  return optionalString(section.text);
}

function parsePostingDetail(
  value: unknown,
  expectedPostingId: string,
): SmartRecruitersPostingDetail {
  if (
    !isRecord(value) ||
    value.id !== expectedPostingId ||
    !isRecord(value.jobAd) ||
    !isRecord(value.jobAd.sections)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `SmartRecruiters returned invalid details for posting "${expectedPostingId}".`,
      retryable: false,
    });
  }

  const descriptionHtml = [
    getSectionText(value.jobAd.sections, 'jobDescription'),
    getSectionText(value.jobAd.sections, 'qualifications'),
  ]
    .filter((section): section is string => Boolean(section))
    .join('\n');

  return {
    id: expectedPostingId,
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
  };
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
      message: 'The SmartRecruiters company identifier is invalid.',
      retryable: false,
    });
  }

  return normalizedProviderKey;
}

function parseOptionalDate(value: string | null) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'SmartRecruiters returned an invalid publication date.',
      retryable: false,
    });
  }

  return date;
}

function normalizeWorkMode(posting: SmartRecruitersPosting) {
  if (posting.location?.remote === true) {
    return WorkMode.REMOTE;
  }

  if (posting.location?.hybrid === true) {
    return WorkMode.HYBRID;
  }

  if (
    posting.location &&
    posting.location.remote === false &&
    posting.location.hybrid === false
  ) {
    return WorkMode.ONSITE;
  }

  return null;
}

function normalizeEmploymentType(posting: SmartRecruitersPosting) {
  const value = `${posting.employmentId ?? ''} ${
    posting.employmentLabel ?? ''
  }`.toLocaleLowerCase();

  if (value.includes('part')) {
    return EmploymentType.PART_TIME;
  }

  if (value.includes('contract')) {
    return EmploymentType.CONTRACT;
  }

  if (value.includes('temporary') || value.includes('temp')) {
    return EmploymentType.TEMPORARY;
  }

  if (value.includes('intern')) {
    return EmploymentType.INTERNSHIP;
  }

  if (value.includes('freelance')) {
    return EmploymentType.FREELANCE;
  }

  if (value.includes('permanent') || value.includes('full')) {
    return EmploymentType.FULL_TIME;
  }

  return null;
}

function normalizeSeniority(posting: SmartRecruitersPosting) {
  const value = `${posting.experienceId ?? ''} ${
    posting.experienceLabel ?? ''
  }`.toLocaleLowerCase();

  if (value.includes('entry')) {
    return SeniorityLevel.ENTRY_LEVEL;
  }

  if (value.includes('associate')) {
    return SeniorityLevel.ASSOCIATE;
  }

  if (value.includes('director')) {
    return SeniorityLevel.DIRECTOR;
  }

  if (value.includes('executive')) {
    return SeniorityLevel.EXECUTIVE;
  }

  if (value.includes('manager')) {
    return SeniorityLevel.MANAGER;
  }

  if (value.includes('lead')) {
    return SeniorityLevel.LEAD;
  }

  if (value.includes('senior') && !value.includes('mid_senior')) {
    return SeniorityLevel.SENIOR_LEVEL;
  }

  if (value.includes('mid') && !value.includes('mid_senior')) {
    return SeniorityLevel.MID_LEVEL;
  }

  return null;
}

function createApplicationUrl(
  companyIdentifier: string,
  postingId: string,
) {
  return `https://jobs.smartrecruiters.com/${encodeURIComponent(
    companyIdentifier,
  )}/${encodeURIComponent(postingId)}`;
}

function normalizePosting(
  posting: SmartRecruitersPosting,
  companyName: string,
  companyIdentifier: string,
): NormalizedProviderJob {
  const countryCode = posting.location?.country?.toUpperCase() ?? null;
  const city = posting.location?.city;

  return {
    sourceJobId: posting.id,
    title: posting.name.trim(),
    companyName,
    department: posting.departmentLabel ?? posting.functionLabel,
    descriptionText: null,
    locationText: posting.location?.fullLocation ?? city ?? null,
    countryCode:
      countryCode && /^[A-Z]{2}$/.test(countryCode) ? countryCode : null,
    cities: city ? [city] : [],
    workMode: normalizeWorkMode(posting),
    employmentType: normalizeEmploymentType(posting),
    seniorityLevel: normalizeSeniority(posting),
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: createApplicationUrl(companyIdentifier, posting.id),
    publishedAt: parseOptionalDate(posting.releasedDate),
  };
}

async function fetchPage({
  companyIdentifier,
  offset,
  signal,
}: {
  companyIdentifier: string;
  offset: number;
  signal: AbortSignal;
}) {
  let response: Response;

  try {
    response = await fetch(
      `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(
        companyIdentifier,
      )}/postings?limit=${PAGE_SIZE}&offset=${offset}&country=in`,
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
        message: 'The SmartRecruiters request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('SmartRecruiters postings request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'SmartRecruiters could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: 'The configured SmartRecruiters company was not found.',
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'SmartRecruiters temporarily rate-limited this request.',
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `SmartRecruiters returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error) {
    console.error('SmartRecruiters postings parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'SmartRecruiters returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }

  return parseListResponse(payload);
}

async function fetchPostingDetail({
  companyIdentifier,
  postingId,
  signal,
}: {
  companyIdentifier: string;
  postingId: string;
  signal: AbortSignal;
}) {
  let response: Response;

  try {
    response = await fetch(
      `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(
        companyIdentifier,
      )}/postings/${encodeURIComponent(postingId)}`,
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
        message: 'The SmartRecruiters detail request timed out.',
        retryable: true,
      });
    }

    console.error(
      `SmartRecruiters posting detail request failed for ${postingId}:`,
      error,
    );

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'SmartRecruiters job details could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: `SmartRecruiters posting "${postingId}" was not found.`,
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'SmartRecruiters temporarily rate-limited detail requests.',
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `SmartRecruiters returned HTTP ${response.status} for job details.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error) {
    console.error(
      `SmartRecruiters posting detail parsing failed for ${postingId}:`,
      error,
    );

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'SmartRecruiters returned invalid job detail JSON.',
      retryable: false,
      status: response.status,
    });
  }

  return parsePostingDetail(payload, postingId);
}

async function fetchSmartRecruitersJobs({
  providerKey,
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const companyIdentifier = requireValidProviderKey(providerKey);
  const postingsById = new Map<string, SmartRecruitersPosting>();
  let offset = 0;
  let totalFound = 0;
  let snapshotType: ProviderFetchResult['snapshotType'] = 'FULL';

  do {
    let page: SmartRecruitersListResponse;

    try {
      page = await fetchPage({
        companyIdentifier,
        offset,
        signal,
      });
    } catch (error) {
      if (postingsById.size > 0) {
        snapshotType = 'PARTIAL';
        break;
      }

      throw error;
    }

    totalFound = page.totalFound;

    for (const posting of page.content) {
      postingsById.set(posting.id, posting);
    }

    offset += page.content.length;

    if ((page.content.length === 0 && offset < totalFound) || signal.aborted) {
      snapshotType = 'PARTIAL';
      break;
    }
  } while (offset < totalFound && postingsById.size < MAX_POSTINGS);

  if (
    totalFound > MAX_POSTINGS ||
    postingsById.size < Math.min(totalFound, MAX_POSTINGS)
  ) {
    snapshotType = 'PARTIAL';
  }

  return {
    jobs: [...postingsById.values()].map((posting) =>
      normalizePosting(posting, companyName, companyIdentifier),
    ),
    snapshotType,
  };
}

async function enrichSmartRecruitersJobs({
  providerKey,
  jobs,
  signal,
}: EnrichProviderJobsInput) {
  const companyIdentifier = requireValidProviderKey(providerKey);
  const enrichedJobs = [...jobs];
  let nextIndex = 0;

  const workers = Array.from(
    {
      length: Math.min(DETAIL_CONCURRENCY, jobs.length),
    },
    async () => {
      while (nextIndex < jobs.length) {
        const currentIndex = nextIndex;
        nextIndex += 1;

        const job = jobs[currentIndex];
        const detail = await fetchPostingDetail({
          companyIdentifier,
          postingId: job.sourceJobId,
          signal,
        });

        enrichedJobs[currentIndex] = {
          ...job,
          descriptionText: detail.descriptionText ?? job.descriptionText,
        };
      }
    },
  );

  await Promise.all(workers);

  return enrichedJobs;
}

export const smartRecruitersJobProvider: JobProviderAdapter = {
  provider: PortalProvider.SMARTRECRUITERS,
  fetchJobs: fetchSmartRecruitersJobs,
  enrichJobs: enrichSmartRecruitersJobs,
};
