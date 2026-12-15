import type {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';
import type { JobSearchProgressResponse } from '@/features/job-search/types';

export const GUEST_WORKSPACE_VERSION = 1 as const;
export const GUEST_PORTAL_SEARCH_LIMIT = 15;
export const GUEST_CUSTOM_PORTAL_LIMIT = 25;

export type GuestCustomPortal = {
  id: string;
  companyName: string;
  url: string;
  createdAt: string;
};

export type GuestSavedJob = {
  id: string;
  title: string;
  companyName: string;
  department: string | null;
  locationText: string | null;
  workMode: WorkMode | null;
  employmentType: EmploymentType | null;
  seniorityLevel: SeniorityLevel | null;
  applicationUrl: string;
  publishedAt: string | null;
  matchScore: number | null;
  matchReasons: string[];
  discoveredAt: string;
  savedAt: string;
};

export type GuestWorkspaceState = {
  version: typeof GUEST_WORKSPACE_VERSION;
  customPortals: GuestCustomPortal[];
  selectedCatalogPortalIds: string[];
  selectedCustomPortalIds: string[];
  savedJobs?: GuestSavedJob[];
  searchFilters?: JobPreferencesInput;
  searchProgress?: JobSearchProgressResponse | null;
};

export type GuestWorkspaceMutationResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      message: string;
    };

export type GuestWorkspaceImportResult =
  | {
      ok: true;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

function isGuestCustomPortal(value: unknown): value is GuestCustomPortal {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.companyName === 'string' &&
    typeof value.url === 'string' &&
    typeof value.createdAt === 'string'
  );
}

function isGuestSavedJob(value: unknown): value is GuestSavedJob {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.companyName !== 'string' ||
    typeof value.applicationUrl !== 'string' ||
    !Array.isArray(value.matchReasons) ||
    !value.matchReasons.every((reason) => typeof reason === 'string') ||
    typeof value.savedAt !== 'string'
  ) return false;

  try {
    if (new URL(value.applicationUrl).protocol !== 'https:') return false;
  } catch {
    return false;
  }

  return true;
}

function isGuestSearchFilters(value: unknown): value is JobPreferencesInput {
  if (!isRecord(value)) return false;
  const isStringList = (entry: unknown) =>
    Array.isArray(entry) && entry.every((item) => typeof item === 'string');
  const isNullableNumber = (entry: unknown) =>
    entry === null || (typeof entry === 'number' && Number.isInteger(entry));
  return (
    isStringList(value.jobTitles) &&
    isStringList(value.keywords) &&
    isStringList(value.skills) &&
    (value.countryCode === null || typeof value.countryCode === 'string') &&
    isStringList(value.cities) &&
    isStringList(value.workModes) &&
    isNullableNumber(value.minExperienceYears) &&
    isNullableNumber(value.maxExperienceYears) &&
    isStringList(value.employmentTypes) &&
    isStringList(value.seniorityLevels)
  );
}

function isGuestSearchProgress(
  value: unknown,
): value is JobSearchProgressResponse {
  if (!isRecord(value) || !isRecord(value.run)) return false;
  return (
    typeof value.run.id === 'string' &&
    typeof value.run.status === 'string' &&
    typeof value.run.portalCount === 'number' &&
    typeof value.run.resultCount === 'number' &&
    typeof value.run.createdAt === 'string' &&
    Array.isArray(value.portals) &&
    value.portals.every(
      (portal) =>
        isRecord(portal) &&
        typeof portal.portalId === 'string' &&
        typeof portal.name === 'string' &&
        typeof portal.url === 'string' &&
        typeof portal.status === 'string' &&
        typeof portal.jobsFound === 'number',
    ) &&
    Array.isArray(value.results) &&
    value.results.length <= 100 &&
    value.results.every(
      (job) =>
        isRecord(job) &&
        typeof job.id === 'string' &&
        typeof job.title === 'string' &&
        typeof job.companyName === 'string' &&
        typeof job.applicationUrl === 'string' &&
        Array.isArray(job.matchReasons) &&
        job.matchReasons.every((reason) => typeof reason === 'string'),
    )
  );
}

export function isGuestWorkspaceState(
  value: unknown,
): value is GuestWorkspaceState {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.version === GUEST_WORKSPACE_VERSION &&
    Array.isArray(value.customPortals) &&
    value.customPortals.every(isGuestCustomPortal) &&
    isStringArray(value.selectedCatalogPortalIds) &&
    isStringArray(value.selectedCustomPortalIds) &&
    (typeof value.savedJobs === 'undefined' ||
      (Array.isArray(value.savedJobs) &&
        value.savedJobs.length <= 100 &&
        value.savedJobs.every(isGuestSavedJob))) &&
    (typeof value.searchFilters === 'undefined' ||
      isGuestSearchFilters(value.searchFilters)) &&
    (typeof value.searchProgress === 'undefined' ||
      value.searchProgress === null ||
      isGuestSearchProgress(value.searchProgress))
  );
}

