import {
  PortalStatus,
  type PortalStatus as PortalStatusValue,
} from '@/app/generated/prisma/enums';

export const SEARCHABLE_PORTAL_STATUSES = [
  PortalStatus.SUPPORTED,
  PortalStatus.PARTIAL,
] as const;

export function isSearchablePortalStatus(status: PortalStatusValue) {
  return status !== PortalStatus.NEEDS_REVIEW;
}
