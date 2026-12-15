import 'server-only';

import {
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { parseRetryAfterMs, retryProviderOperation } from './provider-retry';
import {
  ProviderAdapterError,
  type FetchProviderJobsInput,
  type JobProviderAdapter,
  type NormalizedProviderJob,
  type ProviderFetchResult,
} from '@/features/job-search/providers/types';

const PAGE_SIZE = 10;
const MAX_POSTINGS = 500;
const PAGE_DELAY_MS = 100;

type EightfoldPosting = {
  id: string;
  name: string;
  locations: string[];
  standardizedLocations: string[];
  postedTimestamp: number | null;
  department: string | null;
  workLocationOption: string | null;
  positionUrl: string;
};

type EightfoldSearchResponse = {
  count: number;
  positions: EightfoldPosting[];
};

const TRUSTED_CUSTOM_HOSTS = new Set([
  'apply.careers.microsoft.com',
  'jobs.vodafone.com',
]);

type EightfoldConfiguration = {
  host: string;
  domain: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function requireConfiguration(providerKey: string): EightfoldConfiguration {
  const normalized = providerKey.trim().toLocaleLowerCase();
  const [hostInput, domainInput, ...extraParts] = normalized.split('|');
  const host =
    domainInput === undefined
      ? 'apply.careers.microsoft.com'
      : hostInput;
  const domain = domainInput ?? hostInput;

  if (
    extraParts.length > 0 ||
    (!TRUSTED_CUSTOM_HOSTS.has(host) &&
      !host.endsWith('.eightfold.ai')) ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) ||
    !domain ||
    domain.length > 180 ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Eightfold company domain is invalid.',
      retryable: false,
    });
  }

  return { host, domain };
}

function parseSearchResponse(value: unknown): EightfoldSearchResponse {
  if (
    !isRecord(value) ||
    value.status !== 200 ||
    !isRecord(value.data) ||
    typeof value.data.count !== 'number' ||
    !Number.isInteger(value.data.count) ||
    value.data.count < 0 ||
    !Array.isArray(value.data.positions)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Eightfold returned an invalid jobs response.',
      retryable: false,
    });
  }

  return {
    count: value.data.count,
    positions: value.data.positions.map((position, index) => {
      if (
        !isRecord(position) ||
        (typeof position.id !== 'string' &&
          typeof position.id !== 'number') ||
        typeof position.name !== 'string' ||
        typeof position.positionUrl !== 'string'
      ) {
        throw new ProviderAdapterError({
          code: 'INVALID_RESPONSE',
          message: `Eightfold returned an invalid job at position ${index}.`,
          retryable: false,
        });
      }

      return {
        id: String(position.id),
        name: position.name,
        locations: Array.isArray(position.locations)
          ? position.locations.filter(
              (location): location is string =>
                typeof location === 'string' && Boolean(location.trim()),
            )
          : [],
        standardizedLocations: Array.isArray(
          position.standardizedLocations,
        )
          ? position.standardizedLocations.filter(
              (location): location is string =>
                typeof location === 'string' && Boolean(location.trim()),
            )
          : [],
        postedTimestamp:
          typeof position.postedTs === 'number' &&
          Number.isFinite(position.postedTs)
            ? position.postedTs
            : null,
        department: optionalString(position.department),
        workLocationOption: optionalString(position.workLocationOption),
        positionUrl: position.positionUrl,
      };
    }),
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

function normalizePosting(
  posting: EightfoldPosting,
  companyName: string,
  configuration: EightfoldConfiguration,
  isIndiaFiltered: boolean,
): NormalizedProviderJob | null {
  const publishedAt =
    posting.postedTimestamp === null
      ? null
      : new Date(posting.postedTimestamp * 1_000);

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    return null;
  }

  const cities = posting.standardizedLocations
    .map((location) => location.split(',')[0]?.trim())
    .filter((city): city is string => Boolean(city));

  let applicationUrl: URL;

  try {
    applicationUrl = new URL(
      posting.positionUrl,
      `https://${configuration.host}`,
    );
  } catch {
    return null;
  }

  if (applicationUrl.protocol !== 'https:') {
    return null;
  }

  const locationText = posting.locations.join(' / ') || null;
  const hasIndiaLocation =
    isIndiaFiltered ||
    Boolean(locationText && /\bindia\b/i.test(locationText));

  return {
    sourceJobId: posting.id,
    title: posting.name.trim(),
    companyName,
    department: posting.department,
    descriptionText: null,
    locationText,
    countryCode: hasIndiaLocation ? 'IN' : null,
    cities: [...new Set(cities)],
    workMode: normalizeWorkMode(posting.workLocationOption),
    employmentType: null,
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: applicationUrl.toString(),
    publishedAt,
  };
}

function waitForPageDelay(ms: number, signal: AbortSignal) {
  if (signal.aborted) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchPageOnce({
  host,
  domain,
  location,
  start,
  signal,
}: {
  host: string;
  domain: string;
  location: string;
  start: number;
  signal: AbortSignal;
}) {
  const searchParams = new URLSearchParams({
    domain,
    query: '',
    location,
    start: String(start),
  });
  let response: Response;

  try {
    response = await fetch(
      `https://${host}/api/pcsx/search?${searchParams}`,
      {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en-US,en;q=0.9',
          Referer: `https://${host}/careers`,
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        },
        cache: 'no-store',
        signal,
      },
    );
  } catch (error) {
    if (signal.aborted) {
      throw new ProviderAdapterError({
        code: 'REQUEST_ABORTED',
        message: 'The Eightfold request was cancelled or timed out.',
        retryable: true,
      });
    }

    console.error('Eightfold careers request failed:', error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Eightfold could not be reached.',
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: 'The configured Eightfold career site was not found.',
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: 'Eightfold temporarily rate-limited this request.',
      retryable: true,
      status: response.status,
      retryAfterMs: parseRetryAfterMs(
        response.headers.get('retry-after'),
      ),
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Eightfold returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch (error) {
    console.error('Eightfold careers response parsing failed:', error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Eightfold returned invalid JSON.',
      retryable: false,
      status: response.status,
    });
  }

  return parseSearchResponse(payload);
}

function fetchPage(input: {
  host: string;
  domain: string;
  location: string;
  start: number;
  signal: AbortSignal;
}) {
  return retryProviderOperation({
    operation: () => fetchPageOnce(input),
    signal: input.signal,
  });
}

async function fetchEightfoldJobs({
  providerKey,
  companyName,
  signal,
}: FetchProviderJobsInput): Promise<ProviderFetchResult> {
  const configuration = requireConfiguration(providerKey);
  let location = 'India';
  let firstPage = await fetchPage({
    ...configuration,
    location,
    start: 0,
    signal,
  });

  if (firstPage.count === 0 && firstPage.positions.length === 0) {
    location = '';
    firstPage = await fetchPage({
      ...configuration,
      location,
      start: 0,
      signal,
    });
  }

  const targetCount = Math.min(firstPage.count, MAX_POSTINGS);
  const postingsById = new Map(
    firstPage.positions.map((position) => [position.id, position]),
  );

  for (let start = PAGE_SIZE; start < targetCount; start += PAGE_SIZE) {
    if (signal.aborted) {
      break;
    }

    await waitForPageDelay(PAGE_DELAY_MS, signal);

    if (signal.aborted) {
      break;
    }

    try {
      const page = await fetchPage({
        ...configuration,
        location,
        start,
        signal,
      });

      for (const posting of page.positions) {
        postingsById.set(posting.id, posting);
      }

      if (page.positions.length === 0) {
        break;
      }
    } catch {
      // Preserve jobs already fetched from earlier pages if a later page is rate-limited or fails.
      break;
    }
  }

  const normalizedJobs = [...postingsById.values()]
    .slice(0, targetCount)
    .map((posting) =>
      normalizePosting(posting, companyName, configuration, location === 'India'),
    )
    .filter((job): job is NormalizedProviderJob => job !== null);

  return {
    jobs: normalizedJobs,
    snapshotType:
      postingsById.size >= firstPage.count &&
      firstPage.count <= MAX_POSTINGS
        ? 'FULL'
        : 'PARTIAL',
  };
}

export const eightfoldJobProvider: JobProviderAdapter = {
  provider: PortalProvider.EIGHTFOLD,
  fetchJobs: fetchEightfoldJobs,
};
