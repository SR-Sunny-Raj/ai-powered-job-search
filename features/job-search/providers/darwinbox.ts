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

export async function fetchDarwinboxJobs({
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
    const response = await fetch(`${origin}/ms/candidate/api/careers/jobs`, {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal,
    });

    if (response.ok) {
      const payload = (await response.json()) as {
        data?: unknown;
        jobs?: unknown;
      };
      const items = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.jobs)
          ? payload.jobs
          : [];
      const jobs: NormalizedProviderJob[] = [];

      for (const item of items) {
        if (!isRecord(item)) {
          continue;
        }

        const id =
          optionalString(item.job_id) ??
          optionalString(item.id) ??
          optionalString(item.requisition_id);
        const title =
          optionalString(item.job_title) ?? optionalString(item.title);
        if (!id || !title) {
          continue;
        }

        const city = optionalString(item.city);
        const country = optionalString(item.country);
        const locationText =
          optionalString(item.location) ??
          ([city, country].filter(Boolean).join(', ') || null);

        jobs.push({
          sourceJobId: `darwinbox:${id}`,
          title,
          companyName,
          department: optionalString(item.department),
          descriptionText: optionalString(item.description),
          locationText,
          countryCode: inferCountryCode(country, locationText),
          cities: city ? [city] : [],
          workMode: normalizeWorkMode(optionalString(item.work_mode)),
          employmentType: normalizeEmploymentType(
            optionalString(item.employment_type),
          ),
          seniorityLevel: null,
          minExperienceYears: null,
          maxExperienceYears: null,
          skills: [],
          applicationUrl:
            optionalString(item.apply_url) ??
            `${origin}/ms/candidate/careers/${encodeURIComponent(id)}`,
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
