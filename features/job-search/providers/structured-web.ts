import 'server-only';

import { XMLParser } from 'fast-xml-parser';
import { parse } from 'node-html-parser';
import {
  EmploymentType,
  PortalProvider,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { techHubNamesByCountry } from '@/lib/locations/tech-hubs';
import { detectJobProvider } from '@/lib/portals/detect-job-provider';
import { extractJobsWithAiFallback } from './extract-jobs-with-ai';
import { htmlToPlainText } from './html-to-plain-text';
import { fetchSafePublicText } from './safe-public-web';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
  type NormalizedProviderJob,
} from './types';

const PAGE_MAX_BYTES = 2 * 1024 * 1024;
const SITEMAP_MAX_BYTES = 10 * 1024 * 1024;
const MAX_SITEMAPS = 5;
const MAX_SITEMAP_URLS = 500;
const MAX_JOB_PAGES = 40;
const INDIA_CITIES = [
  ...(techHubNamesByCountry.get('IN')?.keys() ?? []),
  'Bangalore',
].map((city) => city.toLocaleLowerCase());

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function requireCareerUrl(providerKey: string) {
  let url: URL;

  try {
    url = new URL(providerKey);
  } catch {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The structured career site URL is invalid.',
      retryable: false,
    });
  }

  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'Structured career sites must use standard HTTPS URLs.',
      retryable: false,
    });
  }

  url.hash = '';
  return url;
}

function normalizeEmploymentType(value: unknown) {
  const normalized = asArray(value)
    .map(optionalString)
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase();

  if (normalized.includes('part')) return EmploymentType.PART_TIME;
  if (normalized.includes('contract')) return EmploymentType.CONTRACT;
  if (normalized.includes('intern')) return EmploymentType.INTERNSHIP;
  if (normalized.includes('temp')) return EmploymentType.TEMPORARY;
  if (normalized.includes('freelance')) return EmploymentType.FREELANCE;
  if (normalized.includes('full')) return EmploymentType.FULL_TIME;
  return null;
}

function normalizeWorkMode(value: unknown) {
  const normalized = optionalString(value)?.toLocaleLowerCase() ?? '';

  if (normalized.includes('telecommute') || normalized.includes('remote')) {
    return WorkMode.REMOTE;
  }

  if (normalized.includes('hybrid')) return WorkMode.HYBRID;
  if (normalized.includes('site') || normalized.includes('office')) {
    return WorkMode.ONSITE;
  }

  return null;
}

function parseDate(value: unknown) {
  const normalized = optionalString(value);

  if (!normalized) return null;

  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getIdentifier(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }

  if (!isRecord(value)) return null;

  const identifier =
    optionalString(value.value) ??
    optionalString(value.name) ??
    optionalString(value.propertyID);

  return identifier;
}

function collectJobPostingObjects(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.flatMap(collectJobPostingObjects);
  }

  if (!isRecord(value)) return [];

  const typeValues = asArray(value['@type'])
    .map(optionalString)
    .filter(Boolean);
  const ownJobs = typeValues.some(
    (type) => type?.toLocaleLowerCase() === 'jobposting',
  )
    ? [value]
    : [];

  return [
    ...ownJobs,
    ...collectJobPostingObjects(value['@graph']),
  ];
}

function parseLocation(value: unknown) {
  const entries = asArray(value).filter(isRecord);
  const cities: string[] = [];
  const countries: string[] = [];
  const locationParts: string[] = [];

  for (const entry of entries) {
    const address = isRecord(entry.address) ? entry.address : entry;
    const city = optionalString(address.addressLocality);
    const region = optionalString(address.addressRegion);
    const countryValue = isRecord(address.addressCountry)
      ? optionalString(address.addressCountry.name)
      : optionalString(address.addressCountry);

    if (city) cities.push(city);
    if (countryValue) countries.push(countryValue);
    locationParts.push(
      [city, region, countryValue].filter(Boolean).join(', '),
    );
  }

  const country = countries[0]?.toLocaleLowerCase();

  return {
    cities: [...new Set(cities)],
    countryCode:
      country === 'in' || country === 'india'
        ? 'IN'
        : countries[0] && /^[A-Z]{2}$/i.test(countries[0])
          ? countries[0].toUpperCase()
          : null,
    locationText: locationParts.filter(Boolean).join(' / ') || null,
  };
}

function normalizeStructuredJob({
  value,
  companyName,
  pageUrl,
}: {
  value: Record<string, unknown>;
  companyName: string;
  pageUrl: URL;
}): NormalizedProviderJob | null {
  const title = optionalString(value.title);

  if (!title) return null;

  const location = parseLocation(value.jobLocation);
  const locationText =
    location.locationText ??
    optionalString(value.jobLocationType) ??
    decodeURIComponent(pageUrl.pathname).replaceAll(/[-_/]+/g, ' ');
  const locationNormalized = locationText.toLocaleLowerCase();
  const countryCode =
    location.countryCode ??
    (locationNormalized.includes('india') ||
    INDIA_CITIES.some((city) => locationNormalized.includes(city))
      ? 'IN'
      : null);
  const applicationValue = optionalString(value.url) ?? pageUrl.toString();
  let applicationUrl: URL;

  try {
    applicationUrl = new URL(applicationValue, pageUrl);
  } catch {
    return null;
  }

  if (
    applicationUrl.protocol !== 'https:' ||
    applicationUrl.hostname !== pageUrl.hostname
  ) {
    return null;
  }

  const hiringOrganization = isRecord(value.hiringOrganization)
    ? optionalString(value.hiringOrganization.name)
    : null;

  return {
    sourceJobId:
      getIdentifier(value.identifier) ??
      applicationUrl.toString(),
    title,
    companyName: hiringOrganization ?? companyName,
    department: optionalString(value.occupationalCategory),
    descriptionText: optionalString(value.description)
      ? htmlToPlainText(value.description as string).slice(0, 100_000)
      : null,
    locationText,
    countryCode,
    cities: location.cities,
    workMode: normalizeWorkMode(value.jobLocationType),
    employmentType: normalizeEmploymentType(value.employmentType),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: applicationUrl.toString(),
    publishedAt: parseDate(value.datePosted),
  };
}

function parseHtmlJobs(
  html: string,
  pageUrl: URL,
  companyName: string,
) {
  const root = parse(html);
  const jobs: NormalizedProviderJob[] = [];

  for (const script of root.querySelectorAll(
    'script[type="application/ld+json"]',
  )) {
    try {
      const payload = JSON.parse(script.text) as unknown;

      for (const posting of collectJobPostingObjects(payload)) {
        const job = normalizeStructuredJob({
          value: posting,
          companyName,
          pageUrl,
        });

        if (job) jobs.push(job);
      }
    } catch {
      continue;
    }
  }

  for (const posting of root.querySelectorAll(
    '[itemtype*="schema.org/JobPosting"]',
  )) {
    const title =
      posting.querySelector('[itemprop="title"]')?.getAttribute('content') ??
      posting.querySelector('[itemprop="title"]')?.text.trim();

    if (!title) continue;

    const description =
      posting
        .querySelector('[itemprop="description"]')
        ?.getAttribute('content') ??
      posting.querySelector('[itemprop="description"]')?.innerHTML;
    const datePosted =
      posting
        .querySelector('[itemprop="datePosted"]')
        ?.getAttribute('content') ?? null;
    const employmentType =
      posting
        .querySelector('[itemprop="employmentType"]')
        ?.getAttribute('content') ??
      posting.querySelector('[itemprop="employmentType"]')?.text.trim();
    const addressLocality =
      posting
        .querySelector('[itemprop="addressLocality"]')
        ?.getAttribute('content') ??
      posting.querySelector('[itemprop="addressLocality"]')?.text.trim();
    const addressCountry =
      posting
        .querySelector('[itemprop="addressCountry"]')
        ?.getAttribute('content') ??
      posting.querySelector('[itemprop="addressCountry"]')?.text.trim();
    const postingUrl =
      posting.querySelector('[itemprop="url"]')?.getAttribute('href') ??
      posting.querySelector('[itemprop="url"]')?.getAttribute('content') ??
      pageUrl.toString();
    const job = normalizeStructuredJob({
      value: {
        title,
        description,
        datePosted,
        employmentType,
        jobLocation:
          addressLocality || addressCountry
            ? {
                address: {
                  addressLocality,
                  addressCountry,
                },
              }
            : undefined,
        url: postingUrl,
      },
      companyName,
      pageUrl,
    });

    if (job) jobs.push(job);
  }

  const links = root
    .querySelectorAll('a[href]')
    .map((link) => link.getAttribute('href'))
    .filter((href): href is string => Boolean(href));
  const embeddedUrls = root
    .querySelectorAll('iframe[src], script[src]')
    .map((el) => el.getAttribute('src'))
    .filter((src): src is string => Boolean(src));
  const feeds = root
    .querySelectorAll(
      'link[rel="alternate"][type*="rss"], link[rel="alternate"][type*="atom"]',
    )
    .map((link) => link.getAttribute('href'))
    .filter((href): href is string => Boolean(href));

  if (jobs.length === 0 && isJobLikeUrl(pageUrl)) {
    const h1Text = optionalString(root.querySelector('h1')?.text);
    const titleTagText = optionalString(root.querySelector('title')?.text)
      ?.split(/\s[|\-–—]\s/)[0]
      ?.trim();
    const fallbackTitle = h1Text ?? titleTagText ?? null;

    if (
      fallbackTitle &&
      fallbackTitle.length >= 3 &&
      fallbackTitle.length <= 160 &&
      !/^(?:404|not found|careers|jobs|home|sign in|log in)$/i.test(
        fallbackTitle,
      )
    ) {
      const metaDescription =
        optionalString(
          root.querySelector('meta[name="description"]')?.getAttribute('content'),
        ) ??
        optionalString(
          root
            .querySelector('meta[property="og:description"]')
            ?.getAttribute('content'),
        );
      const pathLower = pageUrl.pathname.toLocaleLowerCase();
      const matchedCity = INDIA_CITIES.find((city) => pathLower.includes(city));
      const isIndia = pathLower.includes('india') || Boolean(matchedCity);

      jobs.push({
        sourceJobId: pageUrl.toString(),
        title: fallbackTitle,
        companyName,
        department: null,
        descriptionText: metaDescription,
        locationText: matchedCity
          ? `${matchedCity.charAt(0).toUpperCase()}${matchedCity.slice(1)}, India`
          : isIndia
            ? 'India'
            : null,
        countryCode: isIndia ? 'IN' : null,
        cities: matchedCity
          ? [`${matchedCity.charAt(0).toUpperCase()}${matchedCity.slice(1)}`]
          : [],
        workMode: pathLower.includes('remote') ? WorkMode.REMOTE : null,
        employmentType: null,
        seniorityLevel: null,
        minExperienceYears: null,
        maxExperienceYears: null,
        skills: [],
        applicationUrl: pageUrl.toString(),
        publishedAt: null,
      });
    }
  }

  return { jobs, links, embeddedUrls, feeds };
}

function extractSitemapSlugJob(
  candidateUrl: string,
  companyName: string,
): NormalizedProviderJob | null {
  let url: URL;

  try {
    url = new URL(candidateUrl);
  } catch {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  const slugSegment = [...segments]
    .reverse()
    .find(
      (segment) =>
        segment.includes('-') &&
        !/^\d+$/.test(segment) &&
        !/^(?:job|jobs|career|careers|apply|search|category|location)$/i.test(
          segment,
        ) &&
        /[a-z]{3,}/i.test(segment),
    );

  if (!slugSegment) {
    return null;
  }

  const words = slugSegment
    .replace(/\.(?:html?|php|aspx?)$/i, '')
    .split(/[-_]+/)
    .filter((word) => word && !/^\d+$/.test(word));

  if (words.length < 2) {
    return null;
  }

  const title = words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 160);
  const pathLower = url.pathname.toLocaleLowerCase();
  const matchedCity = INDIA_CITIES.find((city) => pathLower.includes(city));
  const isIndia = pathLower.includes('india') || Boolean(matchedCity);

  return {
    sourceJobId: url.toString(),
    title,
    companyName,
    department: null,
    descriptionText: null,
    locationText: matchedCity
      ? `${matchedCity.charAt(0).toUpperCase()}${matchedCity.slice(1)}, India`
      : isIndia
        ? 'India'
        : null,
    countryCode: isIndia ? 'IN' : null,
    cities: matchedCity
      ? [`${matchedCity.charAt(0).toUpperCase()}${matchedCity.slice(1)}`]
      : [],
    workMode: pathLower.includes('remote') ? WorkMode.REMOTE : null,
    employmentType: null,
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: url.toString(),
    publishedAt: null,
  };
}

function collectXmlLocations(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(collectXmlLocations);
  }

  if (!isRecord(value)) return [];

  return Object.entries(value).flatMap(([key, child]) =>
    key.toLocaleLowerCase().endsWith('loc')
      ? asArray(child)
          .map(optionalString)
          .filter((entry): entry is string => Boolean(entry))
      : collectXmlLocations(child),
  );
}

function parseFeedJobs(
  xml: string,
  feedUrl: URL,
  companyName: string,
) {
  let payload: unknown;

  try {
    payload = new XMLParser({
      ignoreAttributes: false,
      parseTagValue: false,
      trimValues: true,
    }).parse(xml);
  } catch {
    return [];
  }

  const root = isRecord(payload) ? payload : {};
  const rssChannel =
    isRecord(root.rss) && isRecord(root.rss.channel)
      ? root.rss.channel
      : null;
  const atomFeed = isRecord(root.feed) ? root.feed : null;
  const items = rssChannel
    ? asArray(rssChannel.item)
    : atomFeed
      ? asArray(atomFeed.entry)
      : [];

  return items
    .filter(isRecord)
    .map((item): NormalizedProviderJob | null => {
      const title = optionalString(item.title);
      const linkValue = isRecord(item.link)
        ? optionalString(item.link['@_href'])
        : optionalString(item.link);
      const sourceJobId =
        optionalString(item.guid) ??
        optionalString(item.id) ??
        linkValue;

      if (!title || !linkValue || !sourceJobId) return null;

      let applicationUrl: URL;

      try {
        applicationUrl = new URL(linkValue, feedUrl);
      } catch {
        return null;
      }

      if (
        applicationUrl.protocol !== 'https:' ||
        applicationUrl.hostname !== feedUrl.hostname
      ) {
        return null;
      }

      const description =
        optionalString(item.description) ??
        optionalString(item.summary) ??
        optionalString(item.content);
      const searchableText = `${title} ${description ?? ''} ${
        applicationUrl.pathname
      }`.toLocaleLowerCase();

      return {
        sourceJobId,
        title,
        companyName,
        department: null,
        descriptionText: description
          ? htmlToPlainText(description).slice(0, 100_000)
          : null,
        locationText: null,
        countryCode:
          searchableText.includes('india') ||
          INDIA_CITIES.some((city) => searchableText.includes(city))
            ? 'IN'
            : null,
        cities: [],
        workMode: null,
        employmentType: null,
        seniorityLevel: null,
        minExperienceYears: null,
        maxExperienceYears: null,
        skills: [],
        applicationUrl: applicationUrl.toString(),
        publishedAt:
          parseDate(item.pubDate) ??
          parseDate(item.published) ??
          parseDate(item.updated),
      };
    })
    .filter((job): job is NormalizedProviderJob => job !== null);
}

function isJobLikeUrl(url: URL) {
  return /\/(?:job|jobs|career|careers|position|positions|vacancy|vacancies|opening|openings)(?:\/|[-_])/i.test(
    url.pathname,
  );
}

function parseRobots(robots: string, baseUrl: URL) {
  const disallowed = robots
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^disallow:/i.test(line))
    .map((line) => line.slice(line.indexOf(':') + 1).trim())
    .filter(Boolean);
  const sitemaps = robots
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^sitemap:/i.test(line))
    .map((line) => line.slice(line.indexOf(':') + 1).trim())
    .flatMap((value) => {
      try {
        const url = new URL(value, baseUrl);
        return url.hostname === baseUrl.hostname ? [url.toString()] : [];
      } catch {
        return [];
      }
    });

  return { disallowed, sitemaps };
}

function isRobotsDisallowed(url: URL, disallowedPaths: string[]) {
  return disallowedPaths.some(
    (path) =>
      path === '/' ||
      (path !== '/' && url.pathname.startsWith(path)),
  );
}

async function crawlStructuredJobs({
  careerUrl,
  companyName,
  signal,
  maxJobPages,
}: {
  careerUrl: URL;
  companyName: string;
  signal: AbortSignal;
  maxJobPages: number;
}) {
  const robotsUrl = new URL('/robots.txt', careerUrl);
  let robots = { disallowed: [] as string[], sitemaps: [] as string[] };

  try {
    const robotsResponse = await fetchSafePublicText({
      url: robotsUrl.toString(),
      signal,
      maxBytes: 100_000,
      allowNotFound: true,
    });
    robots = parseRobots(robotsResponse.text, careerUrl);
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
  }

  if (isRobotsDisallowed(careerUrl, robots.disallowed)) {
    throw new ProviderAdapterError({
      code: 'UNSUPPORTED_PROVIDER',
      message: 'This career site does not permit automated access.',
      retryable: false,
    });
  }

  let initialResponse;
  try {
    initialResponse = await fetchSafePublicText({
      url: careerUrl.toString(),
      signal,
      maxBytes: PAGE_MAX_BYTES,
    });
  } catch (error) {
    const firecrawlKey = process.env.FIRECRAWL_API_KEY?.trim().replace(
      /^['"]|['"]$/g,
      '',
    );
    if (
      firecrawlKey &&
      error instanceof ProviderAdapterError &&
      error.status === 403
    ) {
      console.info(
        `Structured crawl hit HTTP 403 for ${careerUrl.toString()}; falling back to Firecrawl.`,
      );
      const firecrawlResponse = await fetch(
        'https://api.firecrawl.dev/v2/scrape',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${firecrawlKey}`,
          },
          body: JSON.stringify({
            url: careerUrl.toString(),
            formats: ['html'],
            waitFor: 2500,
          }),
          signal,
        },
      );

      if (firecrawlResponse.ok) {
        const payload = (await firecrawlResponse.json()) as {
          data?: { html?: string };
        };
        if (typeof payload.data?.html === 'string' && payload.data.html) {
          initialResponse = {
            url: careerUrl.toString(),
            status: 200,
            contentType: 'text/html',
            text: payload.data.html,
          };
        }
      } else {
        const errorText = await firecrawlResponse.text().catch(() => '');
        console.warn(
          `Firecrawl fallback failed (${firecrawlResponse.status}) for ${careerUrl.toString()}: ${errorText.slice(0, 200)}`,
        );
      }
    }

    if (!initialResponse) {
      throw error;
    }
  }
  const initial = parseHtmlJobs(
    initialResponse.text,
    new URL(initialResponse.url),
    companyName,
  );
  const jobs = new Map(
    initial.jobs.map((job) => [job.sourceJobId, job]),
  );

  if (
    /(?:application|text)\/(?:rss|atom|xml)/i.test(
      initialResponse.contentType,
    ) ||
    /^\s*<(?:\?xml[^>]*>\s*)?(?:rss|feed)\b/i.test(
      initialResponse.text,
    )
  ) {
    for (const job of parseFeedJobs(
      initialResponse.text,
      new URL(initialResponse.url),
      companyName,
    )) {
      jobs.set(job.sourceJobId, job);
    }
  }
  const candidateUrls = new Set<string>();

  for (const href of initial.links) {
    try {
      const url = new URL(href, careerUrl);

      if (
        url.hostname === careerUrl.hostname &&
        isJobLikeUrl(url)
      ) {
        url.hash = '';
        candidateUrls.add(url.toString());
      }
    } catch {
      continue;
    }
  }

  for (const href of initial.feeds.slice(0, 2)) {
    try {
      const feedUrl = new URL(href, careerUrl);

      if (
        feedUrl.hostname !== careerUrl.hostname ||
        isRobotsDisallowed(feedUrl, robots.disallowed)
      ) {
        continue;
      }

      const response = await fetchSafePublicText({
        url: feedUrl.toString(),
        signal,
        maxBytes: PAGE_MAX_BYTES,
      });

      for (const job of parseFeedJobs(
        response.text,
        feedUrl,
        companyName,
      )) {
        jobs.set(job.sourceJobId, job);
      }
    } catch {
      continue;
    }
  }

  const sitemapQueue = [
    ...robots.sitemaps,
    new URL('/sitemap.xml', careerUrl).toString(),
  ];
  const fallbackSitemaps = [
    new URL('/sitemap_index.xml', careerUrl).toString(),
    new URL('/sitemap-jobs.xml', careerUrl).toString(),
  ];

  if (maxJobPages > 4 && jobs.size === 0) {
    const detectedCandidates = [...initial.links, ...initial.embeddedUrls];

    for (const rawTarget of detectedCandidates) {
      if (signal.aborted) break;

      try {
        const resolvedTarget = new URL(rawTarget, careerUrl);
        const detected = detectJobProvider(resolvedTarget.toString());

        if (
          detected &&
          detected.provider !== PortalProvider.STRUCTURED_WEB
        ) {
          const { getJobProviderAdapter } = await import('./index');
          const adapter = getJobProviderAdapter(detected.provider);
          const atsResult = await adapter.fetchJobs({
            providerKey: detected.providerKey,
            companyName,
            signal,
          });

          if (atsResult.jobs.length > 0) {
            return atsResult.jobs.slice(0, 500);
          }
        }
      } catch {
        continue;
      }
    }
  }
  let processedSitemaps = 0;

  while (
    sitemapQueue.length > 0 &&
    processedSitemaps < MAX_SITEMAPS &&
    candidateUrls.size < MAX_SITEMAP_URLS
  ) {
    const sitemapUrl = sitemapQueue.shift();
    if (!sitemapUrl) break;

    try {
      const parsedSitemapUrl = new URL(sitemapUrl);

      if (
        parsedSitemapUrl.hostname !== careerUrl.hostname ||
        isRobotsDisallowed(parsedSitemapUrl, robots.disallowed)
      ) {
        continue;
      }

      const response = await fetchSafePublicText({
        url: sitemapUrl,
        signal,
        maxBytes: SITEMAP_MAX_BYTES,
        allowNotFound: true,
      });
      processedSitemaps += 1;

      if (!response.text) {
        if (
          sitemapQueue.length === 0 &&
          candidateUrls.size === 0 &&
          fallbackSitemaps.length > 0
        ) {
          sitemapQueue.push(
            ...fallbackSitemaps.splice(0, fallbackSitemaps.length),
          );
        }
        continue;
      }

      const parsed = new XMLParser({
        ignoreAttributes: false,
        parseTagValue: false,
        trimValues: true,
      }).parse(response.text) as unknown;

      for (const location of collectXmlLocations(parsed)) {
        try {
          const url = new URL(location, careerUrl);

          if (
            url.hostname !== careerUrl.hostname ||
            isRobotsDisallowed(url, robots.disallowed)
          ) {
            continue;
          }

          if (url.pathname.endsWith('.xml')) {
            sitemapQueue.push(url.toString());
          } else if (isJobLikeUrl(url)) {
            url.hash = '';
            candidateUrls.add(url.toString());
          }

          if (candidateUrls.size >= MAX_SITEMAP_URLS) break;
        } catch {
          continue;
        }
      }
    } catch {
      continue;
    }
  }

  const prioritizedCandidates = [...candidateUrls].sort((first, second) => {
    const firstLower = first.toLocaleLowerCase();
    const secondLower = second.toLocaleLowerCase();
    const firstIsIndia =
      firstLower.includes('india') ||
      INDIA_CITIES.some((city) => firstLower.includes(city));
    const secondIsIndia =
      secondLower.includes('india') ||
      INDIA_CITIES.some((city) => secondLower.includes(city));

    if (firstIsIndia === secondIsIndia) {
      return 0;
    }

    return firstIsIndia ? -1 : 1;
  });

  for (const candidate of prioritizedCandidates.slice(0, maxJobPages)) {
    if (signal.aborted) break;

    try {
      const candidateUrl = new URL(candidate);

      if (isRobotsDisallowed(candidateUrl, robots.disallowed)) {
        continue;
      }

      const response = await fetchSafePublicText({
        url: candidate,
        signal,
        maxBytes: PAGE_MAX_BYTES,
      });
      const parsed = parseHtmlJobs(
        response.text,
        new URL(response.url),
        companyName,
      );

      for (const job of parsed.jobs) {
        jobs.set(job.sourceJobId, job);
      }
    } catch {
      continue;
    }

    if (
      sitemapQueue.length === 0 &&
      candidateUrls.size === 0 &&
      fallbackSitemaps.length > 0
    ) {
      sitemapQueue.push(...fallbackSitemaps.splice(0, fallbackSitemaps.length));
    }
  }

  if (jobs.size < 50 && prioritizedCandidates.length > maxJobPages) {
    for (const candidate of prioritizedCandidates.slice(maxJobPages, 200)) {
      const slugJob = extractSitemapSlugJob(candidate, companyName);

      if (slugJob && !jobs.has(slugJob.sourceJobId)) {
        jobs.set(slugJob.sourceJobId, slugJob);
      }
    }
  }

  if (jobs.size === 0 && maxJobPages > 4 && !signal.aborted) {
    const aiJobs = await extractJobsWithAiFallback({
      careerUrl: initialResponse.url,
      companyName,
      initialHtml: initialResponse.text,
      initialLinks: initial.links,
      signal,
    });

    for (const job of aiJobs) {
      jobs.set(job.sourceJobId, job);
    }
  }

  return [...jobs.values()].slice(0, 500);
}

export async function probeStructuredWebPortal({
  careerUrl,
  companyName,
  signal,
}: {
  careerUrl: string;
  companyName: string;
  signal: AbortSignal;
}) {
  const jobs = await crawlStructuredJobs({
    careerUrl: requireCareerUrl(careerUrl),
    companyName,
    signal,
    maxJobPages: 4,
  });

  return jobs.length > 0;
}

export const structuredWebJobProvider: JobProviderAdapter = {
  provider: PortalProvider.STRUCTURED_WEB,
  async fetchJobs({ providerKey, companyName, signal }) {
    const jobs = await crawlStructuredJobs({
      careerUrl: requireCareerUrl(providerKey),
      companyName,
      signal,
      maxJobPages: MAX_JOB_PAGES,
    });

    if (jobs.length === 0) {
      throw new ProviderAdapterError({
        code: 'PROVIDER_NOT_FOUND',
        message:
          'No public structured jobs were found on this career site.',
        retryable: false,
      });
    }

    return {
      jobs,
      snapshotType: 'PARTIAL',
    };
  },
};
