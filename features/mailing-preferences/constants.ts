export type MailingDigestFrequency = 'DAILY' | 'WEEKLY';

export type MailingPreferencesInput = {
  enabled: boolean;
  frequency: MailingDigestFrequency;
  minMatchScore: number;
  maxJobsPerDigest: number;
};

export const DEFAULT_MAILING_PREFERENCES: MailingPreferencesInput = {
  enabled: true,
  frequency: 'DAILY',
  minMatchScore: 50,
  maxJobsPerDigest: 10,
};

export const MIN_MATCH_SCORE_RANGE = {
  min: 35,
  max: 95,
} as const;

export const MAX_JOBS_PER_DIGEST_RANGE = {
  min: 1,
  max: 20,
} as const;
