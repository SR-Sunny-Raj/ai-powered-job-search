'use client';

import {
  BriefcaseBusiness,
  Clock3,
  ExternalLink,
  MapPin,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { markJobMatchesSeen } from '@/features/job-search/server/match-actions';
import { SaveJobButton } from '@/features/job-search/components/save-job-button';
import type {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';

export type RecentJobSummary = {
  id: string;
  title: string;
  companyName: string;
  publishedAt: string | null;
  locationText: string | null;
  workMode: WorkMode | null;
  employmentType: EmploymentType | null;
  seniorityLevel: SeniorityLevel | null;
  matchScore: number;
  applicationUrl: string;
  isNew: boolean;
  isSaved: boolean;
};

export function RecentJobsCard({
  jobs,
}: {
  jobs: RecentJobSummary[];
}) {
  const requestedSeenUpdate = useRef<string | null>(null);

  useEffect(() => {
    const unseenJobIds = jobs
      .filter((job) => job.isNew)
      .map((job) => job.id);
    const requestKey = unseenJobIds.slice().sort().join(',');

    if (
      unseenJobIds.length === 0 ||
      requestedSeenUpdate.current === requestKey
    ) {
      return;
    }

    requestedSeenUpdate.current = requestKey;

    void markJobMatchesSeen(unseenJobIds).then((result) => {
      if (!result.ok) {
        console.error(result.message);
      }
    });
  }, [jobs]);

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <header className="flex items-start justify-between gap-4 border-b border-divider px-5 py-5 sm:px-6">
        <div>
          <h2 className="font-semibold text-foreground">Recent jobs</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Latest roles discovered from your preferred portals
          </p>
        </div>

        <Clock3
          className="size-5 shrink-0 text-muted-foreground/50"
          aria-hidden="true"
        />
      </header>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {jobs.length > 0 ? (
          <div className="space-y-3">
            {jobs.map((job, index) => (
              <article
                key={job.id}
                className={`rounded-xl border border-border/50 bg-white p-4${index >= 2 ? ' xl:hidden' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-foreground">
                        {job.title}
                      </h3>

                      {job.isNew && (
                        <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-mustard">
                          New
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-sm text-muted-foreground">
                      {job.companyName}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-mustard">
                    {job.matchScore}%
                  </span>
                </div>

                {job.locationText && (
                  <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
                    <MapPin
                      className="mt-0.5 size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{job.locationText}</span>
                  </p>
                )}

                {(job.workMode || job.employmentType || job.seniorityLevel) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {job.workMode && <JobInfoPill value={job.workMode} />}
                    {job.employmentType && (
                      <JobInfoPill value={job.employmentType} />
                    )}
                    {job.seniorityLevel && (
                      <JobInfoPill value={job.seniorityLevel} />
                    )}
                  </div>
                )}

                {job.publishedAt && (
                  <p className="mt-5 text-[11px] text-muted-foreground">
                    Posted {formatDate(job.publishedAt)}
                  </p>
                )}

                <div className="mt-2 flex items-center justify-between gap-4">
                  <a
                    href={job.applicationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-foreground transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    View original job
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                  <SaveJobButton
                    jobId={job.id}
                    initiallySaved={job.isSaved}
                    sizeClassName="size-8 sm:size-9 lg:size-[38px]"
                  />
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-gold/15 text-mustard">
              <BriefcaseBusiness className="size-5" aria-hidden="true" />
            </div>

            <p className="mt-3 text-sm font-semibold text-foreground">
              No background matches yet
            </p>

            <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
              Daily discovery checks every supported career portal you follow
              and adds matching roles here.
            </p>
          </div>
        )}
      </div>
    </article>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'recently'
    : new Intl.DateTimeFormat('en-US', {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }).format(date);
}

function JobInfoPill({ value }: { value: string }) {
  const label = value
    .toLocaleLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(' ');

  return (
    <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
      {label}
    </span>
  );
}
