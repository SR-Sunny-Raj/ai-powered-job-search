import 'server-only';

import {
  PortalProvider,
  type PortalProvider as PortalProviderValue,
} from '@/app/generated/prisma/enums';
import { ashbyJobProvider } from '@/features/job-search/providers/ashby';
import { customJobProvider } from '@/features/job-search/providers/custom';
import { eightfoldJobProvider } from '@/features/job-search/providers/eightfold';
import { greenhouseJobProvider } from '@/features/job-search/providers/greenhouse';
import { leverJobProvider } from '@/features/job-search/providers/lever';
import { oracleJobProvider } from '@/features/job-search/providers/oracle';
import { recruiteeJobProvider } from '@/features/job-search/providers/recruitee';
import { smartRecruitersJobProvider } from '@/features/job-search/providers/smartrecruiters';
import { structuredWebJobProvider } from '@/features/job-search/providers/structured-web';
import { teamtailorJobProvider } from '@/features/job-search/providers/teamtailor';
import { workableJobProvider } from '@/features/job-search/providers/workable';
import { workdayJobProvider } from '@/features/job-search/providers/workday';
import {
  ProviderAdapterError,
  type JobProviderAdapter,
} from '@/features/job-search/providers/types';

const adapters = new Map<PortalProviderValue, JobProviderAdapter>([
  [PortalProvider.ASHBY, ashbyJobProvider],
  [PortalProvider.GREENHOUSE, greenhouseJobProvider],
  [PortalProvider.EIGHTFOLD, eightfoldJobProvider],
  [PortalProvider.LEVER, leverJobProvider],
  [PortalProvider.ORACLE, oracleJobProvider],
  [PortalProvider.RECRUITEE, recruiteeJobProvider],
  [PortalProvider.SMARTRECRUITERS, smartRecruitersJobProvider],
  [PortalProvider.STRUCTURED_WEB, structuredWebJobProvider],
  [PortalProvider.TEAMTAILOR, teamtailorJobProvider],
  [PortalProvider.WORKDAY, workdayJobProvider],
  [PortalProvider.WORKABLE, workableJobProvider],
  [PortalProvider.CUSTOM, customJobProvider],
]);

export function hasJobProviderAdapter(provider: PortalProviderValue) {
  return adapters.has(provider);
}

export function getJobProviderAdapter(
  provider: PortalProviderValue,
): JobProviderAdapter {
  const adapter = adapters.get(provider);

  if (!adapter) {
    throw new ProviderAdapterError({
      code: 'UNSUPPORTED_PROVIDER',
      message: `${provider} job searches are not supported yet.`,
      retryable: false,
    });
  }

  return adapter;
}
