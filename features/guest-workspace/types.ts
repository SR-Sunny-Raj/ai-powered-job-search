export const GUEST_WORKSPACE_VERSION = 1 as const;
export const GUEST_PORTAL_SEARCH_LIMIT = 5;
export const GUEST_CUSTOM_PORTAL_LIMIT = 25;

export type GuestCustomPortal = {
  id: string;
  companyName: string;
  url: string;
  createdAt: string;
};

export type GuestWorkspaceState = {
  version: typeof GUEST_WORKSPACE_VERSION;
  customPortals: GuestCustomPortal[];
  selectedCatalogPortalIds: string[];
  selectedCustomPortalIds: string[];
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
    isStringArray(value.selectedCustomPortalIds)
  );
}
