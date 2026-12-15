import { PortalProvider } from '@/app/generated/prisma/enums';
import { retryProviderOperation } from './provider-retry';
import { structuredWebJobProvider } from './structured-web';
import {
  ProviderAdapterError,
  type FetchProviderJobsInput,
  type JobProviderAdapter,
  type ProviderFetchResult,
} from './types';

const REQUEST_LEVEL_RETRY_PROVIDERS = new Set<PortalProvider>([
  PortalProvider.ASHBY,
  PortalProvider.RECRUITEE,
  PortalProvider.TEAMTAILOR,
  PortalProvider.WORKABLE,
  PortalProvider.WORKDAY,
]);

export function fetchProviderJobsWithRetry(
  adapter: JobProviderAdapter,
  input: FetchProviderJobsInput,
) {
  return retryProviderOperation({
    operation: () => adapter.fetchJobs(input),
    signal: input.signal,
    maxAttempts: REQUEST_LEVEL_RETRY_PROVIDERS.has(adapter.provider)
      ? 1
      : 2,
  });
}

function isHttpsUrl(value: string | undefined): value is string {
  if (!value) {
    return false;
  }

  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function fetchProviderJobsWithFallback(
  adapter: JobProviderAdapter,
  input: FetchProviderJobsInput & {
    fallbackUrl?: string;
    fallbackAdapter?: JobProviderAdapter;
  },
): Promise<{
  result: ProviderFetchResult;
  usedFallback: boolean;
}> {
  try {
    const result = await fetchProviderJobsWithRetry(adapter, input);

    return {
      result,
      usedFallback: false,
    };
  } catch (error) {
    const canTryStructuredFallback =
      adapter.provider !== PortalProvider.STRUCTURED_WEB &&
      !input.signal.aborted &&
      isHttpsUrl(input.fallbackUrl) &&
      (!(error instanceof ProviderAdapterError) ||
        (error.code !== 'REQUEST_ABORTED' &&
          error.code !== 'INVALID_CONFIGURATION'));

    if (!canTryStructuredFallback) {
      throw error;
    }

    try {
      const fallbackAdapter = input.fallbackAdapter ?? structuredWebJobProvider;
      const fallbackResult = await fallbackAdapter.fetchJobs({
        providerKey: input.fallbackUrl!,
        companyName: input.companyName,
        signal: input.signal,
      });

      return {
        result: fallbackResult,
        usedFallback: true,
      };
    } catch {
      throw error;
    }
  }
}
