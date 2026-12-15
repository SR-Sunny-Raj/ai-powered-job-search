'use client';

import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, ExternalLink, MapPin, Search } from 'lucide-react';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import { GuestSaveJobButton } from '@/features/job-search/components/guest-save-job-button';

export function GuestSavedJobs() {
  const { workspace, isReady } = useGuestWorkspace();
  const savedJobs = [...(workspace.savedJobs ?? [])].sort(
    (first, second) => Date.parse(second.savedAt) - Date.parse(first.savedAt),
  );

  if (!isReady) {
    return <div aria-label="Loading saved jobs" className="h-56 animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <>
      <section className="mb-6 rounded-2xl border border-gold/30 bg-gold/10 px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-foreground">
            {savedJobs.length} {savedJobs.length === 1 ? 'job' : 'jobs'} saved for this session
          </p>
          <Link href="/sign-in" className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft px-4 text-sm font-semibold text-[#333] transition-colors hover:bg-primary-soft-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            Log in to save permanently
          </Link>
        </div>
        <p className="mt-3 border-t border-gold/20 pt-3 text-xs leading-5 text-mustard">
          Your saved jobs stay in this session only. Log in to save them permanently.
        </p>
      </section>

      {savedJobs.length === 0 ? (
        <section className="flex flex-col items-center rounded-2xl border border-card-border/80 bg-card px-6 py-14 text-center shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
          <span className="flex size-12 items-center justify-center rounded-xl bg-gold/15 text-mustard">
            <BriefcaseBusiness className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-4 font-semibold text-foreground">No saved jobs yet</h3>
          <p className="mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            Search jobs and bookmark roles you want to revisit during this session.
          </p>
          <Link href="/search-jobs" className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <Search className="size-4" aria-hidden="true" />Search jobs
          </Link>
        </section>
      ) : (
        <section aria-label="Session saved jobs" className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-5 sm:px-6">
            <div className="w-full sm:w-auto">
              <h3 className="font-semibold text-foreground">Saved for this session</h3>
              <p className="mt-1 text-sm text-muted-foreground">Showing {savedJobs.length} saved {savedJobs.length === 1 ? 'job' : 'jobs'}.</p>
            </div>
            <Link href="/search-jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              Search more jobs
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </header>
          <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-2">
            {savedJobs.map(({ savedAt, ...job }) => (
              <article key={job.id} className="flex min-w-0 flex-col rounded-xl border border-border/50 bg-white p-5">
                <div className="min-w-0">
                  <h4 className="font-semibold text-foreground">{job.title}</h4>
                  <p className="mt-1 text-sm text-muted-foreground">{job.companyName}{job.department ? ` · ${job.department}` : ''}</p>
                </div>
                {job.locationText && <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="break-words">{job.locationText}</span></p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {job.workMode && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{formatEnumLabel(job.workMode)}</span>}
                  {job.employmentType && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{formatEnumLabel(job.employmentType)}</span>}
                  {job.seniorityLevel && <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{formatEnumLabel(job.seniorityLevel)}</span>}
                </div>
                <div className="mt-auto pt-5">
                  <p className="text-xs text-muted-foreground">Saved {formatDate(savedAt)}{job.publishedAt ? ` · Posted ${formatDate(job.publishedAt)}` : ''}</p>
                  <div className="mt-5 flex items-center justify-between gap-4 sm:justify-start">
                    <a href={job.applicationUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">View original job<ExternalLink className="size-4" aria-hidden="true" /></a>
                    <GuestSaveJobButton job={job} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function formatEnumLabel(value: string) {
  return value.toLocaleLowerCase().split('_').map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1)).join(' ');
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'recently' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}
