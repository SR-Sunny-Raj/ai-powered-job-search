import { describe, expect, it, vi } from 'vitest';
import { PortalProvider } from '@/app/generated/prisma/enums';
import { fetchProviderJobsWithRetry } from './fetch-provider-jobs';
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
