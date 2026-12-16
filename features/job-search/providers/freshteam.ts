import 'server-only';

import { parse } from 'node-html-parser';
import {
  inferCountryCode,
  normalizeWorkMode,
} from '@/features/job-search/providers/provider-normalize';
import { fetchSafePublicText } from '@/features/job-search/providers/safe-public-web';
import { structuredWebJobProvider } from '@/features/job-search/providers/structured-web';
import type {
  NormalizedProviderJob,
  ProviderFetchResult,
} from '@/features/job-search/providers/types';

function parseFreshteamHtml(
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

    if (
      resolved.protocol !== 'https:' ||
      !/\/jobs\/\d+/i.test(resolved.pathname)
    ) {
      continue;
    }

    const jobUrl = resolved.toString();
    if (seen.has(jobUrl)) {
      continue;
    }

    const title =
      anchor.querySelector('.job-title')?.textContent.trim() ||
      anchor.textContent.replace(/\s+/g, ' ').trim();
    if (!title || title.length < 3) {
      continue;
    }

    seen.add(jobUrl);

    const card = anchor.closest('li, div.job-list, article, tr');
    const locationText =
      card?.querySelector('.job-location, .location')?.textContent
        .replace(/\s+/g, ' ')
        .trim() || null;

    jobs.push({
      sourceJobId: `freshteam:${resolved.pathname}`,
      title,
      companyName,
      department:
        card?.querySelector('.job-department, .department')?.textContent
          .replace(/\s+/g, ' ')
          .trim() || null,
      descriptionText: null,
      locationText,
      countryCode: inferCountryCode(null, locationText),
      cities: [],
      workMode: normalizeWorkMode(locationText),
      employmentType: null,
      seniorityLevel: null,
      minExperienceYears: null,
      maxExperienceYears: null,
      skills: [],
      applicationUrl: jobUrl,
      publishedAt: null,
    });
  }

  return jobs.slice(0, 200);
}

export async function fetchFreshteamJobs({
  targetUrl,
  companyName,
  signal,
}: {
  targetUrl: string;
  companyName: string;
  signal: AbortSignal;
}): Promise<ProviderFetchResult> {
  const origin = new URL(targetUrl).origin;
  const jobsUrl = `${origin}/jobs`;

  try {
    const response = await fetchSafePublicText({
      url: jobsUrl,
      signal,
      maxBytes: 2 * 1024 * 1024,
    });
    const parsedJobs = parseFreshteamHtml(
      response.text,
      new URL(response.url),
      companyName,
    );
    if (parsedJobs.length > 0) {
      return {
        jobs: parsedJobs,
        snapshotType: 'FULL',
      };
    }
  } catch {
    // Fall through to structuredWebJobProvider
  }

  return structuredWebJobProvider.fetchJobs({
    providerKey: jobsUrl,
    companyName,
    signal,
  });
}
