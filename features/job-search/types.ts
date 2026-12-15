import type {
  EmploymentType,
  JobSearchRunStatus,
  PortalSearchRunStatus,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';

export type SearchPortalOption = {
  id: string;
  name: string;
  url: string;
  source: 'catalog' | 'private';
  following: boolean;
  quickSearchSelected: boolean;
  recommended: boolean;
  searchable: boolean;
  coverage: 'reliable' | 'partial' | 'unavailable';
};

export type JobSearchProgressResponse = {
  run: {
    id: string;
    status: JobSearchRunStatus;
    portalCount: number;
    resultCount: number;
    createdAt: string;
    startedAt: string | null;
    completedAt: string | null;
  };
  portals: Array<{
    portalId: string;
    name: string;
    url: string;
    status: PortalSearchRunStatus;
    attemptCount: number;
    jobsFound: number;
    matchedJobsCount?: number;
    errorCode: string | null;
    errorMessage: string | null;
    startedAt: string | null;
    completedAt: string | null;
  }>;
  results: Array<{
    id: string;
    portalId?: string;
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
    isSaved: boolean;
  }>;
};
