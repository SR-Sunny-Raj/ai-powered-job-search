import Link from 'next/link';
import { ArrowRight, Building2, ExternalLink } from 'lucide-react';

export type PreferredPortalSummary = {
  id: string;
  name: string;
  url: string;
  hostname: string;
};

type PreferredPortalsCardProps = {
  portals: readonly PreferredPortalSummary[];
  totalCount: number;
};

export function PreferredPortalsCard({
  portals,
  totalCount,
}: PreferredPortalsCardProps) {
  const portalLabel = totalCount === 1 ? 'portal' : 'portals';

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <header className="flex items-start justify-between gap-4 border-b border-divider px-5 py-5 sm:px-6">
        <div>
          <h2 className="font-semibold text-foreground">Preferred portals</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Career sites included in your focused job search
          </p>
        </div>

        <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          {totalCount} {portalLabel}
        </span>
      </header>

      <div className="flex flex-1 flex-col">
        {portals.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="size-5" aria-hidden="true" />
            </div>

            <p className="mt-3 text-sm font-semibold text-foreground">
              No preferred portals yet
            </p>

            <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
              Follow a catalog portal or add a private careers page to begin
              building your search workspace.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-divider">
            {portals.map((portal) => (
              <li
                key={portal.id}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-muted/40 sm:px-6"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Building2 className="size-5" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {portal.name}
                  </p>

                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {portal.hostname}
                  </p>
                </div>

                <a
                  href={portal.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${portal.name} careers site`}
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto border-t border-divider px-5 py-4 sm:px-6">
          <Link
            href="/portals"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Manage all portals
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
