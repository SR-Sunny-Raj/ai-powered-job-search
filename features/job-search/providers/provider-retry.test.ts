import { describe, expect, it, vi } from 'vitest';
import {
  parseRetryAfterMs,
  retryProviderOperation,
} from './provider-retry';
import { ProviderAdapterError } from './types';

describe('retryProviderOperation', () => {
  it('retries transient provider failures and returns the later result', async () => {
    const operation = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(
        new ProviderAdapterError({
          code: 'RATE_LIMITED',
          message: 'Rate limited.',
          retryable: true,
          status: 429,
          retryAfterMs: 0,
        }),
      )
      .mockResolvedValueOnce('ok');

    await expect(
      retryProviderOperation({
        operation,
        signal: new AbortController().signal,
      }),
    ).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('does not retry permanent provider failures', async () => {
    const error = new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'Invalid configuration.',
      retryable: false,
    });
    const operation = vi.fn<() => Promise<string>>().mockRejectedValue(error);

    await expect(
      retryProviderOperation({
        operation,
        signal: new AbortController().signal,
      }),
    ).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('parses both Retry-After formats with a safe cap', () => {
    expect(parseRetryAfterMs('2')).toBe(2_000);
    expect(parseRetryAfterMs('60')).toBe(5_000);
    expect(
      parseRetryAfterMs(new Date(Date.now() + 1_000).toUTCString()),
    ).toBeGreaterThanOrEqual(0);
    expect(parseRetryAfterMs('invalid')).toBeNull();
  });
});
