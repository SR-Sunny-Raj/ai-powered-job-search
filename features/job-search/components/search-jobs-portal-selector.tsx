'use client';

import { Check, Search } from 'lucide-react';
import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { JobSearchRunStatus } from '@/app/generated/prisma/enums';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import { JobSearchProgress } from '@/features/job-search/components/job-search-progress';
import {
  createJobSearchRun,
  searchJobsAsGuest,
} from '@/features/job-search/server/actions';
import { hasSearchTextFilters } from '@/features/job-search/matching/has-configured-preferences';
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

type PortalFilter =
  | 'recommended'
  | 'following'
  | 'selected'
  | 'quickSearch'
  | 'previouslySelected'
  | 'all';

const portalLimits = {
  guest: 15,
  authenticated: 30,
} as const;

const POLL_INTERVAL_MS = 1_500;
const SLOW_POLL_INTERVAL_MS = 3_000;
const SLOW_POLL_AFTER_MS = 180_000;

function clonePreferences(
  preferences: JobPreferencesInput,
): JobPreferencesInput {
  return {
    ...preferences,
    jobTitles: [...preferences.jobTitles],
    keywords: [...preferences.keywords],
    skills: [...preferences.skills],
    cities: [...preferences.cities],
    workModes: [...preferences.workModes],
    employmentTypes: [...preferences.employmentTypes],
    seniorityLevels: [...preferences.seniorityLevels],
  };
}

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
          ? (workspace.searchFilters ?? props.initialFilters)
          : props.initialFilters
      }
      initialProgress={
        props.viewer === 'guest'
          ? (workspace.searchProgress ?? props.initialProgress)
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
    setSelectedPortals,
    updateGuestSearchSession,
  } = useGuestWorkspace();

  const limit = portalLimits[viewer];

  const [authenticatedSelection, setAuthenticatedSelection] = useState(() => {
    const searchableIds = new Set(
      portals.filter((portal) => portal.searchable).map((portal) => portal.id),
    );
    const previousRunIds = (initialProgress?.portals ?? [])
      .map((portal) => portal.portalId)
      .filter((id) => searchableIds.has(id));

    if (previousRunIds.length > 0) {
      return previousRunIds.slice(0, limit);
    }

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
  const [progress, setProgress] = useState<JobSearchProgressResponse | null>(
    initialProgress,
  );
  const [pollingEnabled, setPollingEnabled] = useState(
    () =>
      initialProgress !== null && !isTerminalStatus(initialProgress.run.status),
  );
  const [isCreatingSearch, startCreatingSearch] = useTransition();
  const resumedCreatedRunId = useRef<string | null>(null);
  const authDraftHydrated = useRef(false);

  useEffect(() => {
    if (viewer !== 'authenticated' || authDraftHydrated.current) {
      return;
    }

    authDraftHydrated.current = true;

    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) {
        return;
      }

      try {
        const raw = window.sessionStorage.getItem('search-jobs-auth-draft-v1');

        if (!raw) {
          return;
        }

        const parsed = JSON.parse(raw) as {
          portalIds?: unknown;
          filters?: unknown;
        };

        if (Array.isArray(parsed.portalIds)) {
          const searchableIds = new Set(
            portals
              .filter((portal) => portal.searchable)
              .map((portal) => portal.id),
          );
          const restoredIds = parsed.portalIds
            .filter(
              (id): id is string =>
                typeof id === 'string' && searchableIds.has(id),
            )
            .slice(0, limit);

          if (restoredIds.length > 0) {
            setAuthenticatedSelection(restoredIds);
          }
        }

        if (isRecord(parsed.filters)) {
          setFilters((current) => ({
            ...current,
            ...(parsed.filters as Partial<JobPreferencesInput>),
          }));
        }
      } catch {
        // Ignore invalid sessionStorage data.
      }
    });

    return () => {
      cancelled = true;
    };
  }, [limit, portals, viewer]);

  useEffect(() => {
    if (viewer !== 'authenticated' || !authDraftHydrated.current) {
      return;
    }

    try {
      window.sessionStorage.setItem(
        'search-jobs-auth-draft-v1',
        JSON.stringify({
          portalIds: authenticatedSelection,
          filters,
        }),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [authenticatedSelection, filters, viewer]);

  useEffect(() => {
    if (viewer !== 'guest' || !isReady) return;
    updateGuestSearchSession(filters, progress);
  }, [filters, isReady, progress, updateGuestSearchSession, viewer]);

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

  const previouslySelectedIds = (() => {
    const sourcePortals = (progress ?? initialProgress)?.portals ?? [];
    const searchableById = new Set(
      allPortals
        .filter((portal) => portal.searchable)
        .map((portal) => portal.id),
    );

    return sourcePortals
      .map((portal) => portal.portalId)
      .filter(
        (id, index, list) =>
          searchableById.has(id) && list.indexOf(id) === index,
      )
      .slice(0, limit);
  })();
  const previouslySelectedSet = new Set(previouslySelectedIds);
  const quickSearchPortalIds = allPortals
    .filter((portal) => portal.searchable && portal.quickSearchSelected)
    .map((portal) => portal.id)
    .slice(0, limit);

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
          setFeedback('');
          return;
        }

        const nextInterval =
          Date.now() - pollingStartedAt >= SLOW_POLL_AFTER_MS
            ? SLOW_POLL_INTERVAL_MS
            : POLL_INTERVAL_MS;

        timer = setTimeout(poll, nextInterval);
      } catch (error) {
        if (cancelled) {
          return;
        }

        console.error('Failed to poll job search progress:', error);
        consecutiveFailures += 1;

        if (consecutiveFailures >= 8) {
          setFeedback(
            error instanceof Error
              ? error.message
              : 'Could not load search progress.',
          );
          setPollingEnabled(false);
          return;
        }

        timer = setTimeout(poll, SLOW_POLL_INTERVAL_MS);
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

  const deferredFilter = useDeferredValue(activeFilter);
  const deferredQuery = useDeferredValue(query);

  const visiblePortals = allPortals.filter((portal) => {
    const normalizedQuery = deferredQuery.trim().toLocaleLowerCase();

    const matchesQuery =
      !normalizedQuery ||
      portal.name.toLocaleLowerCase().includes(normalizedQuery) ||
      portal.url.toLocaleLowerCase().includes(normalizedQuery);

    if (!matchesQuery) {
      return false;
    }

    if (deferredFilter === 'recommended') {
      return portal.recommended || displayedSelectedIds.has(portal.id);
    }

    if (deferredFilter === 'following') {
      return portal.following;
    }

    if (deferredFilter === 'selected') {
      return displayedSelectedIds.has(portal.id);
    }

    if (deferredFilter === 'quickSearch') {
      return portal.quickSearchSelected;
    }

    if (deferredFilter === 'previouslySelected') {
      return previouslySelectedSet.has(portal.id);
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
    setDraftPortalIds((current) =>
      isSelected
        ? current.filter((id) => id !== portal.id)
        : [...current, portal.id],
    );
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

  function startSearch(
    searchFilters: JobPreferencesInput = filters,
    overridePortalIds?: string[],
  ) {
    const portalIds = overridePortalIds ?? [...selectedIds];

    if (portalIds.length === 0 || searchInProgress) {
      return;
    }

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

  const canRunQuickSearch =
    viewer === 'authenticated' &&
    quickSearchPortalIds.length > 0 &&
    jobPreferences !== null &&
    hasSearchTextFilters(jobPreferences);

  const modalFilterOptions: readonly (readonly [PortalFilter, string])[] =
    viewer === 'authenticated'
      ? [
          ['recommended', 'Recommended'],
          ['following', 'Following'],
          ['quickSearch', 'Quick search'],
          ['previouslySelected', 'Recent'],
          ['all', 'All portals'],
        ]
      : [
          ['recommended', 'Recommended'],
          ['selected', 'Selected'],
          ['previouslySelected', 'Recent'],
          ['all', 'All portals'],
        ];

  function handleQuickSearch() {
    if (!canRunQuickSearch || !jobPreferences || searchInProgress) {
      return;
    }

    const nextFilters = clonePreferences(jobPreferences);
    setAuthenticatedSelection(quickSearchPortalIds);
    setFilters(nextFilters);
    startSearch(nextFilters, quickSearchPortalIds);
  }

  return (
    <>
      {!isPortalDialogOpen && (feedback || storageError) && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive"
        >
          {feedback || storageError}
        </p>
      )}

      <section className="mb-6 flex flex-col gap-4 overflow-hidden rounded-2xl border border-card-border/80 bg-card p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 className="font-semibold text-foreground">Search portals</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {selectedCount} of {limit} portals selected for this search.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
          {viewer === 'authenticated' && (
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              disabled={searchInProgress || !canRunQuickSearch}
              title={
                !canRunQuickSearch
                  ? 'Star at least one portal on Portals and add a job title, keyword, or skill in Job preferences to use Quick search.'
                  : 'Search your starred quick-search portals using your saved preferences'
              }
              onClick={handleQuickSearch}
            >
              Quick search
            </Button>
          )}
          <Dialog
            open={isPortalDialogOpen}
            onOpenChange={(open) => {
              if (open) {
                setDraftPortalIds([...selectedIds]);
                setFeedback('');
              }
              setIsPortalDialogOpen(open);
            }}
          >
            <DialogTrigger
              render={
                <Button
                  type="button"
                  variant="primary"
                  className="w-full sm:w-auto"
                  disabled={searchInProgress}
                >
                  Select portals
                </Button>
              }
            />
            <DialogContent className="flex! h-[95dvh]! sm:h-[90dvh]! w-[calc(100%-3rem)]! max-w-5xl! flex-col! gap-0! overflow-hidden! p-0!">
              <div className="shrink-0 border-b border-divider bg-card px-5 py-4 sm:px-6">
                <DialogHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
                    <DialogTitle className="font-semibold">
                      Select portals
                    </DialogTitle>
                    <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-mustard">
                      {draftSelectedCount} of {limit} selected
                    </span>
                  </div>
                  <DialogDescription>
                    Choose portals for this search without changing your Follow
                    settings.
                  </DialogDescription>
                </DialogHeader>
                <div className="relative mt-4">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search companies or portal URLs"
                    className="pl-9"
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {modalFilterOptions.map(([value, label]) => (
                    <Button
                      key={value}
                      type="button"
                      size="sm"
                      className="h-6! duration-75 sm:h-7!"
                      variant={activeFilter === value ? 'primary' : 'outline'}
                      onClick={() => {
                        setActiveFilter(value);

                        if (
                          value === 'quickSearch' &&
                          quickSearchPortalIds.length > 0
                        ) {
                          setDraftPortalIds(quickSearchPortalIds);
                          setFeedback('');
                        }

                        if (
                          value === 'previouslySelected' &&
                          previouslySelectedIds.length > 0
                        ) {
                          setDraftPortalIds(previouslySelectedIds);
                          setFeedback('');
                        }
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                {(feedback || storageError) && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive"
                  >
                    {feedback || storageError}
                  </p>
                )}
              </div>
              <div
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-gutter-stable"
                onPointerDown={(event) => event.stopPropagation()}
              >
                {visiblePortals.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="font-medium text-foreground">
                      No matching portals found
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Try another search term or portal filter.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
                    {visiblePortals.map((portal) => {
                      const selected = displayedSelectedIds.has(portal.id);
                      const disabled =
                        searchInProgress ||
                        (!selected &&
                          (!portal.searchable || draftSelectedCount >= limit));
                      return (
                        <button
                          key={portal.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => togglePortal(portal)}
                          aria-pressed={selected}
                          className={`flex min-w-0 items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-gold/50 bg-gold/10' : 'border-border/50 bg-white hover:bg-muted/50'}`}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-foreground">
                                {portal.name}
                              </span>
                              {portal.following && (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  Following
                                </span>
                              )}
                              {portal.quickSearchSelected && (
                                <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-mustard">
                                  Default
                                </span>
                              )}
                              {!portal.searchable && (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  Coming soon
                                </span>
                              )}
                              {portal.coverage === 'partial' && (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  Partial
                                </span>
                              )}
                            </span>
                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                              {portal.url}
                            </span>
                          </span>
                          <span
                            className={`flex size-6 shrink-0 self-center items-center justify-center rounded border ${selected ? 'border-gold bg-gold text-white' : 'border-border bg-muted text-muted-foreground'}`}
                            aria-hidden="true"
                          >
                            {selected && <Check className="size-4" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <DialogFooter className="mx-0! mb-0! shrink-0! flex-col! gap-1.75! rounded-none! px-5! py-3! sm:flex-row! sm:gap-2! sm:px-6! sm:py-4!">
                <Button
                  type="button"
                  variant="outline"
                  className="sm:mr-auto"
                  disabled={draftSelectedCount === 0}
                  onClick={() => {
                    setDraftPortalIds([]);
                    setFeedback('');
                  }}
                >
                  Clear selection
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsPortalDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (viewer === 'authenticated') {
                      setAuthenticatedSelection(draftPortalIds);
                    } else {
                      const customIdSet = new Set(
                        workspace.customPortals.map((item) => item.id),
                      );
                      const nextCatalogIds = draftPortalIds.filter(
                        (id) => !customIdSet.has(id),
                      );
                      const nextCustomIds = draftPortalIds.filter((id) =>
                        customIdSet.has(id),
                      );
                      const updateResult = setSelectedPortals(
                        nextCatalogIds,
                        nextCustomIds,
                      );

                      if (!updateResult.ok) {
                        setFeedback(updateResult.message);
                        return;
                      }
                    }
                    setFeedback('');
                    setIsPortalDialogOpen(false);
                  }}
                >
                  Done
                </Button>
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
        showUsePreferences={viewer === 'authenticated'}
        onSearch={() => startSearch()}
        onSearchUsingPreferences={() => {
          if (jobPreferences) {
            setFilters(clonePreferences(jobPreferences));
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
