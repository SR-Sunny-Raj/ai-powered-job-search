import { Suspense } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/auth';
import {
  followPortal,
  unfollowPortal,
} from '@/features/portals/server/actions';
import { prisma } from '@/lib/db/prisma';
import { AddPrivatePortalDialog } from '@/features/portals/components/add-private-portal-dialog';
import { ExternalLink } from 'lucide-react';
import { PortalFollowButton } from '@/features/portals/components/portal-follow-button';

export default function PortalsPage() {
  return (
    <Suspense fallback={<PortalsSkeleton />}>
      <PrivatePortals />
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

async function PrivatePortals() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const userId = session.user.id;
  const portals = await prisma.careerPortal.findMany({
    where: {
      OR: [
        { companyId: { not: null } },
        { privatePortalEntries: { some: { userId } } },
        { follows: { some: { userId } } },
      ],
    },
    select: {
      id: true,
      canonicalUrl: true,
      status: true,
      company: { select: { name: true, category: true } },
      privatePortalEntries: {
        where: { userId },
        select: { companyName: true },
      },
      follows: { where: { userId }, select: { userId: true } },
    },
  });
  const rows = portals
    .map((portal) => ({
      id: portal.id,
      name:
        portal.privatePortalEntries[0]?.companyName ??
        portal.company?.name ??
        new URL(portal.canonicalUrl).hostname,
      url: portal.canonicalUrl,
      category:
        portal.company?.category.toLowerCase().replaceAll('_', ' ') ??
        'Unclassified',
      status: portal.status.toLowerCase().replaceAll('_', ' '),
      following: portal.follows.length > 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.url.localeCompare(b.url));

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-mustard">Portal library</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            Choose where your search looks
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Follow companies from the shared catalog or save a careers page to
            your private library.
          </p>
        </div>
        <AddPrivatePortalDialog />
      </header>

      {[true, false].map((following) => {
        const title = following ? 'Following' : 'Not following';
        const group = rows.filter((row) => row.following === following);
        const actionLabel = following ? 'Unfollow' : 'Follow';
        return (
          <section
            key={title}
            className="mb-6 overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {following
                    ? 'Portals included in your preferred search sources.'
                    : 'Available portals you can add to your preferred sources.'}
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                {group.length}
              </span>
            </div>
            {group.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="font-medium">
                  {following
                    ? 'You aren’t following any portals yet.'
                    : 'No other portals are available.'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {following
                    ? 'Follow a catalog portal or add a private careers page.'
                    : 'Your private library and the shared catalog are up to date.'}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">{title} portals</caption>
                    <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        {[
                          'Company',
                          'Career URL',
                          'Company type',
                          'Compatibility',
                          'Action',
                        ].map((label) => (
                          <th
                            key={label}
                            scope="col"
                            className="px-5 py-3 font-semibold"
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
                          className="border-t border-border first:border-t-0"
                        >
                          <th scope="row" className="px-5 py-4 font-semibold">
                            {row.name}
                          </th>
                          <td className="max-w-72 px-5 py-4">
                            <a
                              href={row.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-full items-center gap-1.5 text-primary hover:underline"
                            >
                              <span className="truncate">{row.url}</span>
                              <ExternalLink
                                className="size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            </a>
                          </td>
                          <td className="px-5 py-4">
                            <Badge>{row.category}</Badge>
                          </td>
                          <td className="px-5 py-4">
                            <Badge
                              tone={
                                row.status === 'supported'
                                  ? 'positive'
                                  : 'neutral'
                              }
                            >
                              {row.status}
                            </Badge>
                          </td>
                          <td className="px-5 py-4">
                            <form
                              action={following ? unfollowPortal : followPortal}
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
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-border md:hidden">
                  {group.map((row) => (
                    <article key={row.id} className="space-y-4 p-5">
                      <div>
                        <h4 className="font-semibold">{row.name}</h4>
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex max-w-full items-center gap-1.5 text-sm text-primary hover:underline"
                        >
                          <span className="truncate">{row.url}</span>
                          <ExternalLink
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge>{row.category}</Badge>
                        <Badge
                          tone={
                            row.status === 'supported' ? 'positive' : 'neutral'
                          }
                        >
                          {row.status}
                        </Badge>
                      </div>
                      <form action={following ? unfollowPortal : followPortal}>
                        <input type="hidden" name="portalId" value={row.id} />
                        <PortalFollowButton
                          actionLabel={actionLabel}
                          portalName={row.name}
                        />
                      </form>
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

function Badge({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: 'neutral' | 'positive';
}) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${
        tone === 'positive'
          ? 'bg-orange-50 text-primary'
          : 'bg-muted text-muted-foreground'
      }`}
    >
      {children}
    </span>
  );
}
