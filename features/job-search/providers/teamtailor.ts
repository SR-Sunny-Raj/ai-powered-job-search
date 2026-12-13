import 'server-only';

import { XMLParser } from 'fast-xml-parser';
import { PortalProvider, WorkMode } from '@/app/generated/prisma/enums';
import { htmlToPlainText } from './html-to-plain-text';
import {
  requestProviderText,
  requireSecureProviderUrl,
} from './provider-request';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
  type NormalizedProviderJob,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown) {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }

  if (
    typeof value === 'number' &&
    Number.isFinite(value)
  ) {
    return String(value);
  }

  return null;
}

function asArray(value: unknown) {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function requireHost(providerKey: string) {
  const host = providerKey.trim().toLocaleLowerCase();

  if (
    !/^[a-z0-9.-]+$/.test(host) ||
    !host.endsWith('.teamtailor.com')
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Teamtailor career site host is invalid.',
      retryable: false,
    });
  }

  return host;
}

function normalizeWorkMode(value: string | null) {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (normalized.includes('remote')) return WorkMode.REMOTE;
  if (normalized.includes('hybrid')) return WorkMode.HYBRID;
  if (normalized === 'none' || normalized.includes('office')) {
    return WorkMode.ONSITE;
  }

  return null;
}

function normalizeItem(
  value: unknown,
  companyName: string,
  index: number,
): NormalizedProviderJob {
  if (!isRecord(value)) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Teamtailor returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const sourceJobId = optionalString(value.guid);
  const title = optionalString(value.title);
  const applicationUrl = optionalString(value.link);

  if (!sourceJobId || !title || !applicationUrl) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Teamtailor returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const locationContainer = isRecord(value['tt:locations'])
    ? value['tt:locations']
    : null;
  const locations = asArray(locationContainer?.['tt:location']).filter(
    isRecord,
  );
  const cities = locations
    .map((location) => optionalString(location['tt:city']))
    .filter((city): city is string => Boolean(city));
  const countries = locations
    .map((location) => optionalString(location['tt:country']))
    .filter((country): country is string => Boolean(country));
  const publishedValue = optionalString(value.pubDate);
  const publishedAt = publishedValue ? new Date(publishedValue) : null;
  const descriptionHtml = optionalString(value.description);

  if (publishedAt && Number.isNaN(publishedAt.getTime())) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: 'Teamtailor returned an invalid publication date.',
      retryable: false,
    });
  }

  return {
    sourceJobId,
    title,
    companyName,
    department:
      optionalString(value['tt:department']) ??
      optionalString(value['tt:role']),
    descriptionText: descriptionHtml
      ? htmlToPlainText(descriptionHtml)
      : null,
    locationText:
      [...cities, ...countries].filter(Boolean).join(', ') || null,
    countryCode: null,
    cities,
    workMode: normalizeWorkMode(
      optionalString(value.remoteStatus),
    ),
    employmentType: null,
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(
      applicationUrl,
      'Teamtailor',
    ),
    publishedAt,
  };
}

export const teamtailorJobProvider: JobProviderAdapter = {
  provider: PortalProvider.TEAMTAILOR,
  async fetchJobs({ providerKey, companyName, signal }) {
    const host = requireHost(providerKey);
    const xml = await requestProviderText({
      providerName: 'Teamtailor',
      url: `https://${host}/jobs.rss`,
      signal,
      init: {
        headers: {
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
      },
    });

    let payload: unknown;

    try {
      payload = new XMLParser({
        ignoreAttributes: false,
        parseTagValue: false,
        trimValues: true,
      }).parse(xml);
    } catch (error) {
      console.error('Teamtailor RSS parsing failed:', error);
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Teamtailor returned invalid RSS.',
        retryable: false,
      });
    }

    const channel =
      isRecord(payload) &&
      isRecord(payload.rss) &&
      isRecord(payload.rss.channel)
        ? payload.rss.channel
        : null;

    if (!channel) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Teamtailor returned an invalid jobs feed.',
        retryable: false,
      });
    }

    return {
      jobs: asArray(channel.item).map((job, index) =>
        normalizeItem(job, companyName, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
