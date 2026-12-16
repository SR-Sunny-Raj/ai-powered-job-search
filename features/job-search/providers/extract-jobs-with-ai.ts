import 'server-only';

import { createHash } from 'node:crypto';
import {
  EmploymentType,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { htmlToPlainText } from '@/features/job-search/providers/html-to-plain-text';
import { inferCountryCode } from '@/features/job-search/providers/provider-normalize';
import { fetchSafePublicText } from '@/features/job-search/providers/safe-public-web';
import type { NormalizedProviderJob } from '@/features/job-search/providers/types';
import { generateAiJson } from '@/lib/ai/client';

type AiExtractedJobItem = {
  title?: unknown;
  department?: unknown;
  locationText?: unknown;
  countryCode?: unknown;
  city?: unknown;
  workMode?: unknown;
  employmentType?: unknown;
  applicationUrl?: unknown;
  descriptionText?: unknown;
};

type AiExtractedJobsResponse = {
  jobs?: AiExtractedJobItem[];
};

const PORTAL_AI_MODELS = [
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
];

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function normalizeWorkMode(value: unknown): WorkMode | null {
  const normalized = optionalString(value)?.toUpperCase() ?? '';
  if (normalized === WorkMode.REMOTE || normalized.includes('REMOTE')) {
    return WorkMode.REMOTE;
  }
  if (normalized === WorkMode.HYBRID || normalized.includes('HYBRID')) {
    return WorkMode.HYBRID;
  }
  if (
    normalized === WorkMode.ONSITE ||
    normalized.includes('ONSITE') ||
    normalized.includes('ON-SITE') ||
    normalized.includes('OFFICE')
  ) {
    return WorkMode.ONSITE;
  }
  return null;
}

function normalizeEmploymentType(value: unknown): EmploymentType | null {
  const normalized = optionalString(value)?.toUpperCase() ?? '';
  if (normalized.includes('PART')) return EmploymentType.PART_TIME;
  if (normalized.includes('CONTRACT')) return EmploymentType.CONTRACT;
  if (normalized.includes('INTERN')) return EmploymentType.INTERNSHIP;
  if (normalized.includes('TEMP')) return EmploymentType.TEMPORARY;
  if (normalized.includes('FREELANCE')) return EmploymentType.FREELANCE;
  if (normalized.includes('FULL')) return EmploymentType.FULL_TIME;
  return null;
}

function resolveHttpsUrl(rawUrl: string | null, fallbackUrl: string): string {
  if (!rawUrl) {
    return fallbackUrl;
  }

  try {
    const resolved = new URL(rawUrl, fallbackUrl);
    return resolved.protocol === 'https:' ? resolved.toString() : fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}

async function fetchFirecrawlMarkdownAndLinks(
  url: string,
  signal: AbortSignal,
): Promise<{ markdown: string | null; links: string[] }> {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY?.trim().replace(
    /^['"]|['"]$/g,
    '',
  );

  if (!firecrawlKey || signal.aborted) {
    return { markdown: null, links: [] };
  }

  try {
    const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${firecrawlKey}`,
      },
      body: JSON.stringify({
        url,
        formats: ['markdown', 'links'],
        waitFor: 2500,
      }),
      signal,
    });

    if (!response.ok) {
      return { markdown: null, links: [] };
    }

    const payload = (await response.json()) as {
      data?: { markdown?: string; links?: unknown };
    };

    return {
      markdown:
        typeof payload.data?.markdown === 'string'
          ? payload.data.markdown
          : null,
      links: Array.isArray(payload.data?.links)
        ? payload.data.links.filter(
            (entry): entry is string => typeof entry === 'string',
          )
        : [],
    };
  } catch {
    return { markdown: null, links: [] };
  }
}

const JOB_LISTING_LINK_PATTERNS = [
  /\/(search-results|search-jobs|job-search|open-positions|openings|vacancies)\b/i,
  /\/(jobs|careers\/jobs|careers\/search|positions|roles)\b/i,
];

function pickBestJobsListingUrls(links: string[], currentUrl: string): string[] {
  let currentOrigin: string;
  let normalizedCurrent: string;

  try {
    const parsed = new URL(currentUrl);
    currentOrigin = parsed.origin;
    parsed.hash = '';
    normalizedCurrent = parsed.toString();
  } catch {
    return [];
  }

  const scored: Array<{ url: string; score: number }> = [];
  const seen = new Set<string>([normalizedCurrent]);

  for (const rawLink of links) {
    try {
      const parsed = new URL(rawLink, currentUrl);
      if (parsed.protocol !== 'https:') {
        continue;
      }
      parsed.hash = '';
      const candidate = parsed.toString();
      if (
        seen.has(candidate) ||
        /\.(pdf|png|jpe?g|svg|webp|css|js|xml|json)$/i.test(parsed.pathname)
      ) {
        continue;
      }
      seen.add(candidate);

      let score = 0;
      if (parsed.origin === currentOrigin) score += 2;
      if (JOB_LISTING_LINK_PATTERNS[0].test(parsed.pathname)) score += 6;
      if (JOB_LISTING_LINK_PATTERNS[1].test(parsed.pathname)) score += 4;
      if (score >= 4) {
        scored.push({ url: candidate, score });
      }
    } catch {
      continue;
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((entry) => entry.url);
}

async function runAiExtractionOnPage({
  pageUrl,
  companyName,
  pageText,
  links,
}: {
  pageUrl: string;
  companyName: string;
  pageText: string;
  links: string[];
}): Promise<NormalizedProviderJob[]> {
  if (!pageText || pageText.length < 80) {
    return [];
  }

  const aiResponse = await generateAiJson<AiExtractedJobsResponse>({
    models: PORTAL_AI_MODELS,
    systemPrompt: [
      'Extract real, currently listed job openings from the provided career page content and links.',
      'Return JSON in this exact shape:',
      '{',
      '  "jobs": [',
      '    {',
      '      "title": "Exact job title",',
      '      "department": "Department or null",',
      '      "locationText": "Location string or null",',
      '      "countryCode": "Two-letter ISO country code if clear (e.g. IN, US, GB), or null",',
      '      "city": "Primary city name if clear, or null",',
      '      "workMode": "REMOTE" | "HYBRID" | "ONSITE" | null,',
      '      "employmentType": "FULL_TIME" | "PART_TIME" | "CONTRACT" | "TEMPORARY" | "INTERNSHIP" | "FREELANCE" | null,',
      '      "applicationUrl": "Direct https URL for the role if present in the links/content, or null",',
      '      "descriptionText": "Short summary of the role if visible, or null"',
      '    }',
      '  ]',
      '}',
      'Rules:',
      '- Only extract actual job openings (never navigation links, categories, testimonials, or blog posts).',
      '- If no concrete job openings are listed on the page, return {"jobs":[]}.',
      '- Return at most 50 jobs.',
    ].join('\n'),
    userPrompt: JSON.stringify({
      companyName,
      careerUrl: pageUrl,
      links: links.slice(0, 80),
      pageContent: pageText.slice(0, 14_000),
    }),
  });

  const rawJobs = aiResponse?.data?.jobs;
  if (!Array.isArray(rawJobs) || rawJobs.length === 0) {
    return [];
  }

  const normalized: NormalizedProviderJob[] = [];
  const seenIds = new Set<string>();

  for (const item of rawJobs.slice(0, 50)) {
    const title = optionalString(item?.title);
    if (!title) {
      continue;
    }

    const applicationUrl = resolveHttpsUrl(
      optionalString(item?.applicationUrl),
      pageUrl,
    );
    const sourceJobId = `ai:${createHash('sha256')
      .update(`${applicationUrl}|${title.toLocaleLowerCase()}`)
      .digest('hex')
      .slice(0, 16)}`;

    if (seenIds.has(sourceJobId)) {
      continue;
    }
    seenIds.add(sourceJobId);

    const locationText = optionalString(item?.locationText);
    const countryCode = inferCountryCode(
      optionalString(item?.countryCode),
      locationText,
    );
    const rawCity =
      optionalString(item?.city) ??
      (locationText ? locationText.split(',')[0]?.trim() || null : null);
    const normalizedCity =
      rawCity &&
      !/^(india|remote|anywhere|global|multiple locations)$/i.test(rawCity)
        ? rawCity
        : null;

    normalized.push({
      sourceJobId,
      title,
      companyName,
      department: optionalString(item?.department),
      descriptionText: optionalString(item?.descriptionText),
      locationText,
      countryCode,
      cities: normalizedCity ? [normalizedCity] : [],
      workMode: normalizeWorkMode(item?.workMode),
      employmentType: normalizeEmploymentType(item?.employmentType),
      seniorityLevel: null,
      minExperienceYears: null,
      maxExperienceYears: null,
      skills: [],
      applicationUrl,
      publishedAt: null,
    });
  }

  return normalized;
}

export async function extractJobsWithAiFallback({
  careerUrl,
  companyName,
  initialHtml,
  initialLinks,
  signal,
}: {
  careerUrl: string;
  companyName: string;
  initialHtml: string;
  initialLinks: string[];
  signal: AbortSignal;
}): Promise<NormalizedProviderJob[]> {
  if (signal.aborted) {
    return [];
  }

  let pageText = htmlToPlainText(initialHtml);
  let links = initialLinks;

  if (pageText.length < 400) {
    const firecrawlResult = await fetchFirecrawlMarkdownAndLinks(
      careerUrl,
      signal,
    );
    if (firecrawlResult.markdown) {
      pageText = firecrawlResult.markdown;
    }
    if (firecrawlResult.links.length > 0) {
      links = Array.from(new Set([...links, ...firecrawlResult.links]));
    }
  }

  if (signal.aborted) {
    return [];
  }

  const initialJobs = await runAiExtractionOnPage({
    pageUrl: careerUrl,
    companyName,
    pageText,
    links,
  });

  if (initialJobs.length > 0) {
    return initialJobs;
  }

  for (const listingUrl of pickBestJobsListingUrls(links, careerUrl)) {
    if (signal.aborted) {
      break;
    }

    let listingText = '';
    let listingLinks: string[] = [];

    try {
      const response = await fetchSafePublicText({
        url: listingUrl,
        signal,
        maxBytes: 1_500_000,
      });
      listingText = htmlToPlainText(response.text);
    } catch {
      listingText = '';
    }

    if (listingText.length < 400 && !signal.aborted) {
      const firecrawlResult = await fetchFirecrawlMarkdownAndLinks(
        listingUrl,
        signal,
      );
      if (firecrawlResult.markdown) {
        listingText = firecrawlResult.markdown;
      }
      listingLinks = firecrawlResult.links;
    }

    if (signal.aborted) {
      break;
    }

    const followedJobs = await runAiExtractionOnPage({
      pageUrl: listingUrl,
      companyName,
      pageText: listingText,
      links: listingLinks,
    });

    if (followedJobs.length > 0) {
      return followedJobs;
    }
  }

  return [];
}
