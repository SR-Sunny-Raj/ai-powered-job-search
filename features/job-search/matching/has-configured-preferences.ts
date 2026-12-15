import type {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';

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

export function hasSearchTextFilters(preferences: JobPreferenceSnapshot) {
  return (
    preferences.jobTitles.length > 0 ||
    preferences.keywords.length > 0 ||
    preferences.skills.length > 0
  );
}

export function hasConfiguredPreferences(preferences: JobPreferenceSnapshot) {
  return (
    preferences.jobTitles.length > 0 ||
    preferences.keywords.length > 0 ||
    preferences.skills.length > 0 ||
    Boolean(preferences.countryCode?.trim()) ||
    preferences.cities.length > 0 ||
    preferences.workModes.length > 0 ||
    preferences.minExperienceYears !== null ||
    preferences.maxExperienceYears !== null ||
    preferences.employmentTypes.length > 0 ||
    preferences.seniorityLevels.length > 0
  );
}
