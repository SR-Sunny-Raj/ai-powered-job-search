import { Suspense } from 'react';
import { JobSearchSetupCard } from '@/components/dashboard/job-search-setup-card';
import {
  PreferredPortalsCard,
  type PreferredPortalSummary,
} from '@/components/dashboard/preferred-portals-card';
import {
  RecentJobsCard,
  type RecentJobSummary,
} from '@/components/dashboard/recent-jobs-card';
import { DashboardSummary } from '@/components/dashboard/dashboard-summary';
import { prisma } from '@/lib/db/prisma';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { hasConfiguredPreferences } from '@/features/job-search/matching/match-job-to-preferences';

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard" className="space-y-6">
      <div className="h-56 animate-pulse rounded-3xl bg-muted sm:h-52" />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
        <div className="h-80 animate-pulse rounded-2xl bg-muted" />
        <div className="h-80 animate-pulse rounded-2xl bg-muted" />
      </div>

      <div className="h-72 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}

function GuestDashboard() {
  return (
    <>
      <DashboardSummary viewer="guest" />

      <section className="mt-6 overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <div className="border-b border-divider px-5 py-5 sm:px-8 sm:py-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-foreground">
                Guest workspace active
              </h2>
              <span className="ml-auto rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-mustard">
                Session only
              </span>
            </div>

            <p className="mt-1 text-sm text-muted-foreground">
              Explore before deciding whether to create an account
            </p>
          </div>
        </div>

        <div className="grid gap-0 divide-y divide-divider sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="flex flex-col justify-center p-5 sm:min-h-56 sm:p-8">
            <p className="text-base font-semibold text-foreground">
              Explore freely
            </p>

            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              Browse portals and search available jobs without creating an
              account.
            </p>
          </div>

          <div className="flex flex-col justify-center p-5 sm:min-h-56 sm:p-8">
            <p className="text-base font-semibold text-foreground">
              Keep temporary work
            </p>

            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              Guest portals, filters, and saved jobs stay in this session only.
            </p>
          </div>

          <div className="flex flex-col justify-center p-5 sm:min-h-56 sm:p-8">
            <p className="text-base font-semibold text-foreground">
              Save after login
            </p>

            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              Log in during this session to automatically move temporary work
              into your account.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

async function DashboardContent() {
  const viewer = await getWorkspaceViewer();

  if (viewer.kind === 'guest') {
    return <GuestDashboard />;
  }

  const userId = viewer.user.id;

  const [
    followedPortalCount,
    followedPortals,
    jobPreference,
    mailingPreference,
    resume,
    recentJobMatches,
  ] =
    await Promise.all([
      prisma.portalFollow.count({
        where: {
          userId,
        },
      }),
      prisma.portalFollow.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: 10,
        select: {
          portal: {
            select: {
              id: true,
              canonicalUrl: true,
              company: {
                select: {
                  name: true,
                },
              },
              privatePortalEntries: {
                where: {
                  userId,
                },
                take: 1,
                select: {
                  companyName: true,
                },
              },
            },
          },
        },
      }),
      prisma.jobPreference.findUnique({
        where: {
          userId,
        },
        select: {
          jobTitles: true,
          keywords: true,
          skills: true,
          countryCode: true,
          cities: true,
          workModes: true,
          minExperienceYears: true,
          maxExperienceYears: true,
          employmentTypes: true,
          seniorityLevels: true,
        },
      }),
      prisma.mailingPreference.findUnique({
        where: {
          userId,
        },
        select: {
          enabled: true,
          frequency: true,
          minMatchScore: true,
          maxJobsPerDigest: true,
        },
      }),
      prisma.resume.findUnique({
        where: {
          userId,
        },
        select: {
          originalFilename: true,
        },
      }),
      prisma.userJobMatch.findMany({
        where: {
          userId,
          dismissedAt: null,
          job: {
            isActive: true,
          },
        },
        orderBy: [
          {
            lastMatchedAt: 'desc',
          },
          {
            matchScore: 'desc',
          },
        ],
        take: 3,
        select: {
          jobId: true,
          matchScore: true,
          seenAt: true,
          job: {
            select: {
              title: true,
              companyName: true,
              publishedAt: true,
              locationText: true,
              workMode: true,
              employmentType: true,
              seniorityLevel: true,
              applicationUrl: true,
              savedBy: {
                where: {
                  userId,
                },
                select: {
                  userId: true,
                },
              },
            },
          },
        },
      }),
    ]);

  const preferredPortals: PreferredPortalSummary[] = followedPortals.map(
    ({ portal }) => ({
      id: portal.id,
      name:
        portal.privatePortalEntries[0]?.companyName ??
        portal.company?.name ??
        new URL(portal.canonicalUrl).hostname,
      url: portal.canonicalUrl,
      hostname: new URL(portal.canonicalUrl).hostname.replace(/^www\./, ''),
    }),
  );

  const jobPreferenceSummary =
    jobPreference && hasConfiguredPreferences(jobPreference)
      ? {
          jobTitleCount: jobPreference.jobTitles.length,
          skillCount: jobPreference.skills.length,
          locationCount: jobPreference.cities.length,
          additionalFilterCount:
            jobPreference.keywords.length +
            jobPreference.workModes.length +
            jobPreference.employmentTypes.length +
            jobPreference.seniorityLevels.length +
            (jobPreference.minExperienceYears !== null ||
            jobPreference.maxExperienceYears !== null
              ? 1
              : 0),
        }
      : null;
  const recentJobs: RecentJobSummary[] = recentJobMatches.map((match) => ({
    id: match.jobId,
    title: match.job.title,
    companyName: match.job.companyName,
    publishedAt: match.job.publishedAt?.toISOString() ?? null,
    locationText: match.job.locationText,
    workMode: match.job.workMode,
    employmentType: match.job.employmentType,
    seniorityLevel: match.job.seniorityLevel,
    matchScore: match.matchScore,
    applicationUrl: match.job.applicationUrl,
    isNew: match.seenAt === null,
    isSaved: match.job.savedBy.length > 0,
  }));

  return (
    <>
      <DashboardSummary
        viewer="authenticated"
        followedPortalCount={followedPortalCount}
      />

      <section
        aria-label="Preferred portals and recent jobs"
        className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]"
      >
        <PreferredPortalsCard
          portals={preferredPortals}
          totalCount={followedPortalCount}
        />

        <RecentJobsCard jobs={recentJobs} />
      </section>

      <section aria-label="Job search setup" className="mt-6">
        <JobSearchSetupCard
          jobPreferenceSummary={jobPreferenceSummary}
          mailingPreferenceSummary={mailingPreference}
          resumeSummary={resume}
        />
      </section>
    </>
  );
}
