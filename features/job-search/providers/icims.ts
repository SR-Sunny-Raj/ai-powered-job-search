import 'server-only';

import { parse } from 'node-html-parser';
import { inferCountryCode } from '@/features/job-search/providers/provider-normalize';
import { fetchSafePublicText } from '@/features/job-search/providers/safe-public-web';
import { structuredWebJobProvider } from '@/features/job-search/providers/structured-web';
import type {
  NormalizedProviderJob,
  ProviderFetchResult,
} from '@/features/job-search/providers/types';

function parseIcimsHtml(
  html: string,
  baseUrl: URL,
  companyName: string,
): NormalizedProviderJob[] {
  const root = parse(html);
  const jobs: NormalizedProviderJob[] = [];
  const seen = new Set<string>();

  for (const anchor of root.querySelectorAll('a[href*="/jobs/"]')) {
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

    const jobMatch = resolved.pathname.match(/\/jobs\/(\d+)\/[^/]+\/job/i);
    if (!jobMatch) {
      continue;
    }

    const jobId = jobMatch[1];
    const title = anchor.textContent.replace(/\s+/g, ' ').trim();
    if (!title || title.length < 3 || seen.has(jobId)) {
      continue;
    }
    seen.add(jobId);

    const containerText =
      anchor.closest('div.row, tr, li, article')?.textContent.replace(/\s+/g, ' ').trim() ??
      '';
    const locationMatch = containerText.match(
      /(?:Job Locations|Location)\s*:?\s*([^|•\n]{2,60})/i,
    );
    const locationText = locationMatch?.[1]?.trim() || null;

    jobs.push({
      sourceJobId: `icims:${jobId}`,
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

export async function fetchIcimsJobs({
  targetUrl,
  companyName,
  signal,
}: {
  targetUrl: string;
  companyName: string;
  signal: AbortSignal;
}): Promise<ProviderFetchResult> {
  const origin = new URL(targetUrl).origin;
  const searchUrl = `${origin}/jobs/search?ss=1&in_iframe=1`;

  try {
    const htmlResponse = await fetchSafePublicText({
      url: searchUrl,
      signal,
      maxBytes: 2 * 1024 * 1024,
    });
    const parsedJobs = parseIcimsHtml(
      htmlResponse.text,
      new URL(htmlResponse.url),
      companyName,
    );
    if (parsedJobs.length > 0) {
      return {
        jobs: parsedJobs,
        snapshotType: 'PARTIAL',
      };
    }
  } catch {
    // Fall through to structuredWebJobProvider (which includes Firecrawl + AI fallback)
  }

  return structuredWebJobProvider.fetchJobs({
    providerKey: searchUrl,
    companyName,
    signal,
  });
}
