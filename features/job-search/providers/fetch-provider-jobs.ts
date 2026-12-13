import { PortalProvider } from '@/app/generated/prisma/enums';
import { retryProviderOperation } from './provider-retry';
import type {
  FetchProviderJobsInput,
  JobProviderAdapter,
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
