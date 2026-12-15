'use client';

import { Check, Search } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { JobSearchRunStatus } from '@/app/generated/prisma/enums';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import { JobSearchProgress } from '@/features/job-search/components/job-search-progress';
import {
  createJobSearchRun,
  searchJobsAsGuest,
} from '@/features/job-search/server/actions';
import { SearchJobFilters } from '@/features/job-search/components/search-job-filters';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';
import type { LocationOption } from '@/lib/locations/types';
import type {
  JobSearchProgressResponse,
  SearchPortalOption,
} from '@/features/job-search/types';

type SearchJobsPortalSelectorProps = {
  viewer: 'guest' | 'authenticated';
  portals: SearchPortalOption[];
  initialProgress: JobSearchProgressResponse | null;
  initialFilters: JobPreferencesInput;
  jobPreferences: JobPreferencesInput | null;
  countryOptions: LocationOption[];
};

type PortalFilter = 'recommended' | 'following' | 'all';

const portalLimits = {
  guest: 5,
  authenticated: 15,
} as const;

const POLL_INTERVAL_MS = 1_500;
const POLL_TIMEOUT_MS = 180_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProgressResponse(
  value: unknown,
): value is JobSearchProgressResponse {
  return (
    isRecord(value) &&
    isRecord(value.run) &&
    typeof value.run.id === 'string' &&
    typeof value.run.status === 'string' &&
    Array.isArray(value.portals) &&
    Array.isArray(value.results)
  );
}

function getResponseMessage(value: unknown) {
  return isRecord(value) && typeof value.message === 'string'
    ? value.message
    : null;
}

function isTerminalStatus(status: JobSearchProgressResponse['run']['status']) {
  return (
    status === JobSearchRunStatus.COMPLETED ||
    status === JobSearchRunStatus.PARTIAL ||
    status === JobSearchRunStatus.FAILED ||
    status === JobSearchRunStatus.CANCELLED
  );
}

async function requestSearchExecution(searchRunId: string) {
  const response = await fetch(
    `/api/job-search/runs/${encodeURIComponent(searchRunId)}`,
    {
      method: 'POST',
    },
  );
  const payload: unknown = await response.json();

  if (!response.ok) {
    throw new Error(
      getResponseMessage(payload) ?? 'The job search could not run.',
    );
  }
}

export function SearchJobsPortalSelector(props: SearchJobsPortalSelectorProps) {
  const { workspace, isReady } = useGuestWorkspace();

  if (props.viewer === 'guest' && !isReady) {
    return (
      <div
        aria-label="Loading search portal selection"
        className="h-72 animate-pulse rounded-2xl bg-muted"
      />
    );
  }

  return (
    <SearchJobsPortalSelectorContent
      {...props}
      initialFilters={
        props.viewer === 'guest'
          ? workspace.searchFilters ?? props.initialFilters
          : props.initialFilters
      }
      initialProgress={
        props.viewer === 'guest'
          ? workspace.searchProgress ?? props.initialProgress
          : props.initialProgress
      }
    />
  );
}

function SearchJobsPortalSelectorContent({
  viewer,
  portals,
  initialProgress = null,
  initialFilters,
  jobPreferences,
  countryOptions,
}: SearchJobsPortalSelectorProps) {
  const {
    workspace,
    isReady,
    storageError,
    toggleCatalogPortal,
    toggleCustomPortal,
    updateGuestSearchSession,
  } = useGuestWorkspace();

  const limit = portalLimits[viewer];

  const [authenticatedSelection, setAuthenticatedSelection] = useState(() => {
    const savedDefaults = portals
      .filter((portal) => portal.quickSearchSelected)
      .map((portal) => portal.id);

    if (savedDefaults.length > 0) {
      return savedDefaults.slice(0, limit);
    }

    return portals
      .filter((portal) => portal.recommended)
      .slice(0, limit)
      .map((portal) => portal.id);
  });
  const [activeFilter, setActiveFilter] = useState<PortalFilter>('recommended');
  const [isPortalDialogOpen, setIsPortalDialogOpen] = useState(false);
  const [draftPortalIds, setDraftPortalIds] = useState<string[]>([]);
  const [filters, setFilters] = useState<JobPreferencesInput>(initialFilters);
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const [activeSearchRunId, setActiveSearchRunId] = useState<string | null>(
    () =>
      initialProgress && !isTerminalStatus(initialProgress.run.status)
        ? initialProgress.run.id
        : null,
  );
  const [progress, setProgress] =
    useState<JobSearchProgressResponse | null>(initialProgress);
  const [pollingEnabled, setPollingEnabled] = useState(
    () =>
      initialProgress !== null &&
      !isTerminalStatus(initialProgress.run.status),
  );
  const [isCreatingSearch, startCreatingSearch] = useTransition();
  const resumedCreatedRunId = useRef<string | null>(null);

  useEffect(() => {
    if (viewer !== 'guest' || !isReady) return;
    updateGuestSearchSession(filters, progress);
  }, [
    filters,
    isReady,
    progress,
    updateGuestSearchSession,
    viewer,
  ]);

  const guestCustomPortals: SearchPortalOption[] =
    viewer === 'guest'
      ? workspace.customPortals.map((portal) => ({
          id: portal.id,
          name: portal.companyName,
          url: portal.url,
          source: 'private',
          following: false,
          quickSearchSelected: false,
          recommended: false,
          searchable: true,
          coverage: 'partial',
        }))
      : [];

  const allPortals =
    viewer === 'guest' ? [...portals, ...guestCustomPortals] : portals;

  const selectedIds =
    viewer === 'guest'
      ? new Set([
          ...workspace.selectedCatalogPortalIds,
          ...workspace.selectedCustomPortalIds,
        ])
      : new Set(authenticatedSelection);

  const displayedSelectedIds = isPortalDialogOpen
    ? new Set(draftPortalIds)
    : selectedIds;

  const selectedCount = selectedIds.size;
  const draftSelectedCount = draftPortalIds.length;
  const searchInProgress =
    isCreatingSearch || (activeSearchRunId !== null && pollingEnabled);

  useEffect(() => {
    if (
      viewer !== 'authenticated' ||
      initialProgress?.run.status !== JobSearchRunStatus.CREATED ||
      resumedCreatedRunId.current === initialProgress.run.id
    ) {
      return;
    }

    resumedCreatedRunId.current = initialProgress.run.id;

    void requestSearchExecution(initialProgress.run.id).catch((error) => {
      console.error(
        `Failed to resume job search ${initialProgress.run.id}:`,
        error,
      );
      setFeedback(
        error instanceof Error
          ? error.message
          : 'The job search could not resume.',
      );
    });
  }, [initialProgress, viewer]);

  useEffect(() => {
    if (!activeSearchRunId || !pollingEnabled) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFailures = 0;
    const pollingStartedAt = Date.now();
    const searchRunId = activeSearchRunId;

    async function poll() {
      try {
        const response = await fetch(
          `/api/job-search/runs/${encodeURIComponent(searchRunId)}`,
          {
            cache: 'no-store',
          },
        );
        const payload: unknown = await response.json();

        if (!response.ok) {
          throw new Error(
            getResponseMessage(payload) ?? 'Could not load search progress.',
          );
        }

        if (!isProgressResponse(payload)) {
          throw new Error('The search progress response was invalid.');
        }

        if (cancelled) {
          return;
        }

        consecutiveFailures = 0;
        setProgress(payload);

        if (isTerminalStatus(payload.run.status)) {
          setPollingEnabled(false);
          return;
        }

        if (Date.now() - pollingStartedAt >= POLL_TIMEOUT_MS) {
          setFeedback(
            'The search is still running. Refresh the page to check its latest progress.',
          );
          setPollingEnabled(false);
          return;
        }

        timer = setTimeout(poll, POLL_INTERVAL_MS);
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error('Failed to poll job search progress:', error);
        consecutiveFailures += 1;

        if (consecutiveFailures >= 3) {
          setFeedback(
            error instanceof Error
              ? error.message
              : 'Could not load search progress.',
          );
          setPollingEnabled(false);
          return;
        }

        timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    }

    void poll();

    return () => {
      cancelled = true;

      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [activeSearchRunId, pollingEnabled]);

  const visiblePortals = allPortals.filter((portal) => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    const matchesQuery =
      !normalizedQuery ||
      portal.name.toLocaleLowerCase().includes(normalizedQuery) ||
      portal.url.toLocaleLowerCase().includes(normalizedQuery);

    if (!matchesQuery) {
      return false;
    }

    if (activeFilter === 'recommended') {
      return portal.recommended || displayedSelectedIds.has(portal.id);
    }

    if (activeFilter === 'following') {
      return portal.following;
    }

    return true;
  });

  function toggleAuthenticatedPortal(portal: SearchPortalOption) {
    const isSelected = draftPortalIds.includes(portal.id);

    if (!isSelected && draftSelectedCount >= limit) {
      setFeedback(
        `You can search up to ${limit} portals at a time. Remove one before adding another.`,
      );
      return;
    }

    setDraftPortalIds((currentSelection) =>
      isSelected
        ? currentSelection.filter((portalId) => portalId !== portal.id)
        : [...currentSelection, portal.id],
    );

    setFeedback('');
  }

  function toggleGuestPortal(portal: SearchPortalOption) {
    const isSelected = draftPortalIds.includes(portal.id);
    if (!isSelected && draftSelectedCount >= limit) {
      setFeedback(`You can select up to ${limit} portals.`);
      return;
    }
    setDraftPortalIds((current) => isSelected
      ? current.filter((id) => id !== portal.id)
      : [...current, portal.id]);
    setFeedback('');
  }

  function togglePortal(portal: SearchPortalOption) {
    if (viewer === 'guest') {
      toggleGuestPortal(portal);
      return;
    }

    toggleAuthenticatedPortal(portal);
  }

  async function executeSearchRun(searchRunId: string) {
    try {
      await requestSearchExecution(searchRunId);
    } catch (error) {
      console.error(`Failed to execute job search ${searchRunId}:`, error);
      setFeedback(
        error instanceof Error
          ? error.message
          : 'The job search could not run.',
      );
    }
  }

  function startSearch(searchFilters: JobPreferencesInput = filters) {
    if (selectedCount === 0 || searchInProgress) {
      return;
    }

    const portalIds = [...selectedIds];

    setFeedback('');
    if (viewer === 'authenticated') setProgress(null);

    startCreatingSearch(async () => {
      if (viewer === 'guest') {
        const selectedCustomPortalIds = new Set(
          workspace.selectedCustomPortalIds,
        );
        const customPortalIds = workspace.selectedCustomPortalIds;
        const catalogPortalIds = portalIds.filter(
          (portalId) => !selectedCustomPortalIds.has(portalId),
        );

        const result = await searchJobsAsGuest({
          portalIds: catalogPortalIds,
          customPortals: workspace.customPortals
            .filter((portal) => customPortalIds.includes(portal.id))
            .map(({ id, companyName, url }) => ({ id, companyName, url })),
          filters: searchFilters,
        });

        if (!result.ok) {
          setFeedback(result.message);
          return;
        }

        setProgress(result.progress);
        setActiveSearchRunId(null);
        setPollingEnabled(false);
        setFeedback('');
        return;
      }

      const result = await createJobSearchRun({
        portalIds,
        filters: searchFilters,
      });

      if (!result.ok) {
        setFeedback(result.message);
        return;
      }

      setActiveSearchRunId(result.searchRunId);
      setPollingEnabled(true);
      void executeSearchRun(result.searchRunId);
    });
  }

  if (viewer === 'guest' && !isReady) {
    return (
      <div
        aria-label="Loading search portal selection"
        className="h-72 animate-pulse rounded-2xl bg-muted"
      />
    );
  }

  return (
    <>
      {!isPortalDialogOpen && (feedback || storageError) && (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive">
          {feedback || storageError}
        </p>
      )}

      <section className="mb-6 flex flex-col gap-4 overflow-hidden rounded-2xl border border-card-border/80 bg-card p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="font-semibold text-foreground">Search portals</h3>
          <p className="mt-1 text-sm text-muted-foreground">{selectedCount} of {limit} portals selected for this search.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Dialog open={isPortalDialogOpen} onOpenChange={(open) => {
            if (open) {
              setDraftPortalIds([...selectedIds]);
              setFeedback('');
            }
            setIsPortalDialogOpen(open);
          }}>
            <DialogTrigger render={<Button type="button" variant="primary" className="w-full sm:w-auto" disabled={searchInProgress}>Select portals</Button>} />
            <DialogContent className="!flex !h-[90dvh] !w-[calc(100%-3rem)] !max-w-5xl !flex-col !gap-0 !overflow-hidden !p-0">
              <div className="sticky top-0 z-10 border-b border-divider bg-card px-5 py-4 sm:px-6">
                <DialogHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
                    <DialogTitle className="font-semibold">Select portals</DialogTitle>
                    <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-mustard">{draftSelectedCount} of {limit} selected</span>
                  </div>
                  <DialogDescription>Choose portals for this search without changing your Follow settings.</DialogDescription>
                </DialogHeader>
                <div className="relative mt-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search companies or portal URLs" className="pl-9" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {([['recommended', 'Recommended'], ['following', 'Following'], ['all', 'All portals']] as const).map(([value, label]) => <Button key={value} type="button" size="sm" variant={activeFilter === value ? 'primary' : 'outline'} onClick={() => setActiveFilter(value)}>{label}</Button>)}
                </div>
                {(feedback || storageError) && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive">{feedback || storageError}</p>}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {visiblePortals.length === 0 ? <div className="px-6 py-12 text-center"><p className="font-medium text-foreground">No matching portals found</p><p className="mt-1 text-sm text-muted-foreground">Try another search term or portal filter.</p></div> : <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">{visiblePortals.map((portal) => {
                  const selected = displayedSelectedIds.has(portal.id);
                  const disabled = searchInProgress || (!selected && (!portal.searchable || draftSelectedCount >= limit));
                  return <button key={portal.id} type="button" disabled={disabled} onClick={() => togglePortal(portal)} aria-pressed={selected} className={`flex min-w-0 items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-gold/50 bg-gold/10' : 'border-border/50 bg-white hover:bg-muted/50'}`}>
                    <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="font-semibold text-foreground">{portal.name}</span>{portal.following && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Following</span>}{portal.quickSearchSelected && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-mustard">Default</span>}{!portal.searchable && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Coming soon</span>}{portal.coverage === 'partial' && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Partial</span>}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{portal.url}</span></span>
                    <span className={`flex size-6 shrink-0 self-center items-center justify-center rounded border ${selected ? 'border-gold bg-gold text-white' : 'border-border bg-muted text-muted-foreground'}`} aria-hidden="true">{selected && <Check className="size-4" />}</span>
                  </button>;
                })}</div>}
              </div>
              <DialogFooter className="sticky bottom-0 z-10 !mx-0 !mb-0 !shrink-0 !rounded-none !px-5 !py-4 sm:!px-6">
                <Button type="button" variant="outline" onClick={() => setIsPortalDialogOpen(false)}>Cancel</Button>
                <Button type="button" onClick={() => {
                  if (viewer === 'authenticated') {
                    setAuthenticatedSelection(draftPortalIds);
                  } else {
                    const desired = new Set(draftPortalIds);
                    for (const portal of allPortals) {
                      if (selectedIds.has(portal.id) !== desired.has(portal.id)) {
                        const isCustom = workspace.customPortals.some((item) => item.id === portal.id);
                        if (isCustom) toggleCustomPortal(portal.id);
                        else toggleCatalogPortal(portal.id);
                      }
                    }
                  }
                  setFeedback('');
                  setIsPortalDialogOpen(false);
                }}>Done</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </section>

      <SearchJobFilters
        values={filters}
        onChange={setFilters}
        countryOptions={countryOptions}
        disabled={searchInProgress}
        isSearching={searchInProgress}
        hasSelectedPortals={selectedCount > 0}
        canSearchUsingPreferences={jobPreferences !== null}
        onSearch={() => startSearch()}
        onSearchUsingPreferences={() => {
          if (jobPreferences) {
            setFilters({
              ...jobPreferences,
              jobTitles: [...jobPreferences.jobTitles],
              keywords: [...jobPreferences.keywords],
              skills: [...jobPreferences.skills],
              cities: [...jobPreferences.cities],
              workModes: [...jobPreferences.workModes],
              employmentTypes: [...jobPreferences.employmentTypes],
              seniorityLevels: [...jobPreferences.seniorityLevels],
            });
            setFeedback('');
          }
        }}
      />

      {progress && (
        <JobSearchProgress progress={progress} guestMode={viewer === 'guest'} />
      )}
    </>
  );
}
