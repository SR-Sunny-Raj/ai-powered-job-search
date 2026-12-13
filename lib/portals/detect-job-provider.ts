import { PortalProvider } from '@/app/generated/prisma/enums';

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
  if (url.hostname !== 'jobs.lever.co') {
    return null;
  }

  const slug = firstPathSegment(url);

  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    return null;
  }

  return {
    canonicalUrl: `https://jobs.lever.co/${slug}`,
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

  return null;
}

function detectEightfold(url: URL): DetectedJobProvider | null {
  if (!url.hostname.endsWith('.eightfold.ai')) {
    return null;
  }

  const domain = url.searchParams.get('domain')?.trim().toLocaleLowerCase();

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
    detectEightfold(url) ??
    detectKnownCustomFeed(url)
  );
}
