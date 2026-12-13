import { Suspense } from 'react';
import { PortalStatus } from '@/app/generated/prisma/enums';
import { SearchJobsPortalSelector } from '@/features/job-search/components/search-jobs-portal-selector';
import { hasJobProviderAdapter } from '@/features/job-search/providers';
import { isSearchablePortalStatus } from '@/lib/portals/is-searchable-portal-status';
import { getJobSearchProgress } from '@/features/job-search/server/get-job-search-progress';
import type { SearchPortalOption } from '@/features/job-search/types';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';

export default function SearchJobsPage() {
  return (
    <SearchJobsLayout>
      <Suspense
        fallback={
          <div
            aria-label="Loading search portal selection"
            className="h-72 animate-pulse rounded-2xl bg-muted"
          />
        }
      >
        <SearchJobsPortalOptions />
      </Suspense>
    </SearchJobsLayout>
  );
}

async function SearchJobsPortalOptions() {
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
        provider: true,
        providerKey: true,
        company: {
          select: {
            name: true,
          },
        },
      },
    });

    const sortedPortals: SearchPortalOption[] = catalogPortals
      .map((portal) => ({
        id: portal.id,
        name: portal.company?.name ?? new URL(portal.canonicalUrl).hostname,
        url: portal.canonicalUrl,
        source: 'catalog' as const,
        following: false,
        quickSearchSelected: false,
        recommended: false,
        searchable:
          isSearchablePortalStatus(portal.status) &&
          portal.provider !== null &&
          Boolean(portal.providerKey?.trim()) &&
          hasJobProviderAdapter(portal.provider),
        coverage:
          portal.status === PortalStatus.PARTIAL
            ? ('partial' as const)
            : portal.status === PortalStatus.SUPPORTED
              ? ('reliable' as const)
              : ('unavailable' as const),
      }))
      .sort(
        (firstPortal, secondPortal) =>
          firstPortal.name.localeCompare(secondPortal.name) ||
          firstPortal.url.localeCompare(secondPortal.url),
      );

    const recommendedIds = new Set(
      sortedPortals
        .filter((portal) => portal.searchable)
        .slice(0, 5)
        .map((portal) => portal.id),
    );

    const portals = sortedPortals.map((portal) => ({
      ...portal,
      recommended: recommendedIds.has(portal.id),
    }));

    return (
      <SearchJobsPortalSelector
        viewer="guest"
        portals={portals}
        initialProgress={null}
      />
    );
  }

  const userId = viewer.user.id;

  const [databasePortals, initialProgress] = await Promise.all([
    prisma.careerPortal.findMany({
      where: {
        OR: [
          {
            companyId: {
              not: null,
            },
          },
          {
            privatePortalEntries: {
              some: {
                userId,
              },
            },
          },
        ],
      },
      select: {
        id: true,
        canonicalUrl: true,
        status: true,
        provider: true,
        providerKey: true,
        company: {
          select: {
            name: true,
          },
        },
        privatePortalEntries: {
          where: {
            userId,
          },
          take: 1,
          select: {
            companyName: true,
          },
        },
        follows: {
          where: {
            userId,
          },
          take: 1,
          select: {
            createdAt: true,
          },
        },
        quickSearchSelections: {
          where: {
            userId,
          },
          take: 1,
          select: {
            createdAt: true,
          },
        },
      },
    }),
    getJobSearchProgress({ userId }),
  ]);

  const starredPortalIds = new Set(
    databasePortals
      .filter(
        (portal) =>
          portal.quickSearchSelections.length > 0 &&
          isSearchablePortalStatus(portal.status) &&
          portal.provider !== null &&
          Boolean(portal.providerKey?.trim()) &&
          hasJobProviderAdapter(portal.provider),
      )
      .map((portal) => portal.id),
  );

  const fallbackRecommendedIds = new Set(
    databasePortals
      .filter((portal) => portal.follows.length > 0)
      .filter(
        (portal) =>
          isSearchablePortalStatus(portal.status) &&
          portal.provider !== null &&
          Boolean(portal.providerKey?.trim()) &&
          hasJobProviderAdapter(portal.provider),
      )
      .sort((firstPortal, secondPortal) => {
        const firstDate = firstPortal.follows[0]?.createdAt.getTime() ?? 0;
        const secondDate = secondPortal.follows[0]?.createdAt.getTime() ?? 0;

        return secondDate - firstDate;
      })
      .slice(0, 10)
      .map((portal) => portal.id),
  );

  const recommendedIds =
    starredPortalIds.size > 0 ? starredPortalIds : fallbackRecommendedIds;

  const portals: SearchPortalOption[] = databasePortals
    .map((portal): SearchPortalOption => {
      const privateEntry = portal.privatePortalEntries[0];

      return {
        id: portal.id,
        name:
          privateEntry?.companyName ??
          portal.company?.name ??
          new URL(portal.canonicalUrl).hostname,
        url: portal.canonicalUrl,
        source: privateEntry ? 'private' : 'catalog',
        following: portal.follows.length > 0,
        quickSearchSelected: starredPortalIds.has(portal.id),
        recommended: recommendedIds.has(portal.id),
        searchable:
          isSearchablePortalStatus(portal.status) &&
          portal.provider !== null &&
          Boolean(portal.providerKey?.trim()) &&
          hasJobProviderAdapter(portal.provider),
        coverage:
          portal.status === PortalStatus.PARTIAL
            ? 'partial'
            : portal.status === PortalStatus.SUPPORTED
              ? 'reliable'
              : 'unavailable',
      };
    })
    .sort(
      (firstPortal, secondPortal) =>
        firstPortal.name.localeCompare(secondPortal.name) ||
        firstPortal.url.localeCompare(secondPortal.url),
    );

  return (
    <SearchJobsPortalSelector
      viewer="authenticated"
      portals={portals}
      initialProgress={initialProgress}
    />
  );
}

function SearchJobsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="text-sm font-semibold text-mustard">Search Jobs</p>

        <h2 className="mt-1 text-xl font-semibold tracking-tight">
          Choose portals for this search
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Select the career portals you want to search now. Selecting a portal
          does not automatically follow it or add it to background monitoring.
        </p>
      </header>

      {children}
    </div>
  );
}
