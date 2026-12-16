'use client';

import { useDeferredValue, useState } from 'react';
import {
  followPortal,
  unfollowPortal,
} from '@/features/portals/server/actions';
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

export type AuthenticatedPortalRow = {
  id: string;
  name: string;
  url: string;
  category: string;
  status: string;
  following: boolean;
  quickSearchSelected: boolean;
  isPrivate: boolean;
  privateLabel: string;
};

export function AuthenticatedPortalsList({
  rows,
  quickSearchLimitReached,
  initialQuery,
}: {
  rows: AuthenticatedPortalRow[];
  quickSearchLimitReached: boolean;
  initialQuery: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query.trim());
  const normalizedQuery = deferredQuery.toLocaleLowerCase();

  const visibleRows = normalizedQuery
    ? rows.filter((row) =>
        row.name.toLocaleLowerCase().includes(normalizedQuery),
      )
    : rows;

  return (
    <>
      <PortalNameSearch
        initialQuery={initialQuery}
        value={query}
        onValueChange={setQuery}
      />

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
                  {deferredQuery
                    ? 'No matching portals found.'
                    : following
                      ? 'You aren’t following any portals yet.'
                      : 'No other portals are available.'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {deferredQuery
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
    </>
  );
}
