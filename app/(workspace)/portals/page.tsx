import { Suspense } from 'react';
import { Building2 } from 'lucide-react';
import {
  GuestPortals,
  type GuestCatalogPortal,
} from '@/features/guest-workspace/components/guest-portals';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';
import { AddPrivatePortalDialog } from '@/features/portals/components/add-private-portal-dialog';
import { AuthenticatedPortalsList } from '@/features/portals/components/authenticated-portals-list';

export default function PortalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PortalsSkeleton />}>
      <PortalsContent searchParams={searchParams} />
    </Suspense>
  );
}

function PortalsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6" aria-label="Loading portals">
      <div className="h-16 animate-pulse rounded-2xl bg-muted" />
      <div className="h-72 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}

async function PortalsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const searchQuery = typeof params.q === 'string' ? params.q.trim() : '';
  const viewer = await getWorkspaceViewer();

  if (viewer.kind === 'guest') {
    const catalogPortals = await prisma.careerPortal.findMany({
      where: {
        companyId: {
          not: null,
        },
      },
      select: {
        id: true,
        canonicalUrl: true,
        status: true,
        company: {
          select: {
            name: true,
            category: true,
          },
        },
      },
    });

    const guestCatalogPortals: GuestCatalogPortal[] = catalogPortals
      .map((portal) => ({
        id: portal.id,
        name: portal.company?.name ?? new URL(portal.canonicalUrl).hostname,
        url: portal.canonicalUrl,
        category:
          portal.company?.category.toLowerCase().replaceAll('_', ' ') ??
          'Unclassified',
        status: portal.status.toLowerCase().replaceAll('_', ' '),
      }))
      .sort(
        (firstPortal, secondPortal) =>
          firstPortal.name.localeCompare(secondPortal.name) ||
          firstPortal.url.localeCompare(secondPortal.url),
      );

    return (
      <GuestPortals
        catalogPortals={guestCatalogPortals}
        initialQuery={searchQuery}
      />
    );
  }

  return (
    <AuthenticatedPortals userId={viewer.user.id} searchQuery={searchQuery} />
  );
}

async function AuthenticatedPortals({
  userId,
  searchQuery,
}: {
  userId: string;
  searchQuery: string;
}) {
  const [catalogPortals, privatePortals, follows, quickSearchSelections] =
    await Promise.all([
      prisma.careerPortal.findMany({
        where: { companyId: { not: null } },
        select: {
          id: true,
          canonicalUrl: true,
          status: true,
          company: { select: { name: true, category: true } },
        },
      }),
      prisma.privatePortalEntry.findMany({
        where: { userId },
        select: {
          portalId: true,
          companyName: true,
          portal: {
            select: {
              id: true,
              canonicalUrl: true,
              status: true,
              company: { select: { name: true, category: true } },
            },
          },
        },
      }),
      prisma.portalFollow.findMany({
        where: { userId },
        select: { portalId: true },
      }),
      prisma.quickSearchPortal.findMany({
        where: { userId },
        select: { portalId: true },
      }),
    ]);

  const followedIds = new Set(follows.map((follow) => follow.portalId));
  const quickSearchIds = new Set(
    quickSearchSelections.map((selection) => selection.portalId),
  );
  const privateNameByPortalId = new Map(
    privatePortals.map((entry) => [entry.portalId, entry.companyName]),
  );
  const portalMap = new Map(
    catalogPortals.map((portal) => [portal.id, portal]),
  );

  for (const entry of privatePortals) {
    if (!portalMap.has(entry.portal.id)) {
      portalMap.set(entry.portal.id, entry.portal);
    }
  }

  const rows = [...portalMap.values()]
    .map((portal) => {
      const privateLabel = privateNameByPortalId.get(portal.id);

      return {
        id: portal.id,
        name:
          privateLabel ??
          portal.company?.name ??
          new URL(portal.canonicalUrl).hostname,
        url: portal.canonicalUrl,
        category:
          portal.company?.category.toLowerCase().replaceAll('_', ' ') ??
          'Unclassified',
        status: portal.status.toLowerCase().replaceAll('_', ' '),
        following: followedIds.has(portal.id),
        quickSearchSelected: quickSearchIds.has(portal.id),
        isPrivate: privateLabel !== undefined,
        privateLabel:
          privateLabel ??
          portal.company?.name ??
          new URL(portal.canonicalUrl).hostname,
      };
    })
    .sort((firstPortal, secondPortal) => {
      if (
        firstPortal.quickSearchSelected !== secondPortal.quickSearchSelected
      ) {
        return firstPortal.quickSearchSelected ? -1 : 1;
      }

      return (
        firstPortal.name.localeCompare(secondPortal.name) ||
        firstPortal.url.localeCompare(secondPortal.url)
      );
    });
  const quickSearchCount = rows.filter((row) => row.quickSearchSelected).length;
  const quickSearchLimitReached = quickSearchCount >= 10;

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
            <Building2 className="size-4" aria-hidden="true" />
            Portal Library
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">
            Choose where your search looks
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Follow companies from the shared catalog or save a careers page to
            your private library.
          </p>
        </div>
        <div className="flex w-full flex-col items-start gap-3 [&>button]:w-full sm:w-auto sm:items-end sm:[&>button]:w-auto">
          <span className="whitespace-nowrap rounded-full bg-gold/15 px-3.5 py-1 text-xs font-semibold text-mustard">
            Quick search · {quickSearchCount} of 10
          </span>

          <AddPrivatePortalDialog />
        </div>
      </header>

      <AuthenticatedPortalsList
        rows={rows}
        quickSearchLimitReached={quickSearchLimitReached}
        initialQuery={searchQuery}
      />
    </div>
  );
}
