'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { auth } from '@/lib/auth/auth';
import { hasSearchTextFilters } from '@/features/job-search/matching/has-configured-preferences';
import { prisma } from '@/lib/db/prisma';
import {
  getValidCityValues,
  hasTechHubCoverage,
  isValidCountryCode,
} from '@/lib/locations/server';

type EnumValue<T extends Record<string, string>> = T[keyof T];

type WorkModeValue = EnumValue<typeof WorkMode>;
type EmploymentTypeValue = EnumValue<typeof EmploymentType>;
type SeniorityLevelValue = EnumValue<typeof SeniorityLevel>;

export type JobPreferencesInput = {
  jobTitles: string[];
  keywords: string[];
  skills: string[];
  countryCode: string | null;
  cities: string[];
  workModes: WorkModeValue[];
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  employmentTypes: EmploymentTypeValue[];
  seniorityLevels: SeniorityLevelValue[];
};

export type JobPreferencesActionResult =
  | {
      ok: true;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

type NormalizedListResult =
  | {
      ok: true;
      values: string[];
    }
  | {
      ok: false;
      message: string;
    };

type NormalizedEnumListResult<T extends string> =
  | {
      ok: true;
      values: T[];
    }
  | {
      ok: false;
      message: string;
    };

type NormalizedExperienceResult =
  | {
      ok: true;
      value: number | null;
    }
  | {
      ok: false;
      message: string;
    };

const MAX_VALUES_PER_FIELD = 20;
const MAX_VALUE_LENGTH = 80;
const MAX_EXPERIENCE_YEARS = 50;

const allowedEmploymentTypes = new Set<EmploymentTypeValue>(
  Object.values(EmploymentType),
);

const allowedSeniorityLevels = new Set<SeniorityLevelValue>(
  Object.values(SeniorityLevel),
);

const allowedWorkModes = new Set<WorkModeValue>(Object.values(WorkMode));

function normalizeList(
  value: unknown,
  fieldLabel: string,
  maxItems = MAX_VALUES_PER_FIELD,
): NormalizedListResult {
  if (!Array.isArray(value)) {
    return {
      ok: false,
      message: `${fieldLabel} must be submitted as a list.`,
    };
  }

  if (value.some((item) => typeof item !== 'string')) {
    return {
      ok: false,
      message: `${fieldLabel} contains an invalid value.`,
    };
  }

  const normalizedValues = value.map((item) => item.trim()).filter(Boolean);

  const uniqueValues = Array.from(
    new Map(
      normalizedValues.map((item) => [item.toLowerCase(), item]),
    ).values(),
  );

  if (uniqueValues.length > maxItems) {
    return {
      ok: false,
      message: `${fieldLabel} can contain at most ${maxItems} values.`,
    };
  }

  const oversizedValue = uniqueValues.find(
    (item) => item.length > MAX_VALUE_LENGTH,
  );

  if (oversizedValue) {
    return {
      ok: false,
      message: `Each ${fieldLabel.toLowerCase()} value must be ${MAX_VALUE_LENGTH} characters or fewer.`,
    };
  }

  return {
    ok: true,
    values: uniqueValues,
  };
}

function normalizeEnumList<T extends string>(
  value: unknown,
  allowedValues: ReadonlySet<T>,
  fieldLabel: string,
  maxItems?: number,
): NormalizedEnumListResult<T> {
  if (!Array.isArray(value)) {
    return {
      ok: false,
      message: `${fieldLabel} must be submitted as a list.`,
    };
  }

  if (value.some((item) => typeof item !== 'string')) {
    return {
      ok: false,
      message: `${fieldLabel} contains an invalid value.`,
    };
  }

  const stringValues = value as string[];

  const hasInvalidValue = stringValues.some(
    (item) => !allowedValues.has(item as T),
  );

  if (hasInvalidValue) {
    return {
      ok: false,
      message: `Select only supported ${fieldLabel.toLowerCase()}.`,
    };
  }

  const uniqueValues = Array.from(new Set(stringValues)) as T[];

  if (typeof maxItems === 'number' && uniqueValues.length > maxItems) {
    return {
      ok: false,
      message: `${fieldLabel} can contain at most ${maxItems} values.`,
    };
  }

  return {
    ok: true,
    values: uniqueValues,
  };
}

function normalizeExperienceYears(
  value: unknown,
  fieldLabel: string,
): NormalizedExperienceResult {
  if (value === null || typeof value === 'undefined') {
    return {
      ok: true,
      value: null,
    };
  }

  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_EXPERIENCE_YEARS
  ) {
    return {
      ok: false,
      message: `${fieldLabel} must be a whole number between 0 and ${MAX_EXPERIENCE_YEARS}.`,
    };
  }

  return {
    ok: true,
    value,
  };
}

function refreshJobPreferenceViews() {
  revalidatePath('/dashboard');
  revalidatePath('/job-preferences');
}

export async function saveJobPreferences(
  input: JobPreferencesInput,
): Promise<JobPreferencesActionResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to save job preferences.',
    };
  }

  const jobTitles = normalizeList(input.jobTitles, 'Job titles');
  if (!jobTitles.ok) {
    return jobTitles;
  }

  const keywords = normalizeList(input.keywords, 'Keywords');
  if (!keywords.ok) {
    return keywords;
  }

  const skills = normalizeList(input.skills, 'Skills');
  if (!skills.ok) {
    return skills;
  }

  if (input.countryCode !== null && typeof input.countryCode !== 'string') {
    return {
      ok: false,
      message: 'Select a valid country.',
    };
  }

  const countryCode = input.countryCode?.trim().toUpperCase() || null;

  if (
    countryCode &&
    (!isValidCountryCode(countryCode) || !hasTechHubCoverage(countryCode))
  ) {
    return {
      ok: false,
      message: 'Select a supported country.',
    };
  }

  const cities = normalizeList(input.cities, 'Cities', 10);
  if (!cities.ok) {
    return cities;
  }

  if (!countryCode && cities.values.length > 0) {
    return {
      ok: false,
      message: 'Select a country before choosing cities.',
    };
  }

  if (countryCode) {
    const validCities = getValidCityValues(countryCode);
    const hasInvalidCity = cities.values.some((city) => !validCities.has(city));

    if (hasInvalidCity) {
      return {
        ok: false,
        message: 'Select only cities from the chosen country.',
      };
    }
  }

  const workModes = normalizeEnumList(
    input.workModes,
    allowedWorkModes,
    'Work modes',
  );

  if (!workModes.ok) {
    return workModes;
  }

  const employmentTypes = normalizeEnumList(
    input.employmentTypes,
    allowedEmploymentTypes,
    'Employment types',
    3,
  );

  if (!employmentTypes.ok) {
    return employmentTypes;
  }

  const seniorityLevels = normalizeEnumList(
    input.seniorityLevels,
    allowedSeniorityLevels,
    'Seniority levels',
    3,
  );

  if (!seniorityLevels.ok) {
    return seniorityLevels;
  }

  const minExperienceYears = normalizeExperienceYears(
    input.minExperienceYears,
    'Minimum experience',
  );

  if (!minExperienceYears.ok) {
    return minExperienceYears;
  }

  const maxExperienceYears = normalizeExperienceYears(
    input.maxExperienceYears,
    'Maximum experience',
  );

  if (!maxExperienceYears.ok) {
    return maxExperienceYears;
  }

  if (
    minExperienceYears.value !== null &&
    maxExperienceYears.value !== null &&
    minExperienceYears.value > maxExperienceYears.value
  ) {
    return {
      ok: false,
      message: 'Minimum experience cannot be greater than maximum experience.',
    };
  }

  const candidatePreferences = {
    jobTitles: jobTitles.values,
    keywords: keywords.values,
    skills: skills.values,
    countryCode,
    cities: cities.values,
    workModes: workModes.values,
    minExperienceYears: minExperienceYears.value,
    maxExperienceYears: maxExperienceYears.value,
    employmentTypes: employmentTypes.values,
    seniorityLevels: seniorityLevels.values,
  };

  if (!hasSearchTextFilters(candidatePreferences)) {
    return {
      ok: false,
      message:
        'Add at least one job title, keyword, or skill before saving.',
    };
  }

  try {
    await prisma.jobPreference.upsert({
      where: {
        userId: session.user.id,
      },
      create: {
        userId: session.user.id,
        jobTitles: jobTitles.values,
        keywords: keywords.values,
        skills: skills.values,
        countryCode,
        cities: cities.values,
        workModes: workModes.values,
        minExperienceYears: minExperienceYears.value,
        maxExperienceYears: maxExperienceYears.value,
        employmentTypes: employmentTypes.values,
        seniorityLevels: seniorityLevels.values,
      },
      update: {
        jobTitles: jobTitles.values,
        keywords: keywords.values,
        skills: skills.values,
        countryCode,
        cities: cities.values,
        workModes: workModes.values,
        minExperienceYears: minExperienceYears.value,
        maxExperienceYears: maxExperienceYears.value,
        employmentTypes: employmentTypes.values,
        seniorityLevels: seniorityLevels.values,
      },
    });

    refreshJobPreferenceViews();

    return {
      ok: true,
      message: 'Job preferences saved.',
    };
  } catch (error) {
    console.error('Failed to save job preferences:', error);

    return {
      ok: false,
      message: 'We could not save your job preferences. Please try again.',
    };
  }
}
