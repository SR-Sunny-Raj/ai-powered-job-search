import { PortalProvider } from '@/app/generated/prisma/enums';
import { matchHostedAtsPrefix } from '@/lib/portals/hosted-ats-registry';

export type DetectedJobProvider = {
  canonicalUrl: string;
  provider: PortalProvider;
  providerKey: string;
};

function firstPathSegment(url: URL) {
  return url.pathname.split('/').filter(Boolean)[0] ?? null;
}

function detectGreenhouse(url: URL): DetectedJobProvider | null {
  if (
    url.hostname !== 'boards.greenhouse.io' &&
    url.hostname !== 'job-boards.greenhouse.io' &&
    url.hostname !== 'job-boards.eu.greenhouse.io'
  ) {
    return null;
  }

  const boardToken = firstPathSegment(url);

  if (!boardToken || !/^[a-z0-9-]+$/i.test(boardToken)) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/${boardToken}`,
    provider: PortalProvider.GREENHOUSE,
    providerKey: boardToken,
  };
}

function detectLever(url: URL): DetectedJobProvider | null {
  if (
    url.hostname !== 'jobs.lever.co' &&
    url.hostname !== 'jobs.eu.lever.co'
  ) {
    return null;
  }

  const slug = firstPathSegment(url);

  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/${slug}`,
    provider: PortalProvider.LEVER,
    providerKey: slug,
  };
}

function detectSmartRecruiters(url: URL): DetectedJobProvider | null {
  if (
    url.hostname !== 'careers.smartrecruiters.com' &&
    url.hostname !== 'jobs.smartrecruiters.com'
  ) {
    return null;
  }

  const companyIdentifier = firstPathSegment(url);

  if (!companyIdentifier || !/^[a-z0-9-]+$/i.test(companyIdentifier)) {
    return null;
  }

  return {
    canonicalUrl: `https://careers.smartrecruiters.com/${companyIdentifier}`,
    provider: PortalProvider.SMARTRECRUITERS,
    providerKey: companyIdentifier,
  };
}

function detectWorkday(url: URL): DetectedJobProvider | null {
  const hostMatch = url.hostname.match(
    /^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/i,
  );

  if (!hostMatch) {
    return null;
  }

  const [, tenant, workdayHost] = hostMatch;
  const segments = url.pathname.split('/').filter(Boolean);
  let site = segments[0];

  if (/^[a-z]{2}(?:-[A-Z]{2})?$/i.test(site ?? '')) {
    site = segments[1];
  } else if (
    segments[0]?.toLocaleLowerCase() === 'wday' &&
    segments[1]?.toLocaleLowerCase() === 'cxs'
  ) {
    site = segments[3];
  }

  if (!site || !/^[a-z0-9_-]+$/i.test(site)) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/${site}`,
    provider: PortalProvider.WORKDAY,
    providerKey: `${tenant}|${workdayHost}|${site}`,
  };
}

function detectOracle(url: URL): DetectedJobProvider | null {
  const siteMatch = url.pathname.match(
    /\/hcmUI\/CandidateExperience\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?sites\/([a-z0-9_-]+)/i,
  );

  if (!siteMatch) {
    return null;
  }

  const siteNumber = /^CX_\d+$/i.test(siteMatch[1])
    ? siteMatch[1].toUpperCase()
    : siteMatch[1];
  const canonicalUrl = `https://${url.hostname}/hcmUI/CandidateExperience/en/sites/${siteNumber}`;

  return {
    canonicalUrl,
    provider: PortalProvider.ORACLE,
    providerKey: `${url.hostname}|${siteNumber}|${canonicalUrl}`,
  };
}

function detectKnownCustomFeed(url: URL): DetectedJobProvider | null {
  if (
    url.hostname === 'www.amazon.jobs' ||
    url.hostname === 'amazon.jobs'
  ) {
    return {
      canonicalUrl: 'https://www.amazon.jobs/en/',
      provider: PortalProvider.CUSTOM,
      providerKey: 'amazon-india',
    };
  }

  if (
    url.hostname === 'www.atlassian.com' &&
    url.pathname.startsWith('/company/careers')
  ) {
    return {
      canonicalUrl: 'https://www.atlassian.com/company/careers/all-jobs',
      provider: PortalProvider.CUSTOM,
      providerKey: 'atlassian-india',
    };
  }

  if (url.hostname === 'apply.careers.microsoft.com') {
    return {
      canonicalUrl: 'https://apply.careers.microsoft.com/',
      provider: PortalProvider.EIGHTFOLD,
      providerKey: 'microsoft.com',
    };
  }

  if (url.hostname === 'careers.cognizant.com') {
    return {
      canonicalUrl: 'https://careers.cognizant.com/india-en/jobs/',
      provider: PortalProvider.CUSTOM,
      providerKey: 'cognizant-india',
    };
  }

  return null;
}

function detectEightfold(url: URL): DetectedJobProvider | null {
  if (!url.hostname.endsWith('.eightfold.ai')) {
    return null;
  }

  const subdomain = url.hostname.slice(0, -'.eightfold.ai'.length).trim().toLocaleLowerCase();
  const explicitDomain = url.searchParams.get('domain')?.trim().toLocaleLowerCase();
  const domain =
    explicitDomain ||
    (subdomain && /^[a-z0-9-]+$/i.test(subdomain) ? `${subdomain}.com` : null);

  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/`,
    provider: PortalProvider.EIGHTFOLD,
    providerKey: `${url.hostname}|${domain}`,
  };
}

function detectAshby(url: URL): DetectedJobProvider | null {
  if (url.hostname !== 'jobs.ashbyhq.com') {
    return null;
  }

  const slug = firstPathSegment(url);

  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    return null;
  }

  return {
    canonicalUrl: `https://jobs.ashbyhq.com/${slug}`,
    provider: PortalProvider.ASHBY,
    providerKey: slug,
  };
}

function detectRecruitee(url: URL): DetectedJobProvider | null {
  const match = url.hostname.match(
    /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.recruitee\.com$/i,
  );

  if (!match) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/`,
    provider: PortalProvider.RECRUITEE,
    providerKey: match[1],
  };
}

function detectWorkable(url: URL): DetectedJobProvider | null {
  if (url.hostname !== 'apply.workable.com') {
    return null;
  }

  const slug = firstPathSegment(url);

  if (!slug || slug.toLocaleLowerCase() === 'j') {
    return null;
  }

  return {
    canonicalUrl: `https://apply.workable.com/${slug}/`,
    provider: PortalProvider.WORKABLE,
    providerKey: slug,
  };
}

function detectTeamtailor(url: URL): DetectedJobProvider | null {
  if (!url.hostname.endsWith('.teamtailor.com')) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/`,
    provider: PortalProvider.TEAMTAILOR,
    providerKey: url.hostname,
  };
}

function detectBreezy(url: URL): DetectedJobProvider | null {
  const match = url.hostname.match(
    /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.breezy\.hr$/i,
  );

  if (!match) {
    return null;
  }

  const slug = match[1].toLocaleLowerCase();

  return {
    canonicalUrl: `https://${slug}.breezy.hr/`,
    provider: PortalProvider.BREEZY,
    providerKey: slug,
  };
}

function detectPinpoint(url: URL): DetectedJobProvider | null {
  const match = url.hostname.match(
    /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.pinpointhq\.com$/i,
  );

  if (!match) {
    return null;
  }

  const slug = match[1].toLocaleLowerCase();

  return {
    canonicalUrl: `https://${slug}.pinpointhq.com/`,
    provider: PortalProvider.PINPOINT,
    providerKey: slug,
  };
}

function detectRippling(url: URL): DetectedJobProvider | null {
  if (url.hostname !== 'ats.rippling.com') {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  const slug =
    segments[0] && /^[a-z]{2}-[A-Z]{2}$/i.test(segments[0])
      ? segments[1]
      : segments[0];

  if (!slug || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(slug)) {
    return null;
  }

  const normalizedSlug = slug.toLocaleLowerCase();

  return {
    canonicalUrl: `https://ats.rippling.com/${normalizedSlug}/jobs`,
    provider: PortalProvider.RIPPLING,
    providerKey: normalizedSlug,
  };
}

function detectPersonio(url: URL): DetectedJobProvider | null {
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.jobs\.personio\.(?:de|com)$/i.test(url.hostname)) {
    return null;
  }

  const host = url.hostname.toLocaleLowerCase();

  return {
    canonicalUrl: `https://${host}/`,
    provider: PortalProvider.PERSONIO,
    providerKey: host,
  };
}

function detectBambooHr(url: URL): DetectedJobProvider | null {
  const match = url.hostname.match(
    /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.bamboohr\.com$/i,
  );

  if (!match) {
    return null;
  }

  const slug = match[1].toLocaleLowerCase();

  return {
    canonicalUrl: `https://${slug}.bamboohr.com/careers`,
    provider: PortalProvider.BAMBOOHR,
    providerKey: slug,
  };
}

function detectDover(url: URL): DetectedJobProvider | null {
  if (url.hostname !== 'app.dover.com') {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);

  if (segments[0]?.toLocaleLowerCase() !== 'jobs' || !segments[1]) {
    return null;
  }

  const slug = segments[1];

  if (!/^[a-z0-9_-]+$/i.test(slug)) {
    return null;
  }

  return {
    canonicalUrl: `https://app.dover.com/jobs/${slug}`,
    provider: PortalProvider.DOVER,
    providerKey: slug,
  };
}

function detectJazzHr(url: URL): DetectedJobProvider | null {
  const match = url.hostname.match(
    /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)\.applytojob\.com$/i,
  );

  if (!match) {
    return null;
  }

  const subdomain = match[1].toLocaleLowerCase();

  return {
    canonicalUrl: `https://${subdomain}.applytojob.com/apply`,
    provider: PortalProvider.JAZZHR,
    providerKey: subdomain,
  };
}

function detectJobvite(url: URL): DetectedJobProvider | null {
  if (url.hostname !== 'jobs.jobvite.com') {
    return null;
  }

  const slug = firstPathSegment(url);

  if (!slug || !/^[a-z0-9_-]+$/i.test(slug)) {
    return null;
  }

  return {
    canonicalUrl: `https://jobs.jobvite.com/${slug}/jobs`,
    provider: PortalProvider.JOBVITE,
    providerKey: slug,
  };
}

function detectManatal(url: URL): DetectedJobProvider | null {
  if (
    url.hostname !== 'careers.manatal.com' &&
    url.hostname !== 'www.careers-page.com' &&
    url.hostname !== 'careers-page.com'
  ) {
    return null;
  }

  const slug = firstPathSegment(url);

  if (!slug || !/^[a-z0-9_-]+$/i.test(slug)) {
    return null;
  }

  return {
    canonicalUrl: `https://${url.hostname}/${slug}`,
    provider: PortalProvider.MANATAL,
    providerKey: slug,
  };
}

function detectComeet(url: URL): DetectedJobProvider | null {
  if (
    url.hostname !== 'www.comeet.com' &&
    url.hostname !== 'comeet.com' &&
    url.hostname !== 'www.comeet.co' &&
    url.hostname !== 'comeet.co'
  ) {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);

  if (
    segments[0]?.toLocaleLowerCase() !== 'jobs' ||
    !segments[1] ||
    !segments[2] ||
    !/^[a-z0-9._-]+$/i.test(segments[1]) ||
    !/^[a-z0-9._-]+$/i.test(segments[2])
  ) {
    return null;
  }

  return {
    canonicalUrl: `https://www.comeet.com/jobs/${segments[1]}/${segments[2]}`,
    provider: PortalProvider.COMEET,
    providerKey: `${segments[1]}|${segments[2]}`,
  };
}

function detectIcims(url: URL): DetectedJobProvider | null {
  if (!url.hostname.toLocaleLowerCase().endsWith('.icims.com')) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}/jobs/search?ss=1`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `icims:${canonicalUrl}`,
  };
}

function detectSuccessFactors(url: URL): DetectedJobProvider | null {
  const host = url.hostname.toLocaleLowerCase();
  if (
    !host.endsWith('.successfactors.com') &&
    !host.endsWith('.successfactors.eu')
  ) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}${url.pathname}${url.search}`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `successfactors:${canonicalUrl}`,
  };
}

function detectTaleo(url: URL): DetectedJobProvider | null {
  if (!url.hostname.toLocaleLowerCase().endsWith('.taleo.net')) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}${url.pathname}${url.search}`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `taleo:${canonicalUrl}`,
  };
}

function detectZohoRecruit(url: URL): DetectedJobProvider | null {
  const host = url.hostname.toLocaleLowerCase();
  if (
    !host.endsWith('.zohorecruit.com') &&
    !host.endsWith('.zohorecruit.in') &&
    !host.endsWith('.zohorecruit.eu')
  ) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}${url.pathname}${url.search}`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `zohorecruit:${canonicalUrl}`,
  };
}

function detectFreshteam(url: URL): DetectedJobProvider | null {
  if (!url.hostname.toLocaleLowerCase().endsWith('.freshteam.com')) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}/jobs`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `freshteam:${canonicalUrl}`,
  };
}

function detectDarwinbox(url: URL): DetectedJobProvider | null {
  const host = url.hostname.toLocaleLowerCase();
  if (
    !host.endsWith('.darwinbox.in') &&
    !host.endsWith('.darwinbox.com')
  ) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}${url.pathname}${url.search}`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `darwinbox:${canonicalUrl}`,
  };
}

function detectAdditionalHostedAts(url: URL): DetectedJobProvider | null {
  const prefix = matchHostedAtsPrefix(url);
  if (!prefix) {
    return null;
  }

  const canonicalUrl = `https://${url.hostname}${url.pathname}${url.search}`;

  return {
    canonicalUrl,
    provider: PortalProvider.CUSTOM,
    providerKey: `${prefix}:${canonicalUrl}`,
  };
}

export function detectJobProvider(
  canonicalUrl: string,
): DetectedJobProvider | null {
  const url = new URL(canonicalUrl);

  return (
    detectGreenhouse(url) ??
    detectLever(url) ??
    detectSmartRecruiters(url) ??
    detectWorkday(url) ??
    detectOracle(url) ??
    detectAshby(url) ??
    detectRecruitee(url) ??
    detectWorkable(url) ??
    detectTeamtailor(url) ??
    detectBreezy(url) ??
    detectPinpoint(url) ??
    detectRippling(url) ??
    detectPersonio(url) ??
    detectBambooHr(url) ??
    detectDover(url) ??
    detectJazzHr(url) ??
    detectJobvite(url) ??
    detectManatal(url) ??
    detectComeet(url) ??
    detectEightfold(url) ??
    detectIcims(url) ??
    detectSuccessFactors(url) ??
    detectTaleo(url) ??
    detectZohoRecruit(url) ??
    detectFreshteam(url) ??
    detectDarwinbox(url) ??
    detectAdditionalHostedAts(url) ??
    detectKnownCustomFeed(url)
  );
}
