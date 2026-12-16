'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PortalProvider, PortalStatus } from '@/app/generated/prisma/enums';
import { probeStructuredWebPortal } from '@/features/job-search/providers/structured-web';
import { ProviderAdapterError } from '@/features/job-search/providers/types';
import { discoverPortalAdapterWithAi } from '@/features/portals/server/discover-portal-adapter-with-ai';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';
import { detectJobProvider } from '@/lib/portals/detect-job-provider';
import { isHostedAtsProviderKey } from '@/lib/portals/hosted-ats-registry';
import { isSearchablePortalStatus } from '@/lib/portals/is-searchable-portal-status';
import { normalizeCareerUrl } from '@/lib/portals/normalize-career-url';

type PrivatePortalMutationResult =
  | {
      ok: true;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export type QuickSearchPortalActionResult =
  | {
      ok: true;
      selected: boolean;
      selectedCount: number;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

const MAX_QUICK_SEARCH_PORTALS = 10;

function refreshPortalViews() {
  revalidatePath('/dashboard');
  revalidatePath('/portals');
  revalidatePath('/search-jobs');
}

async function resolvePrivatePortalConfiguration(
  canonicalUrl: string,
  companyName: string,
  { forceReprobe = false }: { forceReprobe?: boolean } = {},
) {
  const detectedProvider = detectJobProvider(canonicalUrl);

  if (detectedProvider) {
    return {
      ...detectedProvider,
      status: isHostedAtsProviderKey(detectedProvider.providerKey)
        ? PortalStatus.PARTIAL
        : PortalStatus.SUPPORTED,
    };
  }

  const existingPortal = await prisma.careerPortal.findUnique({
    where: { canonicalUrl },
    select: {
      status: true,
      provider: true,
      providerKey: true,
    },
  });

  if (
    !forceReprobe &&
    existingPortal &&
    isSearchablePortalStatus(existingPortal.status) &&
    existingPortal.provider &&
    existingPortal.providerKey?.trim()
  ) {
    console.info(
      `Portal ${canonicalUrl} is already searchable (${existingPortal.status} / ${existingPortal.provider}); skipping probe.`,
    );
    return null;
  }

  try {
    const hasStructuredJobs = await probeStructuredWebPortal({
      careerUrl: canonicalUrl,
      companyName,
      signal: AbortSignal.timeout(15_000),
    });

    if (hasStructuredJobs) {
      return {
        canonicalUrl,
        provider: PortalProvider.STRUCTURED_WEB,
        providerKey: canonicalUrl,
        status: PortalStatus.PARTIAL,
      };
    }

    console.info(
      `Structured portal probe found 0 jobs for ${canonicalUrl}; trying AI adapter discovery.`,
    );
    return discoverPortalAdapterWithAi({ canonicalUrl, companyName });
  } catch (error) {
    if (error instanceof ProviderAdapterError) {
      console.info(
        `Structured portal probe failed (${error.code}) for ${canonicalUrl}; trying AI adapter discovery.`,
      );
      const discovered = await discoverPortalAdapterWithAi({
        canonicalUrl,
        companyName,
      });

      if (discovered) {
        return discovered;
      }

      if (
        error.code === 'UNSUPPORTED_PROVIDER' ||
        error.code === 'INVALID_CONFIGURATION' ||
        error.code === 'PROVIDER_NOT_FOUND'
      ) {
        return null;
      }

      return {
        canonicalUrl,
        provider: PortalProvider.STRUCTURED_WEB,
        providerKey: canonicalUrl,
        status: PortalStatus.PARTIAL,
      };
    }

    throw error;
  }
}

export async function setQuickSearchPortal(input: {
  portalId: string;
  selected: boolean;
}): Promise<QuickSearchPortalActionResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to update quick search.',
    };
  }

  const portalId = input.portalId.trim();

  if (!portalId || typeof input.selected !== 'boolean') {
    return {
      ok: false,
      message: 'Select a valid portal.',
    };
  }

  try {
    if (!input.selected) {
      await prisma.quickSearchPortal.deleteMany({
        where: {
          userId: session.user.id,
          portalId,
        },
      });

      refreshPortalViews();

      return {
        ok: true,
        selected: false,
        selectedCount: 0,
        message: 'Removed from default quick search.',
      };
    }

    const [portal, existingSelections] = await Promise.all([
      prisma.careerPortal.findFirst({
        where: {
          id: portalId,
          OR: [
            { companyId: { not: null } },
            {
              privatePortalEntries: {
                some: {
                  userId: session.user.id,
                },
              },
            },
          ],
        },
        select: {
          id: true,
        },
      }),
      prisma.quickSearchPortal.findMany({
        where: {
          userId: session.user.id,
        },
        select: {
          portalId: true,
        },
      }),
    ]);

    if (!portal) {
      return {
        ok: false,
        message:
          'This portal is not available in your library or the shared catalog.',
      };
    }

    const alreadySelected = existingSelections.some(
      (selection) => selection.portalId === portalId,
    );

    if (
      !alreadySelected &&
      existingSelections.length >= MAX_QUICK_SEARCH_PORTALS
    ) {
      return {
        ok: false,
        message:
          'You already have 10 default quick-search portals. Remove one before adding another.',
      };
    }

    if (!alreadySelected) {
      await prisma.quickSearchPortal.createMany({
        data: [
          {
            userId: session.user.id,
            portalId,
          },
        ],
        skipDuplicates: true,
      });
    }

    const selectedCount = alreadySelected
      ? existingSelections.length
      : existingSelections.length + 1;

    refreshPortalViews();

    return {
      ok: true,
      selected: true,
      selectedCount,
      message: `Added to default quick search. ${selectedCount} of ${MAX_QUICK_SEARCH_PORTALS} selected.`,
    };
  } catch (error) {
    console.error('Failed to update quick-search portal:', error);

    return {
      ok: false,
      message: 'We could not update quick search. Please try again.',
    };
  }
}

export async function unfollowPortal(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const portalId = formData.get('portalId');
  if (typeof portalId !== 'string' || !portalId.trim()) {
    throw new Error('A portal ID is required to unfollow a portal.');
  }

  await prisma.portalFollow.deleteMany({
    where: { userId: session.user.id, portalId },
  });

  refreshPortalViews();
}

export async function followPortal(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const portalId = formData.get('portalId');
  if (typeof portalId !== 'string' || !portalId.trim()) {
    throw new Error('Select a portal to follow.');
  }

  const insertedCount = await prisma.$executeRaw`
    INSERT INTO "PortalFollow" ("userId", "portalId")
    SELECT ${session.user.id}, cp."id"
    FROM "CareerPortal" cp
    WHERE cp."id" = ${portalId}
      AND (
        cp."companyId" IS NOT NULL
        OR EXISTS (
          SELECT 1
          FROM "PrivatePortalEntry" pcp
          WHERE pcp."portalId" = cp."id"
            AND pcp."userId" = ${session.user.id}
        )
      )
    ON CONFLICT ("userId", "portalId") DO NOTHING
  `;

  if (insertedCount === 0) {
    const portal = await prisma.careerPortal.findFirst({
      where: {
        id: portalId,
        OR: [
          { companyId: { not: null } },
          { privatePortalEntries: { some: { userId: session.user.id } } },
        ],
      },
      select: { id: true },
    });

    if (!portal) {
      throw new Error(
        'This portal is not available in your library or the catalog.',
      );
    }
  }

  refreshPortalViews();
}

export async function addPrivatePortal(
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const input = formData.get('url');
  if (typeof input !== 'string') {
    return { ok: false, message: 'Enter a career portal URL.' };
  }

  const result = normalizeCareerUrl(input);
  if (!result.ok) {
    return { ok: false, message: result.error };
  }

  const intent = formData.get('intent');
  if (intent !== 'save' && intent !== 'save-and-follow') {
    return { ok: false, message: 'Choose Save or Save and follow.' };
  }

  const nameInput = formData.get('companyName');
  const companyName = typeof nameInput === 'string' ? nameInput.trim() : '';
  if (!companyName) {
    return { ok: false, message: 'Enter a company name.' };
  }

  const userId = session.user.id;
  const providerConfiguration = await resolvePrivatePortalConfiguration(
    result.canonicalUrl,
    companyName,
  );
  const canonicalUrl =
    providerConfiguration?.canonicalUrl ?? result.canonicalUrl;
  let searchReady = false;

  try {
    const savedPortal = await prisma.$transaction(async (tx) => {
      await tx.careerPortal.createMany({
        data: [
          {
            canonicalUrl,
            status: providerConfiguration
              ? providerConfiguration.status
              : PortalStatus.NEEDS_REVIEW,
            provider: providerConfiguration?.provider,
            providerKey: providerConfiguration?.providerKey,
          },
        ],
        skipDuplicates: true,
      });

      const portal = await tx.careerPortal.findUniqueOrThrow({
        where: { canonicalUrl },
        select: {
          id: true,
          companyId: true,
          status: true,
          provider: true,
          providerKey: true,
        },
      });

      if (providerConfiguration && !portal.companyId) {
        await tx.careerPortal.update({
          where: { id: portal.id },
          data: {
            status: providerConfiguration.status,
            provider: providerConfiguration.provider,
            providerKey: providerConfiguration.providerKey,
          },
        });
      }

      const entry = { userId, portalId: portal.id };

      await tx.privatePortalEntry.createMany({
        data: [{ ...entry, companyName }],
        skipDuplicates: true,
      });

      if (intent === 'save-and-follow') {
        await tx.portalFollow.createMany({
          data: [entry],
          skipDuplicates: true,
        });
      }

      return {
        searchReady:
          Boolean(providerConfiguration) ||
          (isSearchablePortalStatus(portal.status) &&
            portal.provider !== null &&
            Boolean(portal.providerKey?.trim())),
      };
    });
    searchReady = savedPortal.searchReady;
  } catch (error) {
    console.error('Failed to save private portal:', error);
    return {
      ok: false,
      message: 'We could not save this portal. Please try again.',
    };
  }

  refreshPortalViews();
  return {
    ok: true,
    message: searchReady
      ? intent === 'save-and-follow'
        ? 'Saved, followed, and recognized as a searchable career portal.'
        : 'Saved and recognized as a searchable career portal.'
      : intent === 'save-and-follow'
        ? 'Saved and followed. Automatic search is not available for this portal yet.'
        : 'Saved to your library. Automatic search is not available for this portal yet.',
  };
}

export async function updatePrivatePortal(input: {
  portalId: string;
  companyName: string;
  url: string;
}): Promise<PrivatePortalMutationResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in to edit a private portal.',
    };
  }

  const portalId = input.portalId.trim();
  const companyName = input.companyName.trim();
  const normalizedUrl = normalizeCareerUrl(input.url);

  if (!portalId) {
    return {
      ok: false,
      message: 'A portal ID is required.',
    };
  }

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

  if (!normalizedUrl.ok) {
    return {
      ok: false,
      message: normalizedUrl.error,
    };
  }

  const providerConfiguration = await resolvePrivatePortalConfiguration(
    normalizedUrl.canonicalUrl,
    companyName,
    { forceReprobe: true },
  );
  const destinationUrl =
    providerConfiguration?.canonicalUrl ?? normalizedUrl.canonicalUrl;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const currentEntry = await tx.privatePortalEntry.findUnique({
        where: {
          userId_portalId: {
            userId: session.user.id,
            portalId,
          },
        },
        select: {
          portal: {
            select: {
              canonicalUrl: true,
            },
          },
        },
      });

      if (!currentEntry) {
        return false;
      }

      if (currentEntry.portal.canonicalUrl === destinationUrl) {
        if (providerConfiguration) {
          await tx.careerPortal.updateMany({
            where: {
              id: portalId,
              companyId: null,
            },
            data: {
              status: providerConfiguration.status,
              provider: providerConfiguration.provider,
              providerKey: providerConfiguration.providerKey,
            },
          });
        }

        await tx.privatePortalEntry.update({
          where: {
            userId_portalId: {
              userId: session.user.id,
              portalId,
            },
          },
          data: {
            companyName,
          },
        });

        return true;
      }

      await tx.careerPortal.createMany({
        data: [
          {
            canonicalUrl: destinationUrl,
            status: providerConfiguration
              ? providerConfiguration.status
              : PortalStatus.NEEDS_REVIEW,
            provider: providerConfiguration?.provider,
            providerKey: providerConfiguration?.providerKey,
          },
        ],
        skipDuplicates: true,
      });

      const destinationPortal = await tx.careerPortal.findUniqueOrThrow({
        where: {
          canonicalUrl: destinationUrl,
        },
        select: {
          id: true,
          companyId: true,
        },
      });

      if (providerConfiguration && !destinationPortal.companyId) {
        await tx.careerPortal.update({
          where: { id: destinationPortal.id },
          data: {
            status: providerConfiguration.status,
            provider: providerConfiguration.provider,
            providerKey: providerConfiguration.providerKey,
          },
        });
      }

      const currentFollow = await tx.portalFollow.findUnique({
        where: {
          userId_portalId: {
            userId: session.user.id,
            portalId,
          },
        },
        select: {
          portalId: true,
        },
      });
      const currentQuickSearchSelection = await tx.quickSearchPortal.findUnique(
        {
          where: {
            userId_portalId: {
              userId: session.user.id,
              portalId,
            },
          },
          select: {
            portalId: true,
          },
        },
      );

      await tx.privatePortalEntry.upsert({
        where: {
          userId_portalId: {
            userId: session.user.id,
            portalId: destinationPortal.id,
          },
        },
        create: {
          userId: session.user.id,
          portalId: destinationPortal.id,
          companyName,
        },
        update: {
          companyName,
        },
      });

      if (currentFollow) {
        await tx.portalFollow.createMany({
          data: [
            {
              userId: session.user.id,
              portalId: destinationPortal.id,
            },
          ],
          skipDuplicates: true,
        });

        await tx.portalFollow.delete({
          where: {
            userId_portalId: {
              userId: session.user.id,
              portalId,
            },
          },
        });
      }

      if (currentQuickSearchSelection) {
        await tx.quickSearchPortal.createMany({
          data: [
            {
              userId: session.user.id,
              portalId: destinationPortal.id,
            },
          ],
          skipDuplicates: true,
        });

        await tx.quickSearchPortal.delete({
          where: {
            userId_portalId: {
              userId: session.user.id,
              portalId,
            },
          },
        });
      }

      await tx.privatePortalEntry.delete({
        where: {
          userId_portalId: {
            userId: session.user.id,
            portalId,
          },
        },
      });

      await tx.careerPortal.deleteMany({
        where: {
          id: portalId,
          companyId: null,
          follows: {
            none: {},
          },
          privatePortalEntries: {
            none: {},
          },
          quickSearchSelections: {
            none: {},
          },
          jobs: {
            none: {},
          },
          searchRuns: {
            none: {},
          },
        },
      });

      return true;
    });

    if (!updated) {
      return {
        ok: false,
        message:
          'This private portal was not found or does not belong to your account.',
      };
    }

    refreshPortalViews();

    return {
      ok: true,
      message: 'Private portal updated.',
    };
  } catch (error) {
    console.error('Failed to update private portal:', error);

    return {
      ok: false,
      message: 'We could not update this portal. Please try again.',
    };
  }
}

export async function deletePrivatePortalEntry(input: {
  portalId: string;
}): Promise<PrivatePortalMutationResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in to delete a private portal.',
    };
  }

  const portalId = input.portalId.trim();

  if (!portalId) {
    return {
      ok: false,
      message: 'A portal ID is required.',
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const deletedEntry = await tx.privatePortalEntry.deleteMany({
        where: {
          userId: session.user.id,
          portalId,
        },
      });

      if (deletedEntry.count === 0) {
        return {
          deleted: false,
        };
      }

      await tx.portalFollow.deleteMany({
        where: {
          userId: session.user.id,
          portalId,
        },
      });
      await tx.quickSearchPortal.deleteMany({
        where: {
          userId: session.user.id,
          portalId,
        },
      });

      return {
        deleted: true,
      };
    });

    if (!result.deleted) {
      return {
        ok: false,
        message:
          'This private portal was not found or does not belong to your account.',
      };
    }

    refreshPortalViews();

    return {
      ok: true,
      message: 'Private portal removed from your library.',
    };
  } catch (error) {
    console.error('Failed to delete private portal entry:', error);

    return {
      ok: false,
      message: 'We could not delete this portal. Please try again.',
    };
  }
}
