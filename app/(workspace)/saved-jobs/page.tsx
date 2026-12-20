import Link from 'next/link';
import { Suspense } from 'react';
import {
  Bookmark,
  BriefcaseBusiness,
  ExternalLink,
  MapPin,
  ArrowRight,
  Search,
} from 'lucide-react';
import { JobFitAnalysis } from '@/features/job-search/components/job-fit-analysis';
import { hasConfiguredPreferences } from '@/features/job-search/matching/has-configured-preferences';
import { SaveJobButton } from '@/features/job-search/components/save-job-button';
import { GuestSavedJobs } from '@/features/job-search/components/guest-saved-jobs';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';

export default async function SavedJobsPage() {
  const viewer = await getWorkspaceViewer();

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
          <Bookmark className="size-4" aria-hidden="true" />
          Saved Jobs
        </p>
        {viewer.kind === 'guest' ? (
          <>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold tracking-tight">
                Jobs saved for this session
              </h2>
              <span className="rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-mustard">
                Session only
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Review jobs you saved during this session. Log in to keep them in
              your account permanently.
            </p>
          </>
        ) : (
          <>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">
              Keep promising roles close
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Save jobs from your search results and come back to them here.
            </p>
          </>
        )}
      </header>

      {viewer.kind === 'guest' ? (
        <GuestSavedJobs />
      ) : (
        <Suspense
          fallback={
            <div
              aria-label="Loading saved jobs"
              className="space-y-4"
            >
              <div className="h-32 animate-pulse rounded-2xl bg-muted" />
              <div className="h-32 animate-pulse rounded-2xl bg-muted" />
            </div>
          }
        >
          <SavedJobsContent userId={viewer.user.id} />
        </Suspense>
      )}
    </div>
  );
}

async function SavedJobsContent({ userId }: { userId: string }) {
  const [savedJobs, jobPreference] = await Promise.all([
    prisma.userSavedJob.findMany({
      where: {
        userId,
      },
      orderBy: {
        savedAt: 'desc',
      },
      take: 100,
      select: {
        savedAt: true,
        job: {
          select: {
            id: true,
            title: true,
            companyName: true,
            department: true,
            locationText: true,
            workMode: true,
            employmentType: true,
            applicationUrl: true,
            publishedAt: true,
            isActive: true,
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
  ]);

  const canAnalyzeFit = Boolean(
    jobPreference && hasConfiguredPreferences(jobPreference),
  );

  if (savedJobs.length === 0) {
    return (
      <section className="flex flex-col items-center rounded-2xl border border-card-border/80 bg-card px-6 py-14 text-center shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <span className="flex size-12 items-center justify-center rounded-xl bg-gold/15 text-mustard">
          <BriefcaseBusiness className="size-5" aria-hidden="true" />
        </span>
        <h3 className="mt-4 font-semibold text-foreground">
          No saved jobs yet
        </h3>
        <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
          Search your selected career portals and save roles you want to revisit.
        </p>
        <Link
          href="/search-jobs"
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Search className="size-4" aria-hidden="true" />
          Search jobs
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-label="Saved jobs"
      className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-5 sm:px-6">
        <div>
          <h3 className="font-semibold text-foreground">Your saved roles</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Showing your {savedJobs.length} most recently saved jobs.
          </p>
        </div>
        <Link
          href="/search-jobs"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Search more jobs
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-2">
        {savedJobs.map(({ job, savedAt }) => (
          <article
            key={job.id}
            className="flex min-w-0 flex-col rounded-xl border border-border/50 bg-white p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-semibold text-foreground">{job.title}</h4>
                <p className="mt-1 text-sm text-muted-foreground">
                  {job.companyName}
                  {job.department ? ` · ${job.department}` : ''}
                </p>
              </div>
              {!job.isActive && (
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  No longer listed
                </span>
              )}
            </div>

            {job.locationText && (
              <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
                <MapPin
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{job.locationText}</span>
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {job.workMode && (
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  {formatEnumLabel(job.workMode)}
                </span>
              )}
              {job.employmentType && (
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  {formatEnumLabel(job.employmentType)}
                </span>
              )}
            </div>

            <div className="mt-auto pt-5">
              {canAnalyzeFit && <JobFitAnalysis jobId={job.id} />}

              <p
                className={`${canAnalyzeFit ? 'mt-4' : ''} text-xs text-muted-foreground`}
              >
                Saved {formatDate(savedAt)}
                {job.publishedAt ? ` · Posted ${formatDate(job.publishedAt)}` : ''}
              </p>

              <div className="mt-5 flex items-center justify-between gap-4 sm:justify-start">
                <a
                  href={job.applicationUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  View original job
                  <ExternalLink className="size-4" aria-hidden="true" />
                </a>
                <SaveJobButton jobId={job.id} initiallySaved />
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function formatEnumLabel(value: string) {
  return value
    .toLocaleLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(' ');
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(value);
}
