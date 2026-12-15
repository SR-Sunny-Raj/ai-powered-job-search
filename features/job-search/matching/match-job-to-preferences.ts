import type {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import type { NormalizedProviderJob } from '@/features/job-search/providers/types';

export const MINIMUM_JOB_MATCH_SCORE = 35;
export const NO_TEXT_MATCH_REJECTION =
  'The job does not match any preferred title, keyword, or skill.';

export type JobPreferenceSnapshot = {
  jobTitles: string[];
  keywords: string[];
  skills: string[];
  countryCode: string | null;
  cities: string[];
  workModes: WorkMode[];
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  employmentTypes: EmploymentType[];
  seniorityLevels: SeniorityLevel[];
};

export type JobMatchResult = {
  matches: boolean;
  score: number;
  reasons: string[];
  rejectedBy: string[];
};

type WeightedSignal = {
  weight: number;
  ratio: number;
  reason: string | null;
};

const TITLE_WEIGHT = 30;
const KEYWORD_WEIGHT = 15;
const SKILL_WEIGHT = 20;
const LOCATION_WEIGHT = 10;
const WORK_MODE_WEIGHT = 8;
const EMPLOYMENT_TYPE_WEIGHT = 6;
const SENIORITY_WEIGHT = 6;
const EXPERIENCE_WEIGHT = 5;

function normalizeText(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .trim();
}

function normalizeValues(values: string[]) {
  return values.map(normalizeText).filter(Boolean);
}

function containsTerm(normalizedText: string, value: string) {
  const normalizedTerm = normalizeText(value);

  if (!normalizedTerm) {
    return false;
  }

  return ` ${normalizedText} `.includes(` ${normalizedTerm} `);
}

function getMatchedTerms(values: string[], normalizedText: string) {
  return values.filter((value) => containsTerm(normalizedText, value));
}

function getTitleSignal(jobTitle: string, preferredTitles: string[]) {
  const normalizedJobTitle = normalizeText(jobTitle);
  const jobTokens = new Set(normalizedJobTitle.split(' ').filter(Boolean));

  let bestRatio = 0;
  let bestTitle: string | null = null;

  for (const preferredTitle of preferredTitles) {
    const normalizedPreferredTitle = normalizeText(preferredTitle);

    if (!normalizedPreferredTitle) {
      continue;
    }

    if (containsTerm(normalizedJobTitle, normalizedPreferredTitle)) {
      return {
        ratio: 1,
        matchedTitle: preferredTitle,
      };
    }

    const preferredTokens = normalizedPreferredTitle.split(' ').filter(Boolean);

    if (preferredTokens.length === 0) {
      continue;
    }

    const matchedTokenCount = preferredTokens.filter((token) =>
      jobTokens.has(token),
    ).length;

    const overlapRatio = matchedTokenCount / preferredTokens.length;
    const adjustedRatio = overlapRatio >= 0.5 ? overlapRatio * 0.8 : 0;

    if (adjustedRatio > bestRatio) {
      bestRatio = adjustedRatio;
      bestTitle = preferredTitle;
    }
  }

  return {
    ratio: bestRatio,
    matchedTitle: bestRatio > 0 ? bestTitle : null,
  };
}

function addSignal(
  signals: WeightedSignal[],
  weight: number,
  ratio: number,
  reason: string | null,
) {
  signals.push({
    weight,
    ratio: Math.max(0, Math.min(1, ratio)),
    reason,
  });
}

function rangesOverlap(
  firstMinimum: number | null,
  firstMaximum: number | null,
  secondMinimum: number | null,
  secondMaximum: number | null,
) {
  const normalizedFirstMinimum = firstMinimum ?? 0;
  const normalizedFirstMaximum = firstMaximum ?? Number.POSITIVE_INFINITY;
  const normalizedSecondMinimum = secondMinimum ?? 0;
  const normalizedSecondMaximum = secondMaximum ?? Number.POSITIVE_INFINITY;

  return (
    normalizedFirstMinimum <= normalizedSecondMaximum &&
    normalizedSecondMinimum <= normalizedFirstMaximum
  );
}

function hasConfiguredPreferences(preferences: JobPreferenceSnapshot) {
  return (
    preferences.jobTitles.length > 0 ||
    preferences.keywords.length > 0 ||
    preferences.skills.length > 0 ||
    preferences.countryCode !== null ||
    preferences.cities.length > 0 ||
    preferences.workModes.length > 0 ||
    preferences.minExperienceYears !== null ||
    preferences.maxExperienceYears !== null ||
    preferences.employmentTypes.length > 0 ||
    preferences.seniorityLevels.length > 0
  );
}

export function matchJobToPreferences(
  job: NormalizedProviderJob,
  preferences: JobPreferenceSnapshot,
  minimumScore = MINIMUM_JOB_MATCH_SCORE,
): JobMatchResult {
  const rejectedBy: string[] = [];
  const signals: WeightedSignal[] = [];

  if (!hasConfiguredPreferences(preferences)) {
    return {
      matches: false,
      score: 0,
      reasons: [],
      rejectedBy: ['No job preferences are configured.'],
    };
  }

  const normalizedCountryCode =
    preferences.countryCode?.trim().toUpperCase() ?? null;
  const normalizedJobCountryCode =
    job.countryCode?.trim().toUpperCase() ?? null;

  if (
    normalizedCountryCode &&
    normalizedJobCountryCode &&
    normalizedCountryCode !== normalizedJobCountryCode
  ) {
    rejectedBy.push('The job is in a different country.');
  }

  const preferredCities = normalizeValues(preferences.cities);
  const jobCities = normalizeValues(job.cities);
  const normalizedLocationText = normalizeText(job.locationText ?? '');
  const hasJobLocationData =
    jobCities.length > 0 || Boolean(job.locationText?.trim());
  const matchesPreferredCity = preferredCities.some(
    (city) =>
      jobCities.includes(city) || containsTerm(normalizedLocationText, city),
  );

  if (
    preferredCities.length > 0 &&
    hasJobLocationData &&
    !matchesPreferredCity
  ) {
    rejectedBy.push('The job is outside the selected cities.');
  }

  if (
    preferences.workModes.length > 0 &&
    job.workMode &&
    !preferences.workModes.includes(job.workMode)
  ) {
    rejectedBy.push('The job uses a different work mode.');
  }

  if (
    preferences.employmentTypes.length > 0 &&
    job.employmentType &&
    !preferences.employmentTypes.includes(job.employmentType)
  ) {
    rejectedBy.push('The employment type does not match.');
  }

  if (
    preferences.seniorityLevels.length > 0 &&
    job.seniorityLevel &&
    !preferences.seniorityLevels.includes(job.seniorityLevel)
  ) {
    rejectedBy.push('The seniority level does not match.');
  }

  const hasPreferredExperienceRange =
    preferences.minExperienceYears !== null ||
    preferences.maxExperienceYears !== null;
  const hasJobExperienceRange =
    job.minExperienceYears !== null || job.maxExperienceYears !== null;

  if (
    hasPreferredExperienceRange &&
    hasJobExperienceRange &&
    !rangesOverlap(
      preferences.minExperienceYears,
      preferences.maxExperienceYears,
      job.minExperienceYears,
      job.maxExperienceYears,
    )
  ) {
    rejectedBy.push('The required experience range does not match.');
  }

  const normalizedSearchableText = normalizeText(
    [
      job.title,
      job.department,
      job.descriptionText,
      job.locationText,
      ...job.skills,
    ]
      .filter((value): value is string => Boolean(value))
      .join(' '),
  );

  const titleSignal =
    preferences.jobTitles.length > 0
      ? getTitleSignal(job.title, preferences.jobTitles)
      : null;

  if (titleSignal) {
    addSignal(
      signals,
      TITLE_WEIGHT,
      titleSignal.ratio,
      titleSignal.matchedTitle
        ? `Title aligns with "${titleSignal.matchedTitle}".`
        : null,
    );
  }

  const matchedKeywords = getMatchedTerms(
    preferences.keywords,
    normalizedSearchableText,
  );

  if (preferences.keywords.length > 0) {
    addSignal(
      signals,
      KEYWORD_WEIGHT,
      matchedKeywords.length / preferences.keywords.length,
      matchedKeywords.length > 0
        ? `Matches ${matchedKeywords.length} preferred ${
            matchedKeywords.length === 1 ? 'keyword' : 'keywords'
          }.`
        : null,
    );
  }

  const matchedSkills = getMatchedTerms(
    preferences.skills,
    normalizedSearchableText,
  );

  if (preferences.skills.length > 0) {
    addSignal(
      signals,
      SKILL_WEIGHT,
      matchedSkills.length / preferences.skills.length,
      matchedSkills.length > 0
        ? `Matches ${matchedSkills.length} preferred ${
            matchedSkills.length === 1 ? 'skill' : 'skills'
          }.`
        : null,
    );
  }

  const hasTextPreferences =
    preferences.jobTitles.length > 0 ||
    preferences.keywords.length > 0 ||
    preferences.skills.length > 0;

  const hasTextMatch =
    (titleSignal?.ratio ?? 0) > 0 ||
    matchedKeywords.length > 0 ||
    matchedSkills.length > 0;

  if (hasTextPreferences && !hasTextMatch) {
    rejectedBy.push(NO_TEXT_MATCH_REJECTION);
  }

  const locationRatios: number[] = [];

  if (normalizedCountryCode && normalizedJobCountryCode) {
    locationRatios.push(
      normalizedCountryCode === normalizedJobCountryCode ? 1 : 0,
    );
  }

  if (
    preferredCities.length > 0 &&
    hasJobLocationData
  ) {
    locationRatios.push(matchesPreferredCity ? 1 : 0);
  }

  if (locationRatios.length > 0) {
    const locationRatio =
      locationRatios.reduce((total, ratio) => total + ratio, 0) /
      locationRatios.length;

    addSignal(
      signals,
      LOCATION_WEIGHT,
      locationRatio,
      locationRatio > 0 ? 'Location aligns with your preferences.' : null,
    );
  }

  if (preferences.workModes.length > 0 && job.workMode) {
    const matchesWorkMode = preferences.workModes.includes(job.workMode);

    addSignal(
      signals,
      WORK_MODE_WEIGHT,
      matchesWorkMode ? 1 : 0,
      matchesWorkMode ? 'Work mode matches your preferences.' : null,
    );
  }

  if (preferences.employmentTypes.length > 0 && job.employmentType) {
    const matchesEmploymentType = preferences.employmentTypes.includes(
      job.employmentType,
    );

    addSignal(
      signals,
      EMPLOYMENT_TYPE_WEIGHT,
      matchesEmploymentType ? 1 : 0,
      matchesEmploymentType ? 'Employment type matches.' : null,
    );
  }

  if (preferences.seniorityLevels.length > 0 && job.seniorityLevel) {
    const matchesSeniority = preferences.seniorityLevels.includes(
      job.seniorityLevel,
    );

    addSignal(
      signals,
      SENIORITY_WEIGHT,
      matchesSeniority ? 1 : 0,
      matchesSeniority ? 'Seniority level matches.' : null,
    );
  }

  if (hasPreferredExperienceRange && hasJobExperienceRange) {
    const matchesExperience = rangesOverlap(
      preferences.minExperienceYears,
      preferences.maxExperienceYears,
      job.minExperienceYears,
      job.maxExperienceYears,
    );

    addSignal(
      signals,
      EXPERIENCE_WEIGHT,
      matchesExperience ? 1 : 0,
      matchesExperience ? 'Experience range overlaps.' : null,
    );
  }

  const availableWeight = signals.reduce(
    (total, signal) => total + signal.weight,
    0,
  );
  const earnedWeight = signals.reduce(
    (total, signal) => total + signal.weight * signal.ratio,
    0,
  );

  const score =
    availableWeight > 0
      ? Math.round((earnedWeight / availableWeight) * 100)
      : 0;

  return {
    matches: rejectedBy.length === 0 && score >= minimumScore,
    score,
    reasons: signals
      .map((signal) => signal.reason)
      .filter((reason): reason is string => Boolean(reason)),
    rejectedBy,
  };
}
