import 'server-only';

import { parse } from 'node-html-parser';
import { PortalProvider, PortalStatus } from '@/app/generated/prisma/enums';
import { getJobProviderAdapter } from '@/features/job-search/providers';
import { fetchSafePublicText } from '@/features/job-search/providers/safe-public-web';
import { probeStructuredWebPortal } from '@/features/job-search/providers/structured-web';
import { generateAiJson } from '@/lib/ai/client';
import { detectJobProvider } from '@/lib/portals/detect-job-provider';

export type DiscoveredPortalConfiguration = {
  canonicalUrl: string;
  provider: PortalProvider;
  providerKey: string;
  status: PortalStatus;
};

type AiPortalDiscoveryResponse = {
  matchType?: 'ats_adapter' | 'structured_web_url' | 'unsupported';
  provider?: string;
  providerKey?: string;
  boardUrl?: string;
  jobsUrl?: string;
  alternateUrls?: string[];
};

const ATS_HINT_PATTERN =
  /greenhouse|lever|ashby|workday|myworkdayjobs|smartrecruiters|breezy|workable|recruitee|teamtailor|pinpoint|rippling|personio|bamboohr|dover|jazzhr|jobvite|manatal|comeet|eightfold|oraclecloud|careers|jobs|jobposting/i;

const EMBEDDED_ATS_URL_PATTERN =
  /https:\/\/(?:boards(?:-api)?\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|apply\.workable\.com|jobs\.smartrecruiters\.com|jobs\.teamtailor\.com|[\w.-]+\.myworkdayjobs\.com|[\w.-]+\.breezy\.hr|[\w.-]+\.recruitee\.com|[\w.-]+\.pinpointhq\.com|ats\.rippling\.com|[\w.-]+\.bamboohr\.com|app\.dover\.com|[\w.-]+\.applytojob\.com|jobs\.jobvite\.com|[\w.-]+\.manatal\.com|www\.comeet\.com|[\w.-]+\.icims\.com|[\w.-]+\.successfactors\.(?:com|eu)|[\w.-]+\.taleo\.net|[\w.-]+\.zohorecruit\.(?:com|in|eu)|[\w.-]+\.freshteam\.com|[\w.-]+\.darwinbox\.(?:in|com)|[\w.-]+\.keka\.com|jobs\.gem\.com|join\.com|[\w.-]+\.homerun\.co|[\w.-]+\.hire\.trakstar\.com|[\w.-]+\.brassring\.com|[\w.-]+\.jobadder\.com)\/[^\s"'`<>)]+/gi;

const JOB_PATH_HINT_PATTERN = /\/(jobs?|careers?|openings?|positions?|roles?)\b/i;

const SUPPORTED_ATS_PROVIDERS = new Set<PortalProvider>([
  PortalProvider.GREENHOUSE,
  PortalProvider.LEVER,
  PortalProvider.SMARTRECRUITERS,
  PortalProvider.WORKDAY,
  PortalProvider.ORACLE,
  PortalProvider.EIGHTFOLD,
  PortalProvider.ASHBY,
  PortalProvider.RECRUITEE,
  PortalProvider.WORKABLE,
  PortalProvider.TEAMTAILOR,
  PortalProvider.BREEZY,
  PortalProvider.PINPOINT,
  PortalProvider.RIPPLING,
  PortalProvider.PERSONIO,
  PortalProvider.BAMBOOHR,
  PortalProvider.DOVER,
  PortalProvider.JAZZHR,
  PortalProvider.JOBVITE,
  PortalProvider.MANATAL,
  PortalProvider.COMEET,
]);

function resolveHttpUrl(rawUrl: string | undefined, baseUrl: string) {
  if (!rawUrl) {
    return null;
  }

  try {
    const resolved = new URL(rawUrl.trim(), baseUrl);
    return resolved.protocol === 'https:' ? resolved.toString() : null;
  } catch {
    return null;
  }
}

function collectEmbeddedAtsUrls(text: string) {
  const matches = text.match(EMBEDDED_ATS_URL_PATTERN) ?? [];
  return Array.from(new Set(matches)).slice(0, 15);
}

async function fetchRenderedWithFirecrawl(url: string): Promise<{
  html: string | null;
  links: string[];
}> {
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim().replace(
    /^['"]|['"]$/g,
    '',
  );
  if (!apiKey) {
    console.info('Firecrawl skipped: FIRECRAWL_API_KEY is not set in process.env.');
    return { html: null, links: [] };
  }

  try {
    console.info(`Attempting Firecrawl scrape for custom portal: ${url}`);
    const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        url,
        formats: ['html', 'links'],
        waitFor: 2500,
      }),
      signal: AbortSignal.timeout(25_000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(
        `Firecrawl scrape failed (${response.status}) for ${url}: ${errorText.slice(0, 200)}`,
      );
      return { html: null, links: [] };
    }

    const payload = (await response.json()) as {
      data?: { html?: string; links?: unknown };
    };
    const html =
      typeof payload.data?.html === 'string' ? payload.data.html : null;
    const links = Array.isArray(payload.data?.links)
      ? payload.data.links.filter(
          (entry): entry is string => typeof entry === 'string',
        )
      : [];

    return { html, links };
  } catch (error) {
    console.warn(`Firecrawl scrape error for ${url}:`, error);
    return { html: null, links: [] };
  }
}

async function fetchSpaBundleAtsHints(
  scriptUrls: string[],
  baseUrl: string,
): Promise<string[]> {
  const baseOrigin = new URL(baseUrl).origin;
  const sameOriginScripts = scriptUrls
    .filter((url) => {
      try {
        return new URL(url).origin === baseOrigin && url.endsWith('.js');
      } catch {
        return false;
      }
    })
    .slice(0, 3);

  if (sameOriginScripts.length === 0) {
    return [];
  }

  const found = new Set<string>();
  await Promise.allSettled(
    sameOriginScripts.map(async (scriptUrl) => {
      const response = await fetchSafePublicText({
        url: scriptUrl,
        maxBytes: 1_000_000,
        signal: AbortSignal.timeout(6_000),
      });

      for (const match of collectEmbeddedAtsUrls(response.text)) {
        found.add(match);
      }
    }),
  );

  return Array.from(found);
}

async function fetchRobotsAndSitemapHints(baseUrl: string) {
  const origin = new URL(baseUrl).origin;
  const sitemapUrls = new Set<string>();
  const jobUrls = new Set<string>();

  try {
    const robots = await fetchSafePublicText({
      url: `${origin}/robots.txt`,
      maxBytes: 250_000,
      signal: AbortSignal.timeout(5_000),
    });

    for (const line of robots.text.split(/\r?\n/)) {
      const match = /^sitemap:\s*(https:\/\/\S+)/i.exec(line.trim());
      if (match?.[1]) {
        sitemapUrls.add(match[1]);
      }
    }
  } catch {
    // Ignore missing robots.txt
  }

  if (sitemapUrls.size === 0) {
    sitemapUrls.add(`${origin}/sitemap.xml`);
  }

  for (const sitemapUrl of Array.from(sitemapUrls).slice(0, 2)) {
    try {
      const sitemap = await fetchSafePublicText({
        url: sitemapUrl,
        maxBytes: 1_500_000,
        signal: AbortSignal.timeout(6_000),
      });
      const locMatches = sitemap.text.match(/<loc>\s*(https:\/\/[^<\s]+)\s*<\/loc>/gi) ?? [];

      for (const rawLoc of locMatches) {
        const cleanUrl = rawLoc.replace(/<\/?loc>/gi, '').trim();
        if (JOB_PATH_HINT_PATTERN.test(cleanUrl)) {
          jobUrls.add(cleanUrl);
        }
        if (jobUrls.size >= 25) {
          break;
        }
      }
    } catch {
      // Ignore missing or unreadable sitemaps
    }
  }

  return Array.from(jobUrls);
}

function extractPageSignals(html: string, baseUrl: string) {
  const root = parse(html);
  const title = root.querySelector('title')?.textContent?.trim() ?? '';

  const urls = new Set<string>();
  const scriptSrcUrls: string[] = [];
  const urlSelectors: Array<[string, string]> = [
    ['a[href]', 'href'],
    ['iframe[src]', 'src'],
    ['script[src]', 'src'],
    ['link[rel="canonical"][href]', 'href'],
  ];

  for (const [selector, attribute] of urlSelectors) {
    for (const element of root.querySelectorAll(selector)) {
      const resolved = resolveHttpUrl(
        element.getAttribute(attribute),
        baseUrl,
      );
      if (resolved) {
        urls.add(resolved);
        if (selector === 'script[src]') {
          scriptSrcUrls.push(resolved);
        }
      }
      if (urls.size >= 80) {
        break;
      }
    }
    if (urls.size >= 80) {
      break;
    }
  }

  const scriptSnippets: string[] = [];
  const embeddedAtsUrls = new Set<string>(collectEmbeddedAtsUrls(html));

  for (const extractedUrl of urls) {
    if (detectJobProvider(extractedUrl)) {
      embeddedAtsUrls.add(extractedUrl);
    }
  }

  for (const script of root.querySelectorAll('script')) {
    const content = script.textContent?.trim() ?? '';
    if (!content || !ATS_HINT_PATTERN.test(content)) {
      continue;
    }
    for (const match of collectEmbeddedAtsUrls(content)) {
      embeddedAtsUrls.add(match);
    }
    scriptSnippets.push(content.slice(0, 600));
    if (scriptSnippets.length >= 12) {
      break;
    }
  }

  const visibleText = root.textContent
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3500);

  return {
    title,
    urls: Array.from(urls),
    scriptSrcUrls,
    embeddedAtsUrls: Array.from(embeddedAtsUrls),
    scriptSnippets,
    visibleText,
    looksLikeSpaShell: visibleText.length < 250 && scriptSrcUrls.length > 0,
  };
}

async function verifyAtsAdapter({
  canonicalUrl,
  provider,
  providerKey,
  companyName,
}: {
  canonicalUrl: string;
  provider: PortalProvider;
  providerKey: string;
  companyName: string;
}): Promise<DiscoveredPortalConfiguration | null> {
  const trimmedKey = providerKey.trim();
  if (!trimmedKey || !SUPPORTED_ATS_PROVIDERS.has(provider)) {
    return null;
  }

  try {
    const adapter = getJobProviderAdapter(provider);
    await adapter.fetchJobs({
      providerKey: trimmedKey,
      companyName,
      signal: AbortSignal.timeout(12_000),
    });

    return {
      canonicalUrl,
      provider,
      providerKey: trimmedKey,
      status: PortalStatus.SUPPORTED,
    };
  } catch {
    return null;
  }
}

async function verifyCandidateUrl({
  canonicalUrl,
  candidateUrl,
  companyName,
}: {
  canonicalUrl: string;
  candidateUrl: string;
  companyName: string;
}): Promise<DiscoveredPortalConfiguration | null> {
  const detected = detectJobProvider(candidateUrl);

  if (detected) {
    return verifyAtsAdapter({
      canonicalUrl,
      provider: detected.provider,
      providerKey: detected.providerKey,
      companyName,
    });
  }

  try {
    await probeStructuredWebPortal({
      careerUrl: candidateUrl,
      companyName,
      signal: AbortSignal.timeout(12_000),
    });

    return {
      canonicalUrl,
      provider: PortalProvider.STRUCTURED_WEB,
      providerKey: candidateUrl,
      status: PortalStatus.PARTIAL,
    };
  } catch {
    return null;
  }
}

export async function discoverPortalAdapterWithAi({
  canonicalUrl,
  companyName,
}: {
  canonicalUrl: string;
  companyName: string;
}): Promise<DiscoveredPortalConfiguration | null> {
  let pageSignals: ReturnType<typeof extractPageSignals> | null = null;
  let spaBundleAtsUrls: string[] = [];
  let firecrawlAttempted = false;
  let firecrawlLinks: string[] = [];

  try {
    const response = await fetchSafePublicText({
      url: canonicalUrl,
      maxBytes: 1_500_000,
      signal: AbortSignal.timeout(10_000),
    });
    pageSignals = extractPageSignals(response.text, response.url);

    if (pageSignals.looksLikeSpaShell) {
      firecrawlAttempted = true;
      const rendered = await fetchRenderedWithFirecrawl(response.url);
      firecrawlLinks = rendered.links;
      if (rendered.html) {
        pageSignals = extractPageSignals(rendered.html, response.url);
      } else {
        spaBundleAtsUrls = await fetchSpaBundleAtsHints(
          pageSignals.scriptSrcUrls,
          response.url,
        );
      }
    }
  } catch {
    firecrawlAttempted = true;
    const rendered = await fetchRenderedWithFirecrawl(canonicalUrl);
    firecrawlLinks = rendered.links;
    pageSignals = rendered.html
      ? extractPageSignals(rendered.html, canonicalUrl)
      : null;
  }

  const directAtsCandidates = Array.from(
    new Set([
      ...(pageSignals?.embeddedAtsUrls ?? []),
      ...spaBundleAtsUrls,
      ...firecrawlLinks.filter((link) => Boolean(detectJobProvider(link))),
    ]),
  );

  for (const atsUrl of directAtsCandidates.slice(0, 6)) {
    const verified = await verifyCandidateUrl({
      canonicalUrl,
      candidateUrl: atsUrl,
      companyName,
    });
    if (verified) {
      return verified;
    }
  }

  if (!firecrawlAttempted && process.env.FIRECRAWL_API_KEY?.trim()) {
    firecrawlAttempted = true;
    const rendered = await fetchRenderedWithFirecrawl(canonicalUrl);
    firecrawlLinks = rendered.links;

    if (rendered.html) {
      pageSignals = extractPageSignals(rendered.html, canonicalUrl);
      const renderedAtsCandidates = Array.from(
        new Set([
          ...pageSignals.embeddedAtsUrls,
          ...firecrawlLinks.filter((link) => Boolean(detectJobProvider(link))),
        ]),
      );

      for (const atsUrl of renderedAtsCandidates.slice(0, 6)) {
        const verified = await verifyCandidateUrl({
          canonicalUrl,
          candidateUrl: atsUrl,
          companyName,
        });
        if (verified) {
          return verified;
        }
      }
    }
  }

  const sitemapJobUrls = await fetchRobotsAndSitemapHints(canonicalUrl);

  const aiResponse = await generateAiJson<AiPortalDiscoveryResponse>({
    models: [
      'gemini-2.5-flash',
      'gemini-flash-latest',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
    ],
    systemPrompt: [
      'You help identify a working job-board adapter or public jobs listing URL for a company career portal.',
      'Supported ATS PortalProvider enum values and their providerKey formats:',
      '- GREENHOUSE: board token (e.g. "stripe")',
      '- LEVER: site slug (e.g. "netflix")',
      '- ASHBY: job board name (e.g. "openai")',
      '- SMARTRECRUITERS: company identifier',
      '- WORKDAY: canonical myworkdayjobs.com URL',
      '- ORACLE, EIGHTFOLD, RECRUITEE, WORKABLE, TEAMTAILOR, BREEZY, PINPOINT, RIPPLING, PERSONIO, BAMBOOHR, DOVER, JAZZHR, JOBVITE, MANATAL, COMEET',
      'Return JSON with:',
      '{',
      '  "matchType": "ats_adapter" | "structured_web_url" | "unsupported",',
      '  "provider": "<PortalProvider enum if ats_adapter>",',
      '  "providerKey": "<providerKey if ats_adapter>",',
      '  "boardUrl": "<optional full https ATS board URL if known>",',
      '  "jobsUrl": "<full https jobs listing URL if structured_web_url>",',
      '  "alternateUrls": ["<up to 2 backup https URLs to try if primary fails>"]',
      '}',
      'Use pageSignals, firecrawlLinks, spaBundleAtsUrls, and sitemapJobUrls. Only suggest adapters or URLs strongly supported by the signals or well-known public ATS boards for the company. If uncertain, return {"matchType":"unsupported"}.',
    ].join('\n'),
    userPrompt: JSON.stringify({
      companyName,
      canonicalUrl,
      pageSignals,
      firecrawlLinks: firecrawlLinks.slice(0, 60),
      spaBundleAtsUrls,
      sitemapJobUrls,
    }),
  });

  const aiResult = aiResponse?.data;

  if (!aiResult || aiResult.matchType === 'unsupported') {
    return null;
  }

  const candidateUrls = [
    aiResult.boardUrl,
    aiResult.jobsUrl,
    ...(Array.isArray(aiResult.alternateUrls) ? aiResult.alternateUrls : []),
  ]
    .map((url) => resolveHttpUrl(url, canonicalUrl))
    .filter((url): url is string => Boolean(url));

  for (const candidateUrl of Array.from(new Set(candidateUrls)).slice(0, 4)) {
    const verified = await verifyCandidateUrl({
      canonicalUrl,
      candidateUrl,
      companyName,
    });
    if (verified) {
      return verified;
    }
  }

  if (
    aiResult.matchType === 'ats_adapter' &&
    aiResult.provider &&
    aiResult.providerKey
  ) {
    const providerEnum = aiResult.provider.trim().toUpperCase() as PortalProvider;
    const verifiedAdapter = await verifyAtsAdapter({
      canonicalUrl,
      provider: providerEnum,
      providerKey: aiResult.providerKey,
      companyName,
    });
    if (verifiedAdapter) {
      return verifiedAdapter;
    }
  }

  return null;
}
