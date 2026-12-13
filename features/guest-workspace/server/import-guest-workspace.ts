'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';
import {
  GUEST_CUSTOM_PORTAL_LIMIT,
  GUEST_PORTAL_SEARCH_LIMIT,
  isGuestWorkspaceState,
  type GuestWorkspaceImportResult,
} from '@/features/guest-workspace/types';
import { normalizeCareerUrl } from '@/lib/portals/normalize-career-url';

type NormalizedCustomPortal = {
  clientId: string;
  companyName: string;
  canonicalUrl: string;
};

export async function importGuestWorkspace(
  input: unknown,
): Promise<GuestWorkspaceImportResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to save this guest workspace.',
    };
  }

  if (!isGuestWorkspaceState(input)) {
    return {
      ok: false,
      message: 'The guest workspace data was invalid or incompatible.',
    };
  }

  if (input.customPortals.length > GUEST_CUSTOM_PORTAL_LIMIT) {
    return {
      ok: false,
      message: `A guest workspace can contain up to ${GUEST_CUSTOM_PORTAL_LIMIT} custom portals.`,
    };
  }

  const selectedCatalogPortalIds = input.selectedCatalogPortalIds;
  const selectedCustomPortalIds = input.selectedCustomPortalIds;

  if (
    new Set(selectedCatalogPortalIds).size !==
      selectedCatalogPortalIds.length ||
    new Set(selectedCustomPortalIds).size !== selectedCustomPortalIds.length
  ) {
    return {
      ok: false,
      message: 'The guest portal selection contained duplicate entries.',
    };
  }

  if (
    selectedCatalogPortalIds.length + selectedCustomPortalIds.length >
    GUEST_PORTAL_SEARCH_LIMIT
  ) {
    return {
      ok: false,
      message: `A guest workspace can select up to ${GUEST_PORTAL_SEARCH_LIMIT} portals.`,
    };
  }

  const customPortalIds = input.customPortals.map((portal) => portal.id);

  if (new Set(customPortalIds).size !== customPortalIds.length) {
    return {
      ok: false,
      message: 'The guest custom portal list contained duplicate entries.',
    };
  }

  const customPortalIdSet = new Set(customPortalIds);

  if (
    selectedCustomPortalIds.some((portalId) => !customPortalIdSet.has(portalId))
  ) {
    return {
      ok: false,
      message:
        'A selected custom portal was missing from the guest portal library.',
    };
  }

  const normalizedCustomPortals: NormalizedCustomPortal[] = [];

  for (const portal of input.customPortals) {
    const companyName = portal.companyName.trim();

    if (!companyName || companyName.length > 120) {
      return {
        ok: false,
        message:
          'Every custom portal must have a company name of 120 characters or fewer.',
      };
    }

    const normalizedUrl = normalizeCareerUrl(portal.url);

    if (!normalizedUrl.ok) {
      return {
        ok: false,
        message: normalizedUrl.error,
      };
    }

    normalizedCustomPortals.push({
      clientId: portal.id,
      companyName,
      canonicalUrl: normalizedUrl.canonicalUrl,
    });
  }

  const canonicalUrls = normalizedCustomPortals.map(
    (portal) => portal.canonicalUrl,
  );

  if (new Set(canonicalUrls).size !== canonicalUrls.length) {
    return {
      ok: false,
      message: 'The guest custom portal list contained duplicate URLs.',
    };
  }

  const validCatalogPortals =
    selectedCatalogPortalIds.length === 0
      ? []
      : await prisma.careerPortal.findMany({
          where: {
            id: {
              in: selectedCatalogPortalIds,
            },
            companyId: {
              not: null,
            },
          },
          select: {
            id: true,
          },
        });

  if (validCatalogPortals.length !== selectedCatalogPortalIds.length) {
    return {
      ok: false,
      message: 'One or more selected catalog portals are no longer available.',
    };
  }

  const selectedCustomPortalIdSet = new Set(selectedCustomPortalIds);
  const userId = session.user.id;

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (normalizedCustomPortals.length > 0) {
        await tx.careerPortal.createMany({
          data: normalizedCustomPortals.map((portal) => ({
            canonicalUrl: portal.canonicalUrl,
          })),
          skipDuplicates: true,
        });
      }

      const storedCustomPortals =
        canonicalUrls.length === 0
          ? []
          : await tx.careerPortal.findMany({
              where: {
                canonicalUrl: {
                  in: canonicalUrls,
                },
              },
              select: {
                id: true,
                canonicalUrl: true,
              },
            });

      const portalIdByUrl = new Map(
        storedCustomPortals.map((portal) => [portal.canonicalUrl, portal.id]),
      );

      const privatePortalEntries: {
        userId: string;
        portalId: string;
        companyName: string;
      }[] = [];

      const selectedCustomDatabaseIds: string[] = [];

      for (const portal of normalizedCustomPortals) {
        const portalId = portalIdByUrl.get(portal.canonicalUrl);

        if (!portalId) {
          throw new Error(
            `Imported portal was not found: ${portal.canonicalUrl}`,
          );
        }

        privatePortalEntries.push({
          userId,
          portalId,
          companyName: portal.companyName,
        });

        if (selectedCustomPortalIdSet.has(portal.clientId)) {
          selectedCustomDatabaseIds.push(portalId);
        }
      }

      const addedPrivateEntries =
        privatePortalEntries.length === 0
          ? {
              count: 0,
            }
          : await tx.privatePortalEntry.createMany({
              data: privatePortalEntries,
              skipDuplicates: true,
            });

      const followedPortalIds = [
        ...new Set([...selectedCatalogPortalIds, ...selectedCustomDatabaseIds]),
      ];

      const addedFollows =
        followedPortalIds.length === 0
          ? {
              count: 0,
            }
          : await tx.portalFollow.createMany({
              data: followedPortalIds.map((portalId) => ({
                userId,
                portalId,
              })),
              skipDuplicates: true,
            });

      return {
        privateEntryCount: addedPrivateEntries.count,
        followCount: addedFollows.count,
      };
    });

    revalidatePath('/dashboard');
    revalidatePath('/portals');

    return {
      ok: true,
      message: `Guest workspace saved. Added ${result.privateEntryCount} custom portal entries and ${result.followCount} selected portals to your account.`,
    };
  } catch (error) {
    console.error('Failed to import the guest workspace:', error);

    return {
      ok: false,
      message:
        'We could not save the guest workspace. Your temporary data is still available in this browser tab.',
    };
  }
}
