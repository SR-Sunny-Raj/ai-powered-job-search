import 'server-only';

import {
  EmploymentType,
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { htmlToPlainText } from '@/features/job-search/providers/html-to-plain-text';
import { techHubNamesByCountry } from '@/lib/locations/tech-hubs';
import {
  parseRetryAfterMs,
  retryProviderOperation,
} from './provider-retry';
import {
  ProviderAdapterError,
  type EnrichProviderJobsInput,
  type FetchProviderJobsInput,
  type JobProviderAdapter,
  type NormalizedProviderJob,
  type ProviderFetchResult,
} from '@/features/job-search/providers/types';

const PAGE_SIZE = 20;
const MAX_POSTINGS = 500;
const INDIA_LOCATION_NAMES = [
  ...(techHubNamesByCountry.get('IN')?.keys() ?? []),
  'Bangalore',
].map((city) => city.toLocaleLowerCase());
const DETAIL_CONCURRENCY = 2;
const WORKDAY_REQUEST_INTERVAL_MS = 350;
const workdayQueuesByOrigin = new Map<
  string,
  { queue: Promise<void>; nextAt: number }
>();
const workdaySessionCookies = new Map<string, string>();
const workdayCsrfTokens = new Map<string, string>();

type WorkdayConfiguration = {
  tenant: string;
  shard: string;
  site: string;
};

type WorkdayPosting = {
  title: string;
  externalPath: string;
  locationsText: string | null;
  bulletFields: string[];
};

type WorkdayListResponse = {
  total: number;
  jobPostings: WorkdayPosting[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function requireConfiguration(providerKey: string): WorkdayConfiguration {
  const parts = providerKey.split('|').map((part) => part.trim());

  if (
    parts.length !== 3 ||
    parts.some(
      (part) =>
        !part ||
        part.length > 120 ||
        !/^[a-z0-9_-]+$/i.test(part),
    ) ||
    !/^wd\d+$/i.test(parts[1])
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Workday provider configuration is invalid.',
      retryable: false,
    });
  }

  return {
    tenant: parts[0],
    shard: parts[1].toLocaleLowerCase(),
    site: parts[2],
  };
}

function getBaseUrl(configuration: WorkdayConfiguration) {
  return `https://${configuration.tenant}.${configuration.shard}.myworkdayjobs.com`;
}

function parseListResponse(value: unknown): WorkdayListResponse {
  if (
    !isRecord(value) ||
    typeof value.total !== 'number' ||
    !Number.isInteger(value.total) ||
    value.total < 0 ||
    !Array.isArray(value.jobPostings)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Workday returned an invalid postings response.',
      retryable: false,
    });
  }

  return {
    total: value.total,
    jobPostings: value.jobPostings.map((posting, index) => {
      if (
        !isRecord(posting) ||
        typeof posting.title !== 'string' ||
        typeof posting.externalPath !== 'string'
      ) {
        throw new ProviderAdapterError({
          code: 'INVALID_RESPONSE',
          message: `Workday returned an invalid posting at position ${index}.`,
          retryable: false,
        });
      }

      return {
        title: posting.title,
        externalPath: posting.externalPath,
        locationsText: optionalString(posting.locationsText),
        bulletFields: Array.isArray(posting.bulletFields)
          ? posting.bulletFields.filter(
              (field): field is string =>
                typeof field === 'string' && Boolean(field.trim()),
            )
          : [],
      };
    }),
  };
}

function normalizeEmploymentType(values: string[]) {
  const value = values.join(' ').toLocaleLowerCase();

  if (value.includes('part time') || value.includes('part-time')) {
    return EmploymentType.PART_TIME;
  }

  if (value.includes('contract')) {
    return EmploymentType.CONTRACT;
  }

  if (value.includes('temporary')) {
    return EmploymentType.TEMPORARY;
  }

  if (value.includes('intern')) {
    return EmploymentType.INTERNSHIP;
  }

  if (value.includes('full time') || value.includes('full-time')) {
    return EmploymentType.FULL_TIME;
  }

  return null;
}

function normalizeWorkMode(locationText: string | null) {
  const value = locationText?.toLocaleLowerCase() ?? '';

  if (value.includes('remote')) {
    return WorkMode.REMOTE;
  }

  if (value.includes('hybrid')) {
    return WorkMode.HYBRID;
  }

  return null;
}

function isIndiaLocation(locationText: string | null) {
  const normalized = locationText?.toLocaleLowerCase() ?? '';

  return (
    normalized.includes('india') ||
    /^(?:in)(?:\s|,)/i.test(normalized) ||
    INDIA_LOCATION_NAMES.some((city) => normalized.includes(city))
  );
}

function normalizePosting(
  posting: WorkdayPosting,
  companyName: string,
  configuration: WorkdayConfiguration,
): NormalizedProviderJob {
  const locationText = posting.locationsText;
  const applicationUrl = new URL(
    `/${configuration.site}${posting.externalPath}`,
    getBaseUrl(configuration),
  ).toString();

  return {
    sourceJobId: posting.externalPath,
    title: posting.title.trim(),
    companyName,
    department: null,
    descriptionText: null,
    locationText,
    countryCode: isIndiaLocation(locationText) ? 'IN' : null,
    cities: [],
    workMode: normalizeWorkMode(locationText),
    employmentType: normalizeEmploymentType(posting.bulletFields),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl,
    publishedAt: null,
  };
}

async function scheduleWorkdayRequest<T>({
  origin,
  operation,
  signal,
}: {
  origin: string;
  operation: () => Promise<T>;
  signal: AbortSignal;
}) {
  const entry = workdayQueuesByOrigin.get(origin) ?? {
    queue: Promise.resolve(),
    nextAt: 0,
  };
  const previousRequest = entry.queue;
  let releaseRequest: () => void = () => undefined;

  entry.queue = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  workdayQueuesByOrigin.set(origin, entry);

  await previousRequest;

  try {
    const waitMs = Math.max(entry.nextAt - Date.now(), 0);

    if (waitMs > 0) {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          signal.removeEventListener('abort', abort);
          resolve();
        }, waitMs);
        const abort = () => {
          clearTimeout(timeout);
          reject(
            new ProviderAdapterError({
              code: 'REQUEST_ABORTED',
              message: 'The Workday request was cancelled or timed out.',
              retryable: true,
            }),
          );
        };

        signal.addEventListener('abort', abort, { once: true });

        if (signal.aborted) {
          abort();
        }
      });
    }

    return await operation();
  } finally {
    entry.nextAt = Date.now() + WORKDAY_REQUEST_INTERVAL_MS;
    releaseRequest();
  }
}

function updateWorkdaySessionCookies(
  origin: string,
  response: Response,
) {
  const cookies = response.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0]?.trim())
    .filter((value): value is string => Boolean(value));

  if (cookies.length > 0) {
    workdaySessionCookies.set(origin, cookies.join('; '));

    for (const cookie of cookies) {
      const [name, ...rest] = cookie.split('=');

      if (name?.trim() === 'CALYPSO_CSRF_TOKEN' && rest.length > 0) {
        workdayCsrfTokens.set(origin, rest.join('=').trim());
      }
    }
  }
}

async function bootstrapWorkdaySession(
  requestUrl: URL,
  signal: AbortSignal,
) {
  const pathParts = requestUrl.pathname.split('/').filter(Boolean);
  const site = pathParts[3];

  if (!site) {
    return;
  }

  const landingUrl = new URL(
    `/${encodeURIComponent(decodeURIComponent(site))}`,
    requestUrl.origin,
  );

  try {
    const response = await scheduleWorkdayRequest({
      origin: requestUrl.origin,
      signal,
      operation: () =>
        fetch(landingUrl, {
          method: 'GET',
          headers: {
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          },
          cache: 'no-store',
          redirect: 'follow',
          signal,
        }),
    });

    if (response.ok) {
      updateWorkdaySessionCookies(requestUrl.origin, response);
    }
  } catch {
    // Best-effort session bootstrap; let the API request determine final error status.
  }
}

function getWorkdayReferer(requestUrl: URL) {
  const pathParts = requestUrl.pathname.split('/').filter(Boolean);
  const site = pathParts[3];

  return site
    ? `${requestUrl.origin}/${encodeURIComponent(decodeURIComponent(site))}`
    : `${requestUrl.origin}/`;
}

async function requestJsonOnce({
  url,
  signal,
  body,
}: {
  url: string;
  signal: AbortSignal;
  body?: unknown;
}) {
  let response: Response;
  const requestUrl = new URL(url);

  try {
    response = await scheduleWorkdayRequest({
      origin: requestUrl.origin,
      signal,
      operation: () =>
        fetch(url, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            Accept: 'application/json',
            'Accept-Language': 'en-US,en;q=0.9',
            Origin: requestUrl.origin,
            Referer: getWorkdayReferer(requestUrl),
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
            ...(workdaySessionCookies.has(requestUrl.origin)
              ? {
                  Cookie:
                    workdaySessionCookies.get(requestUrl.origin) ?? '',
                }
              : {}),
            ...(workdayCsrfTokens.has(requestUrl.origin)
              ? {
                  'X-CALYPSO-CSRF-TOKEN':
                    workdayCsrfTokens.get(requestUrl.origin) ?? '',
                }
              : {}),
            ...(body === undefined
              ? {}
              : { 'Content-Type': 'application/json' }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          cache: 'no-store',
          signal,
        }),
    });
  } catch (error) {
    if (signal.aborted) {
      throw new ProviderAdapterError({
        code: 'REQUEST_ABORTED',
        message: 'The Workday request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('Workday request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Workday could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: 'The configured Workday career site was not found.',
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    workdaySessionCookies.delete(requestUrl.origin);
    workdayCsrfTokens.delete(requestUrl.origin);
    await bootstrapWorkdaySession(requestUrl, signal);

    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'Workday temporarily rate-limited this request.',
      retryable: true,
      status: response.status,
      retryAfterMs: Math.max(
        parseRetryAfterMs(response.headers.get('retry-after')) ?? 0,
        2_000,
      ),
    });
  }

  if (
    response.status === 400 ||
    response.status === 401 ||
    response.status === 403 ||
    response.status === 422
  ) {
    workdaySessionCookies.delete(requestUrl.origin);
    workdayCsrfTokens.delete(requestUrl.origin);
    await bootstrapWorkdaySession(requestUrl, signal);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Workday returned HTTP ${response.status}.`,
      retryable: true,
      status: response.status,
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Workday returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  try {
    return (await response.json()) as unknown;
  } catch (error) {
    console.error('Workday response parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Workday returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }
}

function requestJson(input: {
  url: string;
  signal: AbortSignal;
  body?: unknown;
}) {
  return retryProviderOperation({
    operation: () => requestJsonOnce(input),
    signal: input.signal,
  });
}

async function fetchWorkdayJobs({
  providerKey,
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const configuration = requireConfiguration(providerKey);
  const postingsByPath = new Map<string, WorkdayPosting>();
  const jobsUrl = `${getBaseUrl(configuration)}/wday/cxs/${encodeURIComponent(
    configuration.tenant,
  )}/${encodeURIComponent(configuration.site)}/jobs`;
  let offset = 0;
  let total: number | null = null;
  let searchText = 'India';

  do {
    let page: WorkdayListResponse;

    try {
      const payload = await requestJson({
        url: jobsUrl,
        signal,
        body: {
          appliedFacets: {},
          limit: PAGE_SIZE,
          offset,
          searchText,
        },
      });

      page = parseListResponse(payload);
    } catch (error) {
      if (postingsByPath.size > 0) {
        break;
      }

      throw error;
    }

    if (
      offset === 0 &&
      searchText === 'India' &&
      page.total === 0 &&
      page.jobPostings.length === 0
    ) {
      searchText = '';
      const unfilteredPayload = await requestJson({
        url: jobsUrl,
        signal,
        body: {
          appliedFacets: {},
          limit: PAGE_SIZE,
          offset: 0,
          searchText: '',
        },
      });

      page = parseListResponse(unfilteredPayload);
    }

    total ??= page.total;

    for (const posting of page.jobPostings) {
      postingsByPath.set(posting.externalPath, posting);
    }

    offset += page.jobPostings.length;

    if (page.jobPostings.length === 0) {
      break;
    }
  } while (
    total !== null &&
    offset < total &&
    postingsByPath.size < MAX_POSTINGS
  );

  return {
    jobs: [...postingsByPath.values()].map((posting) =>
      normalizePosting(posting, companyName, configuration),
    ),
    snapshotType:
      total !== null &&
      postingsByPath.size >= total &&
      total <= MAX_POSTINGS
        ? 'FULL'
        : 'PARTIAL',
  };
}

async function enrichWorkdayJobs({
  providerKey,
  jobs,
  signal,
}: EnrichProviderJobsInput) {
  const configuration = requireConfiguration(providerKey);
  const enrichedJobs = [...jobs];
  let nextIndex = 0;

  const workers = Array.from(
    {
      length: Math.min(DETAIL_CONCURRENCY, jobs.length),
    },
    async () => {
      while (nextIndex < jobs.length) {
        if (signal.aborted) {
          break;
        }

        const currentIndex = nextIndex;
        nextIndex += 1;
        const job = jobs[currentIndex];

        try {
          const payload = await requestJson({
            url: `${getBaseUrl(configuration)}/wday/cxs/${encodeURIComponent(
              configuration.tenant,
            )}/${encodeURIComponent(configuration.site)}${job.sourceJobId}`,
            signal,
          });

          if (!isRecord(payload) || !isRecord(payload.jobPostingInfo)) {
            continue;
          }

          const descriptionHtml = optionalString(
            payload.jobPostingInfo.jobDescription,
          );
          const locationText =
            optionalString(payload.jobPostingInfo.location) ??
            job.locationText;
          const publishedValue = optionalString(
            payload.jobPostingInfo.startDate,
          );
          const publishedAt = publishedValue
            ? new Date(publishedValue)
            : job.publishedAt;

          if (publishedAt && Number.isNaN(publishedAt.getTime())) {
            continue;
          }

          enrichedJobs[currentIndex] = {
            ...job,
            descriptionText: descriptionHtml
              ? htmlToPlainText(descriptionHtml)
              : job.descriptionText,
            locationText,
            countryCode: isIndiaLocation(locationText)
              ? 'IN'
              : job.countryCode,
            publishedAt,
          };
        } catch {
          // Detail enrichment is best-effort; keep the list-level job entry.
        }
      }
    },
  );

  await Promise.all(workers);

  return enrichedJobs;
}

export const workdayJobProvider: JobProviderAdapter = {
  provider: PortalProvider.WORKDAY,
  fetchJobs: fetchWorkdayJobs,
  enrichJobs: enrichWorkdayJobs,
};
