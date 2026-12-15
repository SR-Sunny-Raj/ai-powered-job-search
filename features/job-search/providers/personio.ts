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
  safeNormalizeList,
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

function requireHost(providerKey: string) {
  const host = providerKey.trim().toLocaleLowerCase();

  if (
    !host ||
    host.length > 120 ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.jobs\.personio\.(?:de|com)$/i.test(host)
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The Personio career host is invalid.',
      retryable: false,
    });
  }

  return host;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function extractDescription(value: unknown) {
  if (!isRecord(value)) return null;

  const sections = asArray(value.jobDescription)
    .filter(isRecord)
    .map((section) => optionalString(section.value))
    .filter((entry): entry is string => Boolean(entry));

  return sections.length > 0 ? htmlToPlainText(sections.join('\n')) : null;
}

function normalizeJob(
  value: unknown,
  companyName: string,
  host: string,
  index: number,
): NormalizedProviderJob {
  if (
    !isRecord(value) ||
    (typeof value.id !== 'string' && typeof value.id !== 'number') ||
    typeof value.name !== 'string'
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `Personio returned an invalid job at position ${index}.`,
      retryable: false,
    });
  }

  const jobId = String(value.id).trim();
  const office = optionalString(value.office);

  return {
    sourceJobId: jobId,
    title: value.name.trim(),
    companyName,
    department: optionalString(value.department),
    descriptionText: extractDescription(value.jobDescriptions),
    locationText: office,
    countryCode: inferCountryCode(null, office),
    cities: office ? [office.split(',')[0].trim()].filter(Boolean) : [],
    workMode: normalizeWorkMode(optionalString(value.workplaceType) ?? office),
    employmentType: normalizeEmploymentType(
      [optionalString(value.employmentType), optionalString(value.schedule)]
        .filter(Boolean)
        .join(' ') || null,
    ),
    seniorityLevel: null,
    minExperienceYears: null,
    maxExperienceYears: null,
    skills: [],
    applicationUrl: requireSecureProviderUrl(
      `https://${host}/job/${encodeURIComponent(jobId)}`,
      'Personio',
    ),
    publishedAt: parseOptionalDate(value.createdAt),
  };
}

export const personioJobProvider: JobProviderAdapter = {
  provider: PortalProvider.PERSONIO,
  async fetchJobs({ providerKey, companyName, signal }) {
    const host = requireHost(providerKey);
    const xml = await requestProviderText({
      providerName: 'Personio',
      url: `https://${host}/xml`,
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
        message: 'Personio returned invalid XML.',
        retryable: false,
      });
    }

    if (!isRecord(parsed) || !isRecord(parsed['workzag-jobs'])) {
      throw new ProviderAdapterError({
        code: 'INVALID_RESPONSE',
        message: 'Personio returned an invalid jobs feed.',
        retryable: false,
      });
    }

    const positions = asArray(parsed['workzag-jobs'].position);

    return {
      jobs: safeNormalizeList(positions, (job, index) =>
        normalizeJob(job, companyName, host, index),
      ),
      snapshotType: 'FULL',
    };
  },
};
