import 'server-only';

import {
  PortalProvider,
  type PortalProvider as PortalProviderValue,
} from '@/app/generated/prisma/enums';
import { ashbyJobProvider } from '@/features/job-search/providers/ashby';
import { bambooHrJobProvider } from '@/features/job-search/providers/bamboohr';
import { breezyJobProvider } from '@/features/job-search/providers/breezy';
import { comeetJobProvider } from '@/features/job-search/providers/comeet';
import { customJobProvider } from '@/features/job-search/providers/custom';
import { doverJobProvider } from '@/features/job-search/providers/dover';
import { eightfoldJobProvider } from '@/features/job-search/providers/eightfold';
import { greenhouseJobProvider } from '@/features/job-search/providers/greenhouse';
import { jazzHrJobProvider } from '@/features/job-search/providers/jazzhr';
import { jobviteJobProvider } from '@/features/job-search/providers/jobvite';
import { leverJobProvider } from '@/features/job-search/providers/lever';
import { manatalJobProvider } from '@/features/job-search/providers/manatal';
import { oracleJobProvider } from '@/features/job-search/providers/oracle';
import { personioJobProvider } from '@/features/job-search/providers/personio';
import { pinpointJobProvider } from '@/features/job-search/providers/pinpoint';
import { recruiteeJobProvider } from '@/features/job-search/providers/recruitee';
import { ripplingJobProvider } from '@/features/job-search/providers/rippling';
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
  [PortalProvider.BAMBOOHR, bambooHrJobProvider],
  [PortalProvider.BREEZY, breezyJobProvider],
  [PortalProvider.COMEET, comeetJobProvider],
  [PortalProvider.DOVER, doverJobProvider],
  [PortalProvider.GREENHOUSE, greenhouseJobProvider],
  [PortalProvider.EIGHTFOLD, eightfoldJobProvider],
  [PortalProvider.JAZZHR, jazzHrJobProvider],
  [PortalProvider.JOBVITE, jobviteJobProvider],
  [PortalProvider.LEVER, leverJobProvider],
  [PortalProvider.MANATAL, manatalJobProvider],
  [PortalProvider.ORACLE, oracleJobProvider],
  [PortalProvider.PERSONIO, personioJobProvider],
  [PortalProvider.PINPOINT, pinpointJobProvider],
  [PortalProvider.RECRUITEE, recruiteeJobProvider],
  [PortalProvider.RIPPLING, ripplingJobProvider],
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
