import type {
  EmploymentType,
  PortalProvider,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';

export type NormalizedProviderJob = {
  sourceJobId: string;
  title: string;
  companyName: string;
  department: string | null;
  descriptionText: string | null;
  locationText: string | null;
  countryCode: string | null;
  cities: string[];
  workMode: WorkMode | null;
  employmentType: EmploymentType | null;
  seniorityLevel: SeniorityLevel | null;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  skills: string[];
  applicationUrl: string;
  publishedAt: Date | null;
};

export type FetchProviderJobsInput = {
  providerKey: string;
  companyName: string;
  signal: AbortSignal;
};

export type EnrichProviderJobsInput = FetchProviderJobsInput & {
  jobs: NormalizedProviderJob[];
};

export type ProviderSnapshotType = 'FULL' | 'PARTIAL';

export type ProviderFetchResult = {
  jobs: NormalizedProviderJob[];
  snapshotType: ProviderSnapshotType;
};

export type JobProviderAdapter = {
  provider: PortalProvider;
  fetchJobs: (input: FetchProviderJobsInput) => Promise<ProviderFetchResult>;
  enrichJobs?: (
    input: EnrichProviderJobsInput,
  ) => Promise<NormalizedProviderJob[]>;
};

export type ProviderErrorCode =
  | 'INVALID_CONFIGURATION'
  | 'PROVIDER_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'UPSTREAM_UNAVAILABLE'
  | 'INVALID_RESPONSE'
  | 'REQUEST_ABORTED'
  | 'UNSUPPORTED_PROVIDER';

export class ProviderAdapterError extends Error {
  readonly code: ProviderErrorCode;
  readonly retryable: boolean;
  readonly status: number | null;
  readonly retryAfterMs: number | null;

  constructor({
    code,
    message,
    retryable,
    status = null,
    retryAfterMs = null,
  }: {
    code: ProviderErrorCode;
    message: string;
    retryable: boolean;
    status?: number | null;
    retryAfterMs?: number | null;
  }) {
    super(message);

    this.name = 'ProviderAdapterError';
    this.code = code;
    this.retryable = retryable;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}
