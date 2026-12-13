import { ProviderAdapterError } from '@/features/job-search/providers/types';
import {
  parseRetryAfterMs,
  retryProviderOperation,
} from './provider-retry';

type ProviderRequestInput = {
  providerName: string;
  url: string;
  signal: AbortSignal;
  init?: RequestInit;
};

async function requestProviderResponseOnce({
  providerName,
  url,
  signal,
  init,
}: ProviderRequestInput) {
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...init?.headers,
      },
      cache: 'no-store',
      signal,
    });
  } catch (error) {
    if (signal.aborted) {
      throw new ProviderAdapterError({
        code: 'REQUEST_ABORTED',
        message: `The ${providerName} request was cancelled or timed out.`,
        retryable: true,
      });
    }

    console.error(`${providerName} request failed:`, error);

    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `${providerName} could not be reached.`,
      retryable: true,
    });
  }

  if (response.status === 404) {
    throw new ProviderAdapterError({
      code: 'PROVIDER_NOT_FOUND',
      message: `The configured ${providerName} career site was not found.`,
      retryable: false,
      status: response.status,
    });
  }

  if (response.status === 429) {
    throw new ProviderAdapterError({
      code: 'RATE_LIMITED',
      message: `${providerName} temporarily rate-limited this request.`,
      retryable: true,
      status: response.status,
      retryAfterMs: parseRetryAfterMs(
        response.headers.get('retry-after'),
      ),
    });
  }

  if (!response.ok) {
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: `${providerName} returned HTTP ${response.status}.`,
      retryable: response.status >= 500,
      status: response.status,
    });
  }

  return response;
}

function requestProviderResponse(input: ProviderRequestInput) {
  return retryProviderOperation({
    operation: () => requestProviderResponseOnce(input),
    signal: input.signal,
  });
}

export async function requestProviderJson(input: ProviderRequestInput) {
  const response = await requestProviderResponse(input);

  try {
    return (await response.json()) as unknown;
  } catch (error) {
    console.error(`${input.providerName} response parsing failed:`, error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `${input.providerName} returned invalid JSON.`,
      retryable: false,
      status: response.status,
    });
  }
}

export async function requestProviderText(input: ProviderRequestInput) {
  const response = await requestProviderResponse(input);

  try {
    return await response.text();
  } catch (error) {
    console.error(`${input.providerName} response parsing failed:`, error);

    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `${input.providerName} returned invalid text.`,
      retryable: false,
      status: response.status,
    });
  }
}

export function requireSecureProviderUrl(
  value: string,
  providerName: string,
) {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `${providerName} returned an invalid application URL.`,
      retryable: false,
    });
  }

  if (url.protocol !== 'https:') {
    throw new ProviderAdapterError({
      code: 'INVALID_RESPONSE',
      message: `${providerName} returned a non-HTTPS application URL.`,
      retryable: false,
    });
  }

  return url.toString();
}
