import 'server-only';

import { XMLParser } from 'fast-xml-parser';
import { PortalProvider } from '@/app/generated/prisma/enums';
import { htmlToPlainText } from './html-to-plain-text';
import {
  inferCountryCode,
  isRecord,
  normalizeEmploymentType,
  normalizeWorkMode,
  optionalString,
  parseOptionalDate,
} from './provider-normalize';
import {
  requestProviderText,
  requireSecureProviderUrl,
} from './provider-request';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
  type NormalizedProviderJob,
} from './types';

function requireSubdomain(providerKey: string) {
  const subdomain = providerKey.trim().toLocaleLowerCase();

  if (
    !subdomain ||
    subdomain.length > 80 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(subdomain)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The JazzHR company subdomain is invalid.',
      retryable: false,
    });
  }

  return subdomain;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function normalizeJob(
  value: unknown,
  companyName: string,
  subdomain: string,
): NormalizedProviderJob | null {
  if (!isRecord(value)) {
    return null;
  }

  const title = optionalString(value.title);
  const rawUrl = optionalString(value.url);

  if (!title || !rawUrl) {
    return null;
  }

  let applicationUrl: string;

  try {
    applicationUrl = requireSecureProviderUrl(rawUrl, 'JazzHR');
  } catch {
    return null;
  }

  const jobId =
    optionalString(value.id) ??
    optionalString(value.board_code) ??
    applicationUrl;
  const city = optionalString(value.city);
  const state = optionalString(value.state);
  const country = optionalString(value.country);
  const locationText =
    optionalString(value.location) ??
    ([city, state, country].filter(Boolean).join(', ') || null);
  const description = optionalString(value.description);

  return {
    sourceJobId: jobId,
    title,
    companyName,
    department: optionalString(value.department),
    descriptionText: description ? htmlToPlainText(description) : null,
    locationText,
    countryCode: inferCountryCode(country, locationText),
    cities: city ? [city] : [],
    workMode: normalizeWorkMode(locationText),
    employmentType: normalizeEmploymentType(optionalString(value.type)),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: applicationUrl || `https://${subdomain}.applytojob.com/apply`,
    publishedAt: parseOptionalDate(value.opened_date ?? value.created_at),
  };
}

export const jazzHrJobProvider: JobProviderAdapter = {
  provider: PortalProvider.JAZZHR,
  async fetchJobs({ providerKey, companyName, signal }) {
    const subdomain = requireSubdomain(providerKey);
    const xml = await requestProviderText({
      providerName: 'JazzHR',
      url: `https://app.jazz.co/feeds/export/jobs/${encodeURIComponent(subdomain)}`,
      signal,
      init: {
        headers: {
          Accept: 'application/xml, text/xml',
        },
      },
    });

    let parsed: unknown;

    try {
      const parser = new XMLParser({
        ignoreAttributes: true,
        trimValues: true,
      });
      parsed = parser.parse(xml);
    } catch {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'JazzHR returned invalid XML.',
        retryable: false,
      });
    }

    if (!isRecord(parsed)) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'JazzHR returned an invalid jobs feed.',
        retryable: false,
      });
    }

    const root = isRecord(parsed.jobs)
      ? parsed.jobs
      : isRecord(parsed.source)
        ? parsed.source
        : parsed;
    const rawJobs = asArray(root.job);

    return {
      jobs: rawJobs
        .map((job) => normalizeJob(job, companyName, subdomain))
        .filter((job): job is NormalizedProviderJob => job !== null),
      snapshotType: 'FULL',
    };
  },
};
