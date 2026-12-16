import 'server-only';

import { XMLParser } from 'fast-xml-parser';
import { parse } from 'node-html-parser';
import { htmlToPlainText } from '@/features/job-search/providers/html-to-plain-text';
import { inferCountryCode } from '@/features/job-search/providers/provider-normalize';
import { fetchSafePublicText } from '@/features/job-search/providers/safe-public-web';
import { structuredWebJobProvider } from '@/features/job-search/providers/structured-web';
import type {
  NormalizedProviderJob,
  ProviderFetchResult,
} from '@/features/job-search/providers/types';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function parseOptionalDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseRssJobs(
  xmlText: string,
  baseUrl: URL,
  companyName: string,
): NormalizedProviderJob[] {
  if (!/<(?:rss|feed)\b/i.test(xmlText)) {
    return [];
  }

  try {
    const parsed = xmlParser.parse(xmlText) as unknown;
    if (!isRecord(parsed)) {
      return [];
    }

    const rss = isRecord(parsed.rss) ? parsed.rss : null;
    const channel = rss && isRecord(rss.channel) ? rss.channel : null;
    const rawItems = channel
      ? asArray(channel.item)
      : isRecord(parsed.feed)
        ? asArray(parsed.feed.entry)
        : [];

    const jobs: NormalizedProviderJob[] = [];
    const seen = new Set<string>();

    for (const item of rawItems) {
      if (!isRecord(item)) {
        continue;
      }

      const title = optionalString(item.title);
      const rawLink =
        optionalString(item.link) ??
        (isRecord(item.link) ? optionalString(item.link['@_href']) : null);

      if (!title || !rawLink) {
        continue;
      }

      let applicationUrl: string;
      try {
        const resolved = new URL(rawLink, baseUrl);
        if (resolved.protocol !== 'https:') {
          continue;
        }
        applicationUrl = resolved.toString();
      } catch {
        continue;
      }

      const jobId =
        optionalString(item.guid) ??
        new URL(applicationUrl).searchParams.get('jobId') ??
        applicationUrl;

      if (seen.has(jobId)) {
        continue;
      }
      seen.add(jobId);

      const rawDesc =
        optionalString(item.description) ?? optionalString(item.summary);
      const descriptionText = rawDesc ? htmlToPlainText(rawDesc) : null;
      const locationText =
        optionalString(item.location) ??
        optionalString(item['job:location']) ??
        null;

      jobs.push({
        sourceJobId: `sf:${jobId}`,
        title,
        companyName,
        department: optionalString(item.category),
        descriptionText,
        locationText,
        countryCode: inferCountryCode(null, locationText),
        cities: [],
        workMode: null,
        employmentType: null,
        seniorityLevel: null,
        minExperienceYears: null,
        maxExperienceYears: null,
        skills: [],
        applicationUrl,
        publishedAt: parseOptionalDate(
          optionalString(item.pubDate) ?? optionalString(item.updated),
        ),
      });
    }

    return jobs;
  } catch {
    return [];
  }
}

function parseSuccessFactorsHtml(
  html: string,
  baseUrl: URL,
  companyName: string,
): NormalizedProviderJob[] {
  const root = parse(html);
  const jobs: NormalizedProviderJob[] = [];
  const seen = new Set<string>();

  for (const anchor of root.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href')?.trim();
    if (!href) {
      continue;
    }

    let resolved: URL;
    try {
      resolved = new URL(href, baseUrl);
    } catch {
      continue;
    }

    if (resolved.protocol !== 'https:') {
      continue;
    }

    const isJobListingLink =
      resolved.searchParams.get('career_ns') === 'job_listing' ||
      resolved.searchParams.has('jobId') ||
      resolved.searchParams.has('career_job_req_id') ||
      /\/job\//i.test(resolved.pathname);

    if (!isJobListingLink) {
      continue;
    }

    const title = anchor.textContent.replace(/\s+/g, ' ').trim();
    if (!title || title.length < 3 || /^(apply|view|details)$/i.test(title)) {
      continue;
    }

    const sourceId =
      resolved.searchParams.get('jobId') ??
      resolved.searchParams.get('career_job_req_id') ??
      resolved.toString();

    if (seen.has(sourceId)) {
      continue;
    }
    seen.add(sourceId);

    const rowText =
      anchor.closest('tr, li, article, div')?.textContent.replace(/\s+/g, ' ').trim() ??
      '';
    const locationMatch = rowText.match(
      /\b(?:India|Bengaluru|Bangalore|Hyderabad|Pune|Chennai|Mumbai|Delhi|Noida|Gurugram|Gurgaon|Remote|United States|USA|UK|London|Singapore)\b[^|•\n]{0,40}/i,
    );
    const locationText = locationMatch ? locationMatch[0].trim() : null;

    jobs.push({
      sourceJobId: `sf:${sourceId}`,
      title,
      companyName,
      department: null,
      descriptionText: null,
      locationText,
      countryCode: inferCountryCode(null, locationText),
      cities: [],
      workMode: null,
      employmentType: null,
      seniorityLevel: null,
      minExperienceYears: null,
      maxExperienceYears: null,
      skills: [],
      applicationUrl: resolved.toString(),
      publishedAt: null,
    });
  }

  return jobs.slice(0, 200);
}

export async function fetchSuccessFactorsJobs({
  targetUrl,
  companyName,
  signal,
}: {
  targetUrl: string;
  companyName: string;
  signal: AbortSignal;
}): Promise<ProviderFetchResult> {
  const parsedUrl = new URL(targetUrl);
  const companyParam = parsedUrl.searchParams.get('company')?.trim();

  if (companyParam) {
    const rssUrl = new URL('/career', parsedUrl.origin);
    rssUrl.searchParams.set('company', companyParam);
    rssUrl.searchParams.set('career_ns', 'job_listing_summary');
    rssUrl.searchParams.set('navBarLevel', 'JOB_SEARCH');
    rssUrl.searchParams.set('resultType', 'RSS');

    try {
      const rssResponse = await fetchSafePublicText({
        url: rssUrl.toString(),
        signal,
        maxBytes: 2 * 1024 * 1024,
      });
      const rssJobs = parseRssJobs(rssResponse.text, parsedUrl, companyName);
      if (rssJobs.length > 0) {
        return {
          jobs: rssJobs,
          snapshotType: 'FULL',
        };
      }
    } catch {
      // Fall through to HTML/structured crawl
    }
  }

  try {
    const htmlResponse = await fetchSafePublicText({
      url: parsedUrl.toString(),
      signal,
      maxBytes: 2 * 1024 * 1024,
    });
    const htmlJobs = parseSuccessFactorsHtml(
      htmlResponse.text,
      new URL(htmlResponse.url),
      companyName,
    );
    if (htmlJobs.length > 0) {
      return {
        jobs: htmlJobs,
        snapshotType: 'PARTIAL',
      };
    }
  } catch {
    // Fall through to structuredWebJobProvider (which includes Firecrawl + AI fallback)
  }

  return structuredWebJobProvider.fetchJobs({
    providerKey: targetUrl,
    companyName,
    signal,
  });
}
