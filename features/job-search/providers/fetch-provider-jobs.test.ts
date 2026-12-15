import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { PortalProvider } from '@/app/generated/prisma/enums';
import {
  fetchProviderJobsWithFallback,
  fetchProviderJobsWithRetry,
} from './fetch-provider-jobs';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
} from './types';

function retryableError() {
  return new ProviderAdapterError({
    code: 'RATE_LIMITED',
    message: 'Rate limited.',
    retryable: true,
    retryAfterMs: 0,
  });
}

describe('fetchProviderJobsWithRetry', () => {
  it('retries adapters that do not handle request-level retries', async () => {
    const fetchJobs = vi
      .fn<JobProviderAdapter['fetchJobs']>()
      .mockRejectedValueOnce(retryableError())
      .mockResolvedValueOnce({
        jobs: [],
        snapshotType: 'FULL',
      });

    await expect(
      fetchProviderJobsWithRetry(
        {
          provider: PortalProvider.GREENHOUSE,
          fetchJobs,
        },
        {
          providerKey: 'example',
          companyName: 'Example',
          signal: new AbortController().signal,
        },
      ),
    ).resolves.toEqual({
      jobs: [],
      snapshotType: 'FULL',
    });
    expect(fetchJobs).toHaveBeenCalledTimes(2);
  });

  it('avoids multiplying retries for adapters with request-level retry logic', async () => {
    const error = retryableError();
    const fetchJobs = vi
      .fn<JobProviderAdapter['fetchJobs']>()
      .mockRejectedValue(error);

    await expect(
      fetchProviderJobsWithRetry(
        {
          provider: PortalProvider.WORKDAY,
          fetchJobs,
        },
        {
          providerKey: 'example|wd5|External',
          companyName: 'Example',
          signal: new AbortController().signal,
        },
      ),
    ).rejects.toBe(error);
    expect(fetchJobs).toHaveBeenCalledTimes(1);
  });
});

describe('fetchProviderJobsWithFallback', () => {
  it('falls back to structured web when the primary ATS adapter fails', async () => {
    const primaryFetch = vi
      .fn<JobProviderAdapter['fetchJobs']>()
      .mockRejectedValue(
        new ProviderAdapterError({
          code: 'UPSTREAM_UNAVAILABLE',
          message: 'Workday unavailable',
          retryable: false,
        }),
      );
    const fallbackFetch = vi
      .fn<JobProviderAdapter['fetchJobs']>()
      .mockResolvedValue({
        jobs: [],
        snapshotType: 'PARTIAL',
      });

    const response = await fetchProviderJobsWithFallback(
      {
        provider: PortalProvider.WORKDAY,
        fetchJobs: primaryFetch,
      },
      {
        providerKey: 'example|wd5|External',
        companyName: 'Example',
        signal: new AbortController().signal,
        fallbackUrl: 'https://example.wd5.myworkdayjobs.com/External',
        fallbackAdapter: {
          provider: PortalProvider.STRUCTURED_WEB,
          fetchJobs: fallbackFetch,
        },
      },
    );

    expect(response.usedFallback).toBe(true);
    expect(response.result.snapshotType).toBe('PARTIAL');
    expect(fallbackFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        providerKey: 'https://example.wd5.myworkdayjobs.com/External',
      }),
    );
  });
});
