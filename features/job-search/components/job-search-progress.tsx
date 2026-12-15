'use client';

import {
  AlertCircle,
  CheckCircle2,
  Database,
  ExternalLink,
  LoaderCircle,
  MapPin,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  JobSearchRunStatus,
  PortalSearchRunStatus,
} from '@/app/generated/prisma/enums';
import type { JobSearchProgressResponse } from '@/features/job-search/types';
import { SaveJobButton } from '@/features/job-search/components/save-job-button';
import { GuestSaveJobButton } from '@/features/job-search/components/guest-save-job-button';
import { JobFitAnalysis } from '@/features/job-search/components/job-fit-analysis';

type JobSearchProgressProps = {
  progress: JobSearchProgressResponse;
  guestMode?: boolean;
};

function formatEnumLabel(value: string) {
  return value
    .toLocaleLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1))
    .join(' ');
}

function isTerminalStatus(status: JobSearchProgressResponse['run']['status']) {
  return (
    status === JobSearchRunStatus.COMPLETED ||
    status === JobSearchRunStatus.PARTIAL ||
    status === JobSearchRunStatus.FAILED ||
    status === JobSearchRunStatus.CANCELLED
  );
}

function getPortalStatusIcon(
  status: JobSearchProgressResponse['portals'][number]['status'],
) {
  if (status === PortalSearchRunStatus.COMPLETED) {
    return (
      <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
    );
  }

  if (status === PortalSearchRunStatus.CACHED) {
    return <Database className="size-4 text-mustard" aria-hidden="true" />;
  }

  if (
    status === PortalSearchRunStatus.FAILED ||
    status === PortalSearchRunStatus.TIMED_OUT
  ) {
    return <AlertCircle className="size-4 text-mustard" aria-hidden="true" />;
  }

  return (
    <LoaderCircle
      className={`size-4 text-mustard ${
        status === PortalSearchRunStatus.RUNNING ? 'animate-spin' : ''
      }`}
      aria-hidden="true"
    />
  );
}

function getPortalFriendlyErrorMessage(
  status: JobSearchProgressResponse['portals'][number]['status'],
  errorMessage: string | null,
) {
  if (status === PortalSearchRunStatus.CACHED) {
    return errorMessage;
  }

  if (status === PortalSearchRunStatus.TIMED_OUT) {
    return 'This career site took too long to respond. Please try again in a moment.';
  }

  if (status === PortalSearchRunStatus.FAILED) {
    const normalized = errorMessage?.toLocaleLowerCase() ?? '';

    if (normalized.includes('429') || normalized.includes('rate-limit')) {
      return 'This career site is temporarily busy. Please try again in a few minutes.';
    }

    return 'Could not load live jobs from this career site right now. Please try again later.';
  }

  return errorMessage;
}

export function JobSearchProgress({
  progress,
  guestMode = false,
}: JobSearchProgressProps) {
  const [selectedPortalId, setSelectedPortalId] = useState<string | null>(null);
  const [showAllUnfiltered, setShowAllUnfiltered] = useState(false);
  const matchingJobsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!selectedPortalId) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      matchingJobsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [selectedPortalId]);

  const completedPortalCount = progress.portals.filter(
    (portal) =>
      portal.status === PortalSearchRunStatus.COMPLETED ||
      portal.status === PortalSearchRunStatus.CACHED,
  ).length;
  const terminal = isTerminalStatus(progress.run.status);
  const selectedPortal = selectedPortalId
    ? (progress.portals.find(
        (portal) => portal.portalId === selectedPortalId,
      ) ?? null)
    : null;
  const filteredResults = selectedPortal
    ? progress.results.filter((result) =>
        result.portalId
          ? result.portalId === selectedPortal.portalId
          : result.companyName === selectedPortal.name,
      )
    : progress.results;
  const visibleResults =
    selectedPortal || showAllUnfiltered
      ? filteredResults
      : filteredResults.slice(0, 100);

  return (
    <section
      aria-live="polite"
      className="mt-6 overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
    >
      <header className="flex items-start justify-between gap-3 border-b border-divider px-5 py-5 sm:items-center sm:px-6">
        <div className="min-w-0">
          <h3 className="font-semibold text-foreground">Search progress</h3>

          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {completedPortalCount} of {progress.run.portalCount} portals
            completed · {progress.results.length} matching jobs shown
          </p>
          {guestMode && (
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mustard">
              <p>Your saved jobs stay in this session only.</p>
              <Link
                className="font-semibold text-mustard transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                href="/sign-in"
              >
                Log in to save permanently
              </Link>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-mustard">
            {formatEnumLabel(progress.run.status)}
          </span>
          {!terminal && (
            <div className="flex items-center gap-2 text-right text-xs font-medium text-muted-foreground sm:text-sm">
              <LoaderCircle
                className="size-4 animate-spin text-mustard"
                aria-hidden="true"
              />
              Searching portals
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
        {[...progress.portals]
          .sort(
            (first, second) =>
              first.name.localeCompare(second.name) ||
              first.url.localeCompare(second.url),
          )
          .map((portal) => {
            const isCompleted =
              portal.status === PortalSearchRunStatus.COMPLETED ||
              portal.status === PortalSearchRunStatus.CACHED;
            const isUnavailable =
              portal.status === PortalSearchRunStatus.FAILED ||
              portal.status === PortalSearchRunStatus.TIMED_OUT;
            const isSelected = selectedPortal?.portalId === portal.portalId;
            const friendlyMessage = getPortalFriendlyErrorMessage(
              portal.status,
              portal.errorMessage,
            );
            const cardContent = (
              <div className="flex items-start gap-3">
                <span className="mt-0.5 shrink-0">
                  {getPortalStatusIcon(portal.status)}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {portal.name}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {isUnavailable
                      ? 'Temporarily unavailable'
                      : formatEnumLabel(portal.status)}
                    {isCompleted
                      ? portal.jobsFound === 0
                        ? ' · No open jobs listed'
                        : ` · ${portal.jobsFound} jobs checked${
                            typeof portal.matchedJobsCount === 'number'
                              ? ` · ${portal.matchedJobsCount} ${
                                  portal.matchedJobsCount === 1 ? 'job' : 'jobs'
                                } found`
                              : ''
                          }`
                      : ''}
                  </p>

                  {friendlyMessage && (
                    <p className="mt-2 text-xs leading-5 text-mustard">
                      {friendlyMessage}
                    </p>
                  )}
                </div>
              </div>
            );

            if (!isCompleted) {
              return (
                <div
                  key={portal.portalId}
                  className="min-w-0 rounded-xl border border-border/50 bg-white p-4"
                >
                  {cardContent}
                </div>
              );
            }

            return (
              <button
                key={portal.portalId}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedPortalId((current) =>
                    current === portal.portalId ? null : portal.portalId,
                  )
                }
                className={`min-w-0 cursor-pointer rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  isSelected
                    ? 'border-gold bg-gold/10'
                    : 'border-border/50 bg-white hover:border-gold/50 hover:bg-muted/30'
                }`}
              >
                {cardContent}
              </button>
            );
          })}
      </div>

      <div
        ref={matchingJobsRef}
        className="scroll-mt-20 border-t border-divider p-5 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-foreground">Matching jobs</h3>

            <p className="mt-1 text-sm text-muted-foreground">
              {selectedPortal
                ? `Showing ${filteredResults.length} matching ${
                    filteredResults.length === 1 ? 'job' : 'jobs'
                  } from ${selectedPortal.name}.`
                : filteredResults.length > visibleResults.length
                  ? `Showing top ${visibleResults.length} of ${filteredResults.length} matching jobs. Click any completed portal above to view all jobs from it.`
                  : 'Results are ordered by preference-match score. Click any completed portal above to filter.'}
            </p>
          </div>

          {selectedPortal && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSelectedPortalId(null)}
            >
              Show all portals
            </Button>
          )}
        </div>

        {visibleResults.length > 0 ? (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {visibleResults.map((result) => (
                <article
                  key={result.id}
                  className="flex min-w-0 flex-col rounded-xl border border-border/50 bg-white p-5"
                >
                  <div className="flex min-w-0 items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-semibold text-foreground">
                        {result.title}
                      </h4>

                      <p className="mt-1 hidden text-sm text-muted-foreground lg:block">
                        {result.companyName}
                        {result.department ? ` · ${result.department}` : ''}
                      </p>
                    </div>

                    {result.matchScore !== null && (
                      <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-1 text-xs font-semibold text-mustard">
                        {result.matchScore}% match
                      </span>
                    )}
                  </div>

                  <p className="mt-1 w-full text-sm text-muted-foreground lg:hidden">
                    {result.companyName}
                    {result.department ? ` · ${result.department}` : ''}
                  </p>

                  {result.locationText && (
                    <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
                      <MapPin
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="wrap-break-word">
                        {result.locationText}
                      </span>
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {result.workMode && (
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        {formatEnumLabel(result.workMode)}
                      </span>
                    )}

                    {result.employmentType && (
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        {formatEnumLabel(result.employmentType)}
                      </span>
                    )}

                    {result.seniorityLevel && (
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        {formatEnumLabel(result.seniorityLevel)}
                      </span>
                    )}
                  </div>

                  <div className="mt-auto pt-5">
                    {result.matchReasons.length > 0 && (
                      <ul className="space-y-1 text-xs leading-5 text-muted-foreground">
                        {result.matchReasons.slice(0, 3).map((reason) => (
                          <li key={reason}>• {reason}</li>
                        ))}
                      </ul>
                    )}

                    {!guestMode && <JobFitAnalysis jobId={result.id} />}

                    {result.publishedAt && (
                      <p
                        className={`${result.matchReasons.length > 0 ? 'mt-5' : ''} text-xs text-muted-foreground`}
                      >
                        Posted {formatDate(result.publishedAt)}
                      </p>
                    )}

                    <div
                      className={`flex items-center justify-between gap-4 sm:justify-start md:justify-between lg:justify-start ${result.publishedAt ? 'mt-3' : result.matchReasons.length > 0 ? 'mt-5' : ''}`}
                    >
                      <a
                        href={result.applicationUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-transparent bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        View original job
                        <ExternalLink className="size-4" aria-hidden="true" />
                      </a>
                      {guestMode ? (
                        <GuestSaveJobButton job={result} />
                      ) : (
                        <SaveJobButton
                          jobId={result.id}
                          initiallySaved={result.isSaved}
                        />
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {!selectedPortal &&
              filteredResults.length > visibleResults.length && (
                <div className="mt-6 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                    onClick={() => setShowAllUnfiltered(true)}
                  >
                    Show all {filteredResults.length} matching jobs
                  </Button>
                </div>
              )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border/50 px-6 py-10 text-center">
            <p className="font-medium text-foreground">
              {selectedPortal
                ? `No matching jobs found for ${selectedPortal.name}`
                : terminal
                  ? 'No matching jobs found'
                  : 'Waiting for matches'}
            </p>

            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {selectedPortal
                ? 'Click Show all portals to view matches from other searched companies.'
                : terminal
                  ? 'Try another set of portals or adjust your job preferences.'
                  : 'Matching jobs will appear as each portal finishes.'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(new Date(value));
}
