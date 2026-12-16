import 'server-only';

import {
  inferCountryCode,
  normalizeEmploymentType,
  normalizeWorkMode,
} from '@/features/job-search/providers/provider-normalize';
import { structuredWebJobProvider } from '@/features/job-search/providers/structured-web';
import type {
  NormalizedProviderJob,
  ProviderFetchResult,
} from '@/features/job-search/providers/types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export async function fetchZohoRecruitJobs({
  targetUrl,
  companyName,
  signal,
}: {
  targetUrl: string;
  companyName: string;
  signal: AbortSignal;
}): Promise<ProviderFetchResult> {
  const origin = new URL(targetUrl).origin;

  try {
    const response = await fetch(`${origin}/recruit/v2/public/JobOpenings`, {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal,
    });

    if (response.ok) {
      const payload = (await response.json()) as { data?: unknown };
      const items = Array.isArray(payload?.data) ? payload.data : [];
      const jobs: NormalizedProviderJob[] = [];

      for (const item of items) {
        if (!isRecord(item)) {
          continue;
        }

        const id = optionalString(item.id) ?? optionalString(item.Job_Opening_ID);
        const title =
          optionalString(item.Posting_Title) ??
          optionalString(item.Job_Opening_Name);
        if (!id || !title) {
          continue;
        }

        const city = optionalString(item.City);
        const country = optionalString(item.Country);
        const locationText =
          [city, optionalString(item.State), country]
            .filter(Boolean)
            .join(', ') || null;
        const applicationUrl =
          optionalString(item.$url) ??
          `${origin}/jobs/Careers/${encodeURIComponent(id)}`;

        jobs.push({
          sourceJobId: `zoho:${id}`,
          title,
          companyName,
          department: optionalString(item.Department_Name),
          descriptionText: optionalString(item.Job_Description),
          locationText,
          countryCode: inferCountryCode(country, locationText),
          cities: city ? [city] : [],
          workMode: normalizeWorkMode(
            optionalString(item.Work_Type) ??
              (item.Remote_Job === true ? 'remote' : null),
          ),
          employmentType: normalizeEmploymentType(optionalString(item.Job_Type)),
          seniorityLevel: null,
          minExperienceYears: null,
          maxExperienceYears: null,
          skills: [],
          applicationUrl,
          publishedAt: null,
        });
      }

      if (jobs.length > 0) {
        return {
          jobs,
          snapshotType: 'FULL',
        };
      }
    }
  } catch {
    // Fall through to structuredWebJobProvider
  }

  return structuredWebJobProvider.fetchJobs({
    providerKey: targetUrl,
    companyName,
    signal,
  });
}
