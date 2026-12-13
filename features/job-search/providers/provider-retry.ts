import { ProviderAdapterError } from './types';

const DEFAULT_MAX_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 5_000;

function waitForRetry(delayMs: number, signal: AbortSignal) {
  if (signal.aborted) {
    return Promise.reject(
      new ProviderAdapterError({
        code: 'REQUEST_ABORTED',
        message: 'The provider request was cancelled or timed out.',
        retryable: true,
      }),
    );
  }

  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, delayMs);
    const abort = () => {
      clearTimeout(timeout);
      reject(
        new ProviderAdapterError({
          code: 'REQUEST_ABORTED',
          message: 'The provider request was cancelled or timed out.',
          retryable: true,
        }),
      );
    };

    signal.addEventListener('abort', abort, { once: true });
  });
}

function getRetryDelayMs(error: ProviderAdapterError, attempt: number) {
  if (error.retryAfterMs !== null) {
    return Math.min(error.retryAfterMs, MAX_RETRY_DELAY_MS);
  }

  return Math.min(750 * 2 ** (attempt - 1), MAX_RETRY_DELAY_MS);
}

export async function retryProviderOperation<T>({
  operation,
  signal,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
}: {
  operation: () => Promise<T>;
  signal: AbortSignal;
  maxAttempts?: number;
}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (
        !(error instanceof ProviderAdapterError) ||
        !error.retryable ||
        attempt === maxAttempts
      ) {
        throw error;
      }

      await waitForRetry(getRetryDelayMs(error, attempt), signal);
    }
  }

  throw new ProviderAdapterError({
    code: 'UPSTREAM_UNAVAILABLE',
    message: 'The provider request could not be completed.',
    retryable: true,
  });
}

export function parseRetryAfterMs(value: string | null) {
  if (!value) return null;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1_000, MAX_RETRY_DELAY_MS);
  }

  const retryAt = new Date(value).getTime();
  if (Number.isNaN(retryAt)) return null;

  return Math.min(
    Math.max(retryAt - Date.now(), 0),
    MAX_RETRY_DELAY_MS,
  );
}
