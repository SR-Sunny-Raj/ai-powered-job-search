import { describe, expect, it } from 'vitest';
import {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '../../../app/generated/prisma/enums';
import type { NormalizedProviderJob } from '../providers/types';
import {
  matchJobToPreferences,
  type JobPreferenceSnapshot,
} from './match-job-to-preferences';

const baseJob: NormalizedProviderJob = {
  sourceJobId: 'job-1',
  title: 'Senior Software Engineer',
  companyName: 'Example Company',
  department: 'Engineering',
  descriptionText:
    'Build distributed systems using TypeScript, React, and cloud services.',
  locationText: 'New York, United States',
  countryCode: 'US',
  cities: ['New York'],
  workMode: WorkMode.HYBRID,
  employmentType: EmploymentType.FULL_TIME,
  seniorityLevel: SeniorityLevel.SENIOR_LEVEL,
  minExperienceYears: 4,
  maxExperienceYears: 7,
  skills: ['TypeScript', 'React'],
  applicationUrl: 'https://example.com/jobs/job-1',
  publishedAt: new Date('2026-12-01T00:00:00.000Z'),
};

const basePreferences: JobPreferenceSnapshot = {
  jobTitles: ['Software Engineer'],
  keywords: ['distributed systems'],
  skills: ['TypeScript'],
  countryCode: 'US',
  cities: ['New York'],
  workModes: [WorkMode.HYBRID],
  minExperienceYears: 3,
  maxExperienceYears: 8,
  employmentTypes: [EmploymentType.FULL_TIME],
  seniorityLevels: [SeniorityLevel.SENIOR_LEVEL],
};

function createJob(
  overrides: Partial<NormalizedProviderJob> = {},
): NormalizedProviderJob {
  return {
    ...baseJob,
    ...overrides,
  };
}

function createPreferences(
  overrides: Partial<JobPreferenceSnapshot> = {},
): JobPreferenceSnapshot {
  return {
    ...basePreferences,
    ...overrides,
  };
}

describe('matchJobToPreferences', () => {
  it('returns a strong match when all configured preferences align', () => {
    const result = matchJobToPreferences(baseJob, basePreferences);

    expect(result.matches).toBe(true);
    expect(result.score).toBe(100);
    expect(result.rejectedBy).toEqual([]);
    expect(result.reasons).toContain('Title aligns with "Software Engineer".');
    expect(result.reasons).toContain('Location aligns with your preferences.');
    expect(result.reasons).toContain('Work mode matches your preferences.');
  });

  it('rejects a known work-mode conflict', () => {
    const result = matchJobToPreferences(
      createJob({
        workMode: WorkMode.ONSITE,
      }),
      createPreferences({
        workModes: [WorkMode.REMOTE],
      }),
    );

    expect(result.matches).toBe(false);
    expect(result.rejectedBy).toContain('The job uses a different work mode.');
  });

  it('does not reject unknown provider fields', () => {
    const result = matchJobToPreferences(
      createJob({
        locationText: null,
        countryCode: null,
        cities: [],
        workMode: null,
        employmentType: null,
        seniorityLevel: null,
        minExperienceYears: null,
        maxExperienceYears: null,
      }),
      basePreferences,
    );

    expect(result.matches).toBe(true);
    expect(result.score).toBe(100);
    expect(result.rejectedBy).toEqual([]);
  });

  it('rejects a job without any configured textual relevance', () => {
    const result = matchJobToPreferences(
      createJob({
        title: 'Financial Accountant',
        department: 'Finance',
        descriptionText: 'Prepare budgets and monthly financial reports.',
        skills: ['Accounting'],
      }),
      basePreferences,
    );

    expect(result.matches).toBe(false);
    expect(result.rejectedBy).toContain(
      'The job does not match any preferred title, keyword, or skill.',
    );
  });

  it('rejects a non-overlapping experience range', () => {
    const result = matchJobToPreferences(
      createJob({
        minExperienceYears: 5,
        maxExperienceYears: 8,
      }),
      createPreferences({
        minExperienceYears: 0,
        maxExperienceYears: 2,
      }),
    );

    expect(result.matches).toBe(false);
    expect(result.rejectedBy).toContain(
      'The required experience range does not match.',
    );
  });

  it('rejects a known city conflict', () => {
    const result = matchJobToPreferences(
      createJob({
        locationText: 'Austin, United States',
        cities: ['Austin'],
      }),
      basePreferences,
    );

    expect(result.matches).toBe(false);
    expect(result.rejectedBy).toContain(
      'The job is outside the selected cities.',
    );
  });

  it('rejects matching when no preferences are configured', () => {
    const result = matchJobToPreferences(
      baseJob,
      createPreferences({
        jobTitles: [],
        keywords: [],
        skills: [],
        countryCode: null,
        cities: [],
        workModes: [],
        minExperienceYears: null,
        maxExperienceYears: null,
        employmentTypes: [],
        seniorityLevels: [],
      }),
    );

    expect(result).toEqual({
      matches: false,
      score: 0,
      reasons: [],
      rejectedBy: ['No job preferences are configured.'],
    });
  });

  it('rejects jobs from another country inferred from locationText when countryCode is null', () => {
    const result = matchJobToPreferences(
      createJob({
        countryCode: null,
        locationText: 'San Francisco, CA, United States',
        cities: [],
      }),
      createPreferences({
        countryCode: 'IN',
        cities: [],
      }),
    );

    expect(result.matches).toBe(false);
    expect(result.rejectedBy).toContain('The job is in a different country.');
  });

  it('allows jobs when no country can be found in countryCode or locationText', () => {
    const result = matchJobToPreferences(
      createJob({
        countryCode: null,
        locationText: 'Remote',
        cities: [],
      }),
      createPreferences({
        countryCode: 'IN',
        cities: [],
      }),
    );

    expect(result.matches).toBe(true);
    expect(result.rejectedBy).toEqual([]);
  });
});
