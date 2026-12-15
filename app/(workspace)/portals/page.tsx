import { Suspense } from 'react';
import { Building2 } from 'lucide-react';
import {
  GuestPortals,
  type GuestCatalogPortal,
} from '@/features/guest-workspace/components/guest-portals';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import {
  followPortal,
  unfollowPortal,
} from '@/features/portals/server/actions';
import { prisma } from '@/lib/db/prisma';
import { AddPrivatePortalDialog } from '@/features/portals/components/add-private-portal-dialog';
import { PortalFollowButton } from '@/features/portals/components/portal-follow-button';
import { QuickSearchStarButton } from '@/features/portals/components/quick-search-star-button';
import { PrivatePortalActions } from '@/features/portals/components/private-portal-actions';
import { CareerPortalLink } from '@/features/portals/components/career-portal-link';
import { PortalNameSearch } from '@/features/portals/components/portal-name-search';
import {
  getPortalCategoryTone,
  getPortalStatusTone,
  PortalBadge,
} from '@/features/portals/components/portal-badge';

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
  const visibleRows = searchQuery
    ? rows.filter((row) =>
        row.name.toLocaleLowerCase().includes(searchQuery.toLocaleLowerCase()),
      )
    : rows;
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

      <PortalNameSearch initialQuery={searchQuery} />

      {[true, false].map((following) => {
        const title = following ? 'Following' : 'Not following';
        const group = visibleRows.filter((row) => row.following === following);
        const actionLabel = following ? 'Unfollow' : 'Follow';
        return (
          <section
            key={title}
            className="mb-6 overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
          >
            <div className="flex items-center justify-between border-b border-divider px-5 py-4 sm:px-6">
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {following
                    ? 'Portals included in your preferred search sources.'
                    : 'Available portals you can add to your preferred sources.'}
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                {group.length}
              </span>
            </div>
            {group.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="font-medium">
                  {searchQuery
                    ? 'No matching portals found.'
                    : following
                      ? 'You aren’t following any portals yet.'
                      : 'No other portals are available.'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {searchQuery
                    ? 'Try another company name.'
                    : following
                      ? 'Follow a catalog portal or add a private careers page.'
                      : 'Your private library and the shared catalog are up to date.'}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto xl:block">
                  <table className="w-full table-fixed text-left text-sm">
                    <caption className="sr-only">{title} portals</caption>
                    <colgroup>
                      <col className="w-[16%]" />
                      <col className="w-[34%]" />
                      <col className="w-[16%]" />
                      <col className="w-[16%]" />
                      <col className="w-[18%]" />
                    </colgroup>
                    <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        {[
                          'Company',
                          'Career URL',
                          'Company type',
                          'Compatibility',
                          'Actions',
                        ].map((label) => (
                          <th
                            key={label}
                            scope="col"
                            className={`px-5 py-3 font-semibold ${
                              label === 'Actions' ? 'text-right' : ''
                            }`}
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {group.map((row) => (
                        <tr
                          key={row.id}
                          className="border-t border-divider first:border-t-0"
                        >
                          <th scope="row" className="px-5 py-4 font-semibold">
                            {row.name}
                          </th>
                          <td className="max-w-72 px-5 py-4">
                            <CareerPortalLink
                              portalName={row.name}
                              url={row.url}
                            />
                          </td>
                          <td className="px-5 py-4">
                            <PortalBadge
                              tone={getPortalCategoryTone(row.category)}
                            >
                              {row.category}
                            </PortalBadge>
                          </td>
                          <td className="px-5 py-4">
                            <PortalBadge tone={getPortalStatusTone(row.status)}>
                              {row.status}
                            </PortalBadge>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4">
                            <div className="flex items-center justify-end gap-4">
                              {row.isPrivate && (
                                <PrivatePortalActions
                                  portalId={row.id}
                                  portalName={row.name}
                                  currentLabel={row.privateLabel}
                                  currentUrl={row.url}
                                  spacing="wide"
                                />
                              )}

                              <QuickSearchStarButton
                                portalId={row.id}
                                portalName={row.name}
                                selected={row.quickSearchSelected}
                                disabled={quickSearchLimitReached}
                              />

                              <form
                                action={
                                  following ? unfollowPortal : followPortal
                                }
                              >
                                <input
                                  type="hidden"
                                  name="portalId"
                                  value={row.id}
                                />

                                <PortalFollowButton
                                  actionLabel={actionLabel}
                                  portalName={row.name}
                                />
                              </form>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid gap-3 p-4 sm:p-5 xl:hidden">
                  {group.map((row) => (
                    <article
                      key={row.id}
                      className="min-w-0 rounded-xl border border-card-border/80 bg-white p-5 shadow-sm sm:p-6"
                    >
                      <div className="min-w-0">
                        <h4 className="text-base font-semibold leading-6">
                          {row.name}
                        </h4>
                        <CareerPortalLink
                          portalName={row.name}
                          url={row.url}
                          className="mt-4"
                        />
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2.5">
                        <PortalBadge tone={getPortalCategoryTone(row.category)}>
                          {row.category}
                        </PortalBadge>
                        <PortalBadge tone={getPortalStatusTone(row.status)}>
                          {row.status}
                        </PortalBadge>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4">
                        <div className="flex items-center gap-3">
                          <QuickSearchStarButton
                            portalId={row.id}
                            portalName={row.name}
                            selected={row.quickSearchSelected}
                            disabled={quickSearchLimitReached}
                          />

                          {row.isPrivate && (
                            <PrivatePortalActions
                              portalId={row.id}
                              portalName={row.name}
                              currentLabel={row.privateLabel}
                              currentUrl={row.url}
                            />
                          )}
                        </div>

                        <form
                          action={following ? unfollowPortal : followPortal}
                          className="ml-auto"
                        >
                          <input type="hidden" name="portalId" value={row.id} />

                          <PortalFollowButton
                            actionLabel={actionLabel}
                            portalName={row.name}
                          />
                        </form>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
