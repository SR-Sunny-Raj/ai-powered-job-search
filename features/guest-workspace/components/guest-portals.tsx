'use client';

import { useDeferredValue, useState } from 'react';
import Link from 'next/link';
import { Building2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GuestAddPortalDialog } from '@/features/guest-workspace/components/guest-add-portal-dialog';
import { GuestEditPortalDialog } from '@/features/guest-workspace/components/guest-edit-portal-dialog';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import {
  GUEST_PORTAL_SEARCH_LIMIT,
  type GuestCustomPortal,
} from '@/features/guest-workspace/types';
import {
  getPortalCategoryTone,
  getPortalStatusTone,
  PortalBadge,
} from '@/features/portals/components/portal-badge';
import { CareerPortalLink } from '@/features/portals/components/career-portal-link';
import { PortalNameSearch } from '@/features/portals/components/portal-name-search';

export type GuestCatalogPortal = {
  id: string;
  name: string;
  url: string;
  category: string;
  status: string;
};

type GuestPortalsProps = {
  catalogPortals: readonly GuestCatalogPortal[];
  initialQuery: string;
};

type GuestPortalRow = {
  id: string;
  source: 'catalog' | 'custom';
  name: string;
  url: string;
  category: string;
  status: string;
  selected: boolean;
  customPortal?: GuestCustomPortal;
};

export function GuestPortals({ catalogPortals, initialQuery }: GuestPortalsProps) {
  const {
    workspace,
    isReady,
    storageError,
    selectedPortalCount,
    removeCustomPortal,
    toggleCatalogPortal,
    toggleCustomPortal,
  } = useGuestWorkspace();

  const [actionError, setActionError] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query.trim());

  if (!isReady) {
    return (
      <div
        aria-label="Loading guest portals"
        className="mx-auto max-w-6xl space-y-6"
      >
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="h-72 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  const catalogRows: GuestPortalRow[] = catalogPortals.map((portal) => ({
    ...portal,
    source: 'catalog',
    selected: workspace.selectedCatalogPortalIds.includes(portal.id),
  }));

  const customRows: GuestPortalRow[] = workspace.customPortals.map(
    (portal) => ({
      id: portal.id,
      source: 'custom',
      name: portal.companyName,
      url: portal.url,
      category: 'Private guest portal',
      status: 'Temporary',
      selected: workspace.selectedCustomPortalIds.includes(portal.id),
      customPortal: portal,
    }),
  );

  const rows = [...catalogRows, ...customRows].sort(
    (firstPortal, secondPortal) =>
      firstPortal.name.localeCompare(secondPortal.name) ||
      firstPortal.url.localeCompare(secondPortal.url),
  );

  const visibleRows = deferredQuery
    ? rows.filter((portal) =>
        portal.name
          .toLocaleLowerCase()
          .includes(deferredQuery.toLocaleLowerCase()),
      )
    : rows;
  const selectedRows = visibleRows.filter((portal) => portal.selected);
  const availableRows = visibleRows.filter((portal) => !portal.selected);
  const selectionLimitReached =
    selectedPortalCount >= GUEST_PORTAL_SEARCH_LIMIT;

  function handleToggle(portal: GuestPortalRow) {
    const result =
      portal.source === 'catalog'
        ? toggleCatalogPortal(portal.id)
        : toggleCustomPortal(portal.id);

    if (!result.ok) {
      setActionError(result.message);
      return;
    }

    setActionError('');
  }

  function handleRemoveCustomPortal(portal: GuestPortalRow) {
    const result = removeCustomPortal(portal.id);

    if (!result.ok) {
      setActionError(result.message);
      return;
    }

    setActionError('');
  }

  function renderPortalActions(portal: GuestPortalRow, split = false) {
    const selectionAction = (
      <Button
        type="button"
        variant={portal.selected ? 'outline' : 'primary'}
        size="sm"
        disabled={!portal.selected && selectionLimitReached}
        onClick={() => handleToggle(portal)}
      >
        {portal.selected ? 'Deselect' : 'Select'}
      </Button>
    );

    const editAction =
      portal.source === 'custom' && portal.customPortal ? (
        <GuestEditPortalDialog portal={portal.customPortal} />
      ) : null;

    const removeAction =
      portal.source === 'custom' ? (
        <Button
          type="button"
          variant="destructive"
          size="icon-sm"
          onClick={() => handleRemoveCustomPortal(portal)}
          aria-label={`Remove ${portal.name} from this guest session`}
          title={`Remove ${portal.name}`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      ) : null;

    return (
      <div
        className={`flex items-center ${
          split ? 'justify-between gap-3' : 'justify-end gap-4'
        }`}
      >
        {split ? (
          <>
            <div className="flex items-center gap-2">
              {editAction}
              {removeAction}
            </div>
            <div className="ml-auto">{selectionAction}</div>
          </>
        ) : (
          <>
            {editAction}
            {removeAction}
            {selectionAction}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
            <Building2 className="size-4" aria-hidden="true" />
            Guest portal workspace
          </p>

          <h2 className="mt-1 text-xl font-semibold tracking-tight">
            Choose where your search looks
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Select shared catalog portals or add a temporary careers page for
            this session only.
          </p>
        </div>

        <GuestAddPortalDialog />
      </header>

      <PortalNameSearch
        initialQuery={initialQuery}
        value={query}
        onValueChange={setQuery}
      />

      <section
        aria-label="Guest portal selection status"
        className="mb-6 rounded-2xl border border-gold/30 bg-gold/10 px-5 py-4 sm:px-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {selectedPortalCount} of {GUEST_PORTAL_SEARCH_LIMIT} portals
              selected
            </p>

            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
              For faster job searches, select only the portals most relevant to
              you. Each additional portal can increase discovery time.
            </p>
          </div>

          <Link
            href="/sign-in"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft px-4 text-sm font-semibold text-[#333] transition-colors hover:bg-primary-soft-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Log in to save
          </Link>
        </div>

        <p className="mt-3 border-t border-gold/20 pt-3 text-xs leading-5 text-mustard">
          Your custom portals and selections stay in this session only. Log in
          to move them into your account.
        </p>
      </section>

      {(storageError || actionError) && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-destructive"
        >
          {actionError || storageError}
        </p>
      )}

      {[
        {
          title: 'Selected',
          description: 'Portals currently included in your guest job search.',
          rows: selectedRows,
          emptyTitle: 'No portals selected yet.',
          emptyDescription:
            'Select up to five catalog or custom portals for your search.',
        },
        {
          title: 'Available',
          description: 'Catalog and temporary portals available for selection.',
          rows: availableRows,
          emptyTitle: 'No other portals are available.',
          emptyDescription:
            'Deselect a portal or add another temporary careers page.',
        },
      ].map((group) => (
        <section
          key={group.title}
          className="mb-6 overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
        >
          <div className="flex items-start justify-between gap-4 border-b border-divider px-5 py-4 sm:px-6">
            <div>
              <h3 className="font-semibold">{group.title}</h3>

              <p className="mt-1 text-sm text-muted-foreground">
                {group.description}
              </p>
            </div>

            <span className="shrink-0 whitespace-nowrap rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
              {group.rows.length}
            </span>
          </div>

          {group.rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="font-medium">
                {initialQuery ? 'No matching portals found.' : group.emptyTitle}
              </p>

              <p className="mt-1 text-sm text-muted-foreground">
                {initialQuery ? 'Try another company name.' : group.emptyDescription}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full table-fixed text-left text-sm">
                  <caption className="sr-only">
                    {group.title} guest portals
                  </caption>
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
                    {group.rows.map((portal) => (
                      <tr
                        key={`${portal.source}-${portal.id}`}
                        className="border-t border-divider first:border-t-0"
                      >
                        <th scope="row" className="px-5 py-4 font-semibold">
                          {portal.name}
                        </th>
                        <td className="max-w-72 px-5 py-4">
                          <CareerPortalLink
                            portalName={portal.name}
                            url={portal.url}
                          />
                        </td>
                        <td className="px-5 py-4">
                          <PortalBadge
                            tone={getPortalCategoryTone(portal.category)}
                          >
                            {portal.category}
                          </PortalBadge>
                        </td>
                        <td className="px-5 py-4">
                          <PortalBadge
                            tone={getPortalStatusTone(portal.status)}
                          >
                            {portal.status}
                          </PortalBadge>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          {renderPortalActions(portal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 p-4 sm:p-5 xl:hidden">
                {group.rows.map((portal) => (
                  <article
                    key={`${portal.source}-${portal.id}`}
                    className="min-w-0 rounded-xl border border-card-border/80 bg-white p-5 shadow-sm sm:p-6"
                  >
                    <div className="min-w-0">
                      <h4 className="text-base font-semibold leading-6 text-foreground">
                        {portal.name}
                      </h4>

                      <CareerPortalLink
                        portalName={portal.name}
                        url={portal.url}
                        className="mt-4"
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <PortalBadge
                        tone={getPortalCategoryTone(portal.category)}
                      >
                        {portal.category}
                      </PortalBadge>
                      <PortalBadge tone={getPortalStatusTone(portal.status)}>
                        {portal.status}
                      </PortalBadge>
                    </div>

                    <div className="mt-4 border-t border-divider pt-4">
                      {renderPortalActions(portal, true)}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      ))}
    </div>
  );
}
