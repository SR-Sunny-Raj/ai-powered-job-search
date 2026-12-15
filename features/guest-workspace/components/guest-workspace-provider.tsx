'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  GUEST_PORTAL_SEARCH_LIMIT,
  GUEST_WORKSPACE_VERSION,
  GUEST_CUSTOM_PORTAL_LIMIT,
  isGuestWorkspaceState,
  type GuestCustomPortal,
  type GuestSavedJob,
  type GuestWorkspaceMutationResult,
  type GuestWorkspaceState,
} from '@/features/guest-workspace/types';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';
import type { JobSearchProgressResponse } from '@/features/job-search/types';
import { normalizeCareerUrl } from '@/lib/portals/normalize-career-url';

const GUEST_WORKSPACE_STORAGE_KEY = 'ai-job-search:guest-workspace:v1';
const GUEST_WORKSPACE_CHANGE_EVENT = 'ai-job-search:guest-workspace-change';

const STORAGE_READ_ERROR = '__guest_workspace_storage_read_error__';

type AddGuestPortalInput = {
  companyName: string;
  url: string;
  select: boolean;
};

type UpdateGuestPortalInput = {
  portalId: string;
  companyName: string;
  url: string;
};

type GuestWorkspaceContextValue = {
  workspace: GuestWorkspaceState;
  isReady: boolean;
  storageError: string;
  selectedPortalCount: number;
  clearWorkspace: () => GuestWorkspaceMutationResult;
  addCustomPortal: (input: AddGuestPortalInput) => GuestWorkspaceMutationResult;
  updateCustomPortal: (input: UpdateGuestPortalInput) => GuestWorkspaceMutationResult;
  removeCustomPortal: (portalId: string) => GuestWorkspaceMutationResult;
  toggleCatalogPortal: (portalId: string) => GuestWorkspaceMutationResult;
  toggleCustomPortal: (portalId: string) => GuestWorkspaceMutationResult;
  setSelectedPortals: (
    catalogPortalIds: string[],
    customPortalIds: string[],
  ) => GuestWorkspaceMutationResult;
  saveGuestJob: (job: Omit<GuestSavedJob, 'savedAt'>) => GuestWorkspaceMutationResult;
  removeGuestSavedJob: (jobId: string) => GuestWorkspaceMutationResult;
  updateGuestSearchSession: (
    filters: JobPreferencesInput,
    progress: JobSearchProgressResponse | null,
  ) => GuestWorkspaceMutationResult;
};

const GuestWorkspaceContext = createContext<GuestWorkspaceContextValue | null>(
  null,
);

function createEmptyWorkspace(): GuestWorkspaceState {
  return {
    version: GUEST_WORKSPACE_VERSION,
    customPortals: [],
    selectedCatalogPortalIds: [],
    selectedCustomPortalIds: [],
    savedJobs: [],
  };
}

function readStoredWorkspace(storedValue: string | null):
  | {
      ok: true;
      workspace: GuestWorkspaceState;
    }
  | {
      ok: false;
      message: string;
    } {
  if (!storedValue) {
    return {
      ok: true,
      workspace: createEmptyWorkspace(),
    };
  }

  try {
    const parsed: unknown = JSON.parse(storedValue);

    if (!isGuestWorkspaceState(parsed)) {
      return {
        ok: false,
        message:
          'The temporary guest workspace was incompatible and has been reset.',
      };
    }

    return {
      ok: true,
      workspace: parsed,
    };
  } catch (error) {
    console.error('Failed to parse the guest workspace:', error);

    return {
      ok: false,
      message:
        'The temporary guest workspace could not be read and has been reset.',
    };
  }
}

function subscribeToGuestWorkspace(onStoreChange: () => void) {
  window.addEventListener(GUEST_WORKSPACE_CHANGE_EVENT, onStoreChange);

  return () => {
    window.removeEventListener(GUEST_WORKSPACE_CHANGE_EVENT, onStoreChange);
  };
}

function getGuestWorkspaceClientSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(GUEST_WORKSPACE_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to read the guest workspace:', error);
    return STORAGE_READ_ERROR;
  }
}

function getGuestWorkspaceServerSnapshot(): undefined {
  return undefined;
}

function notifyGuestWorkspaceChanged() {
  window.dispatchEvent(new Event(GUEST_WORKSPACE_CHANGE_EVENT));
}

export function GuestWorkspaceProvider({ children }: { children: ReactNode }) {
  const storedValue = useSyncExternalStore(
    subscribeToGuestWorkspace,
    getGuestWorkspaceClientSnapshot,
    getGuestWorkspaceServerSnapshot,
  );

  const [mutationStorageError, setMutationStorageError] = useState('');

  const storedSnapshot = useMemo(() => {
    if (storedValue === undefined) {
      return {
        workspace: createEmptyWorkspace(),
        isReady: false,
        storageError: '',
      };
    }

    if (storedValue === STORAGE_READ_ERROR) {
      return {
        workspace: createEmptyWorkspace(),
        isReady: true,
        storageError:
          'The temporary guest workspace could not be read. Check your browser storage settings.',
      };
    }

    const storedWorkspace = readStoredWorkspace(storedValue);

    if (!storedWorkspace.ok) {
      return {
        workspace: createEmptyWorkspace(),
        isReady: true,
        storageError: storedWorkspace.message,
      };
    }

    return {
      workspace: storedWorkspace.workspace,
      isReady: true,
      storageError: '',
    };
  }, [storedValue]);

  const { workspace, isReady } = storedSnapshot;

  const storageError = mutationStorageError || storedSnapshot.storageError;

  const commitWorkspace = useCallback(
    (nextWorkspace: GuestWorkspaceState): GuestWorkspaceMutationResult => {
      if (!isReady) {
        return {
          ok: false,
          message: 'The guest workspace is still loading. Try again.',
        };
      }

      try {
        window.sessionStorage.setItem(
          GUEST_WORKSPACE_STORAGE_KEY,
          JSON.stringify(nextWorkspace),
        );

        setMutationStorageError('');
        notifyGuestWorkspaceChanged();

        return {
          ok: true,
        };
      } catch (error) {
        console.error('Failed to save the guest workspace:', error);

        const message =
          'The temporary guest workspace could not be saved. Check your browser storage settings.';

        setMutationStorageError(message);

        return {
          ok: false,
          message,
        };
      }
    },
    [isReady],
  );

  const selectedPortalCount =
    workspace.selectedCatalogPortalIds.length +
    workspace.selectedCustomPortalIds.length;

  const addCustomPortal = useCallback(
    ({
      companyName: companyNameInput,
      url,
      select,
    }: AddGuestPortalInput): GuestWorkspaceMutationResult => {
      const companyName = companyNameInput.trim();

      if (!companyName) {
        return {
          ok: false,
          message: 'Enter a company name.',
        };
      }

      if (companyName.length > 120) {
        return {
          ok: false,
          message: 'Company name must be 120 characters or fewer.',
        };
      }

      if (workspace.customPortals.length >= GUEST_CUSTOM_PORTAL_LIMIT) {
        return {
          ok: false,
          message: `A guest session can contain up to ${GUEST_CUSTOM_PORTAL_LIMIT} custom portals.`,
        };
      }

      const normalizedUrl = normalizeCareerUrl(url);

      if (!normalizedUrl.ok) {
        return {
          ok: false,
          message: normalizedUrl.error,
        };
      }

      const duplicatePortal = workspace.customPortals.some(
        (portal) => portal.url === normalizedUrl.canonicalUrl,
      );

      if (duplicatePortal) {
        return {
          ok: false,
          message: 'This custom portal is already in your guest workspace.',
        };
      }

      if (select && selectedPortalCount >= GUEST_PORTAL_SEARCH_LIMIT) {
        return {
          ok: false,
          message: `Guests can select up to ${GUEST_PORTAL_SEARCH_LIMIT} portals for one search.`,
        };
      }

      const nextPortal: GuestCustomPortal = {
        id: crypto.randomUUID(),
        companyName,
        url: normalizedUrl.canonicalUrl,
        createdAt: new Date().toISOString(),
      };

      return commitWorkspace({
        ...workspace,
        customPortals: [...workspace.customPortals, nextPortal],
        selectedCustomPortalIds: select
          ? [...workspace.selectedCustomPortalIds, nextPortal.id]
          : workspace.selectedCustomPortalIds,
      });
    },
    [commitWorkspace, selectedPortalCount, workspace],
  );

  const removeCustomPortal = useCallback(
    (portalId: string): GuestWorkspaceMutationResult => {
      const portalExists = workspace.customPortals.some(
        (portal) => portal.id === portalId,
      );

      if (!portalExists) {
        return {
          ok: false,
          message: 'This custom portal is no longer available.',
        };
      }

      return commitWorkspace({
        ...workspace,
        customPortals: workspace.customPortals.filter(
          (portal) => portal.id !== portalId,
        ),
        selectedCustomPortalIds: workspace.selectedCustomPortalIds.filter(
          (selectedPortalId) => selectedPortalId !== portalId,
        ),
      });
    },
    [commitWorkspace, workspace],
  );

  const updateCustomPortal = useCallback(
    ({
      portalId,
      companyName: companyNameInput,
      url,
    }: UpdateGuestPortalInput): GuestWorkspaceMutationResult => {
      const currentPortal = workspace.customPortals.find(
        (portal) => portal.id === portalId,
      );
      if (!currentPortal) {
        return { ok: false, message: 'This custom portal is no longer available.' };
      }

      const companyName = companyNameInput.trim();
      if (!companyName) return { ok: false, message: 'Enter a company name.' };
      if (companyName.length > 120) {
        return { ok: false, message: 'Company name must be 120 characters or fewer.' };
      }

      const normalizedUrl = normalizeCareerUrl(url);
      if (!normalizedUrl.ok) {
        return { ok: false, message: normalizedUrl.error };
      }

      const duplicatePortal = workspace.customPortals.some(
        (portal) => portal.id !== portalId && portal.url === normalizedUrl.canonicalUrl,
      );
      if (duplicatePortal) {
        return { ok: false, message: 'This career URL is already in your guest workspace.' };
      }

      return commitWorkspace({
        ...workspace,
        customPortals: workspace.customPortals.map((portal) =>
          portal.id === portalId
            ? { ...portal, companyName, url: normalizedUrl.canonicalUrl }
            : portal,
        ),
      });
    },
    [commitWorkspace, workspace],
  );

  const toggleCatalogPortal = useCallback(
    (portalId: string): GuestWorkspaceMutationResult => {
      const isSelected = workspace.selectedCatalogPortalIds.includes(portalId);

      if (isSelected) {
        return commitWorkspace({
          ...workspace,
          selectedCatalogPortalIds: workspace.selectedCatalogPortalIds.filter(
            (selectedPortalId) => selectedPortalId !== portalId,
          ),
        });
      }

      if (selectedPortalCount >= GUEST_PORTAL_SEARCH_LIMIT) {
        return {
          ok: false,
          message: `Guests can select up to ${GUEST_PORTAL_SEARCH_LIMIT} portals for one search.`,
        };
      }

      return commitWorkspace({
        ...workspace,
        selectedCatalogPortalIds: [
          ...workspace.selectedCatalogPortalIds,
          portalId,
        ],
      });
    },
    [commitWorkspace, selectedPortalCount, workspace],
  );

  const toggleCustomPortal = useCallback(
    (portalId: string): GuestWorkspaceMutationResult => {
      const portalExists = workspace.customPortals.some(
        (portal) => portal.id === portalId,
      );

      if (!portalExists) {
        return {
          ok: false,
          message: 'This custom portal is no longer available.',
        };
      }

      const isSelected = workspace.selectedCustomPortalIds.includes(portalId);

      if (isSelected) {
        return commitWorkspace({
          ...workspace,
          selectedCustomPortalIds: workspace.selectedCustomPortalIds.filter(
            (selectedPortalId) => selectedPortalId !== portalId,
          ),
        });
      }

      if (selectedPortalCount >= GUEST_PORTAL_SEARCH_LIMIT) {
        return {
          ok: false,
          message: `Guests can select up to ${GUEST_PORTAL_SEARCH_LIMIT} portals for one search.`,
        };
      }

      return commitWorkspace({
        ...workspace,
        selectedCustomPortalIds: [
          ...workspace.selectedCustomPortalIds,
          portalId,
        ],
      });
    },
    [commitWorkspace, selectedPortalCount, workspace],
  );

  const setSelectedPortals = useCallback(
    (
      catalogPortalIds: string[],
      customPortalIds: string[],
    ): GuestWorkspaceMutationResult => {
      const validCustomIds = new Set(
        workspace.customPortals.map((portal) => portal.id),
      );
      const uniqueCatalogIds = [...new Set(catalogPortalIds)];
      const uniqueCustomIds = [...new Set(customPortalIds)].filter((id) =>
        validCustomIds.has(id),
      );

      if (
        uniqueCatalogIds.length + uniqueCustomIds.length >
        GUEST_PORTAL_SEARCH_LIMIT
      ) {
        return {
          ok: false,
          message: `Guests can select up to ${GUEST_PORTAL_SEARCH_LIMIT} portals for one search.`,
        };
      }

      return commitWorkspace({
        ...workspace,
        selectedCatalogPortalIds: uniqueCatalogIds,
        selectedCustomPortalIds: uniqueCustomIds,
      });
    },
    [commitWorkspace, workspace],
  );

  const saveGuestJob = useCallback(
    (job: Omit<GuestSavedJob, 'savedAt'>): GuestWorkspaceMutationResult => {
      const savedJobs = workspace.savedJobs ?? [];
      if (savedJobs.some((savedJob) => savedJob.id === job.id)) {
        return { ok: true };
      }

      if (savedJobs.length >= 100) {
        return { ok: false, message: 'This guest session can save up to 100 jobs.' };
      }

      try {
        if (new URL(job.applicationUrl).protocol !== 'https:') {
          return { ok: false, message: 'This job link is not valid.' };
        }
      } catch {
        return { ok: false, message: 'This job link is not valid.' };
      }

      return commitWorkspace({
        ...workspace,
        savedJobs: [{ ...job, savedAt: new Date().toISOString() }, ...savedJobs],
      });
    },
    [commitWorkspace, workspace],
  );

  const removeGuestSavedJob = useCallback(
    (jobId: string): GuestWorkspaceMutationResult =>
      commitWorkspace({
        ...workspace,
        savedJobs: (workspace.savedJobs ?? []).filter((job) => job.id !== jobId),
      }),
    [commitWorkspace, workspace],
  );

  const updateGuestSearchSession = useCallback(
    (
      filters: JobPreferencesInput,
      progress: JobSearchProgressResponse | null,
    ): GuestWorkspaceMutationResult => {
      if (
        workspace.searchFilters === filters &&
        workspace.searchProgress === progress
      ) {
        return { ok: true };
      }

      return commitWorkspace({
        ...workspace,
        searchFilters: filters,
        searchProgress: progress,
      });
    },
    [commitWorkspace, workspace],
  );

  const clearWorkspace = useCallback(
    (): GuestWorkspaceMutationResult => commitWorkspace(createEmptyWorkspace()),
    [commitWorkspace],
  );

  const contextValue = useMemo<GuestWorkspaceContextValue>(
    () => ({
      workspace,
      isReady,
      storageError,
      selectedPortalCount,
      addCustomPortal,
      updateCustomPortal,
      removeCustomPortal,
      toggleCatalogPortal,
      toggleCustomPortal,
      setSelectedPortals,
      saveGuestJob,
      removeGuestSavedJob,
      updateGuestSearchSession,
      clearWorkspace,
    }),
    [
      addCustomPortal,
      clearWorkspace,
      isReady,
      removeCustomPortal,
      removeGuestSavedJob,
      saveGuestJob,
      selectedPortalCount,
      storageError,
      updateGuestSearchSession,
      toggleCatalogPortal,
      toggleCustomPortal,
      setSelectedPortals,
      updateCustomPortal,
      workspace,
    ],
  );

  return (
    <GuestWorkspaceContext.Provider value={contextValue}>
      {children}
    </GuestWorkspaceContext.Provider>
  );
}

export function useGuestWorkspace(): GuestWorkspaceContextValue {
  const context = useContext(GuestWorkspaceContext);

  if (!context) {
    throw new Error(
      'useGuestWorkspace must be used inside GuestWorkspaceProvider.',
    );
  }

  return context;
}
