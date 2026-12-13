import { BriefcaseBusiness, Clock3, Search } from 'lucide-react';

export function RecentJobsCard() {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <header className="flex items-start justify-between gap-4 border-b border-divider px-5 py-5 sm:px-6">
        <div>
          <h2 className="font-semibold text-foreground">Recent jobs</h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Latest roles discovered from your preferred portals
          </p>
        </div>

        <Clock3
          className="size-5 shrink-0 text-muted-foreground/50"
          aria-hidden="true"
        />
      </header>

      <div className="flex flex-1 flex-col px-5 pb-5 sm:px-6 sm:pb-6">
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl bg-gold/15 text-mustard">
            <BriefcaseBusiness className="size-5" aria-hidden="true" />
          </div>

          <p className="mt-3 text-sm font-semibold text-foreground">
            Job discovery is not active yet
          </p>

          <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
            Roles discovered from your followed career portals will appear here
            after portal integrations are implemented.
          </p>
        </div>

        <div className="mt-auto flex items-center gap-3 rounded-xl bg-muted p-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-primary shadow-sm">
            <Search className="size-4" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">
              Discovery milestone planned
            </p>

            <p className="mt-0.5 text-xs text-muted-foreground">
              Portal crawling and job normalization come next.
            </p>
          </div>

          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full bg-gold ring-4 ring-gold/15"
          />
        </div>
      </div>
    </article>
  );
}
