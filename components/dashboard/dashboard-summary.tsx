import Link from 'next/link';
import { Building2, LogIn, UserPlus } from 'lucide-react';
import { AddPrivatePortalDialog } from '@/features/portals/components/add-private-portal-dialog';

type DashboardSummaryProps =
  | {
      viewer: 'guest';
    }
  | {
      viewer: 'authenticated';
      followedPortalCount: number;
    };

export function DashboardSummary(props: DashboardSummaryProps) {
  const isGuest = props.viewer === 'guest';
  const followedPortalCount = isGuest ? 0 : props.followedPortalCount;
  const hasFollowedPortals = followedPortalCount > 0;
  const portalLabel = followedPortalCount === 1 ? 'portal' : 'portals';

  return (
    <section
      aria-labelledby="dashboard-summary-title"
      className="overflow-hidden rounded-3xl bg-charcoal text-white shadow-[0_22px_60px_-36px_rgba(154,52,18,0.75)]"
    >
      <div className="relative isolate grid gap-8 px-6 py-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:px-10 lg:py-9">
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-28 -z-10 size-72 rounded-full bg-primary/20 blur-2xl"
        />

        <div
          aria-hidden="true"
          className="absolute -bottom-32 right-40 -z-10 size-64 rounded-full bg-gold/10 blur-2xl"
        />

        <div>
          <div className="mb-3 flex items-start gap-3 lg:items-center">
            <span
              aria-hidden="true"
              className="relative mt-1 flex size-2 shrink-0 lg:mt-0"
            >
              <span className="absolute -inset-1 inline-flex animate-ping rounded-full bg-gold/45 [animation-duration:2.5s]" />
              <span className="relative inline-flex size-2 rounded-full bg-gold ring-4 ring-gold/15" />
            </span>

            <p className="text-xs font-medium uppercase tracking-[0.18em] text-gold">
              Job search overview
            </p>
          </div>

          <h2
            id="dashboard-summary-title"
            className="max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            {isGuest
              ? 'Explore your job search workspace.'
              : hasFollowedPortals
                ? 'Your focused job search is ready to grow.'
                : 'Build your focused job search.'}
          </h2>

          <p className="mt-3 max-w-xl text-sm leading-6 text-white/65">
            {isGuest
              ? 'Browse the workspace as a guest. Temporary portals, filters, and saved jobs stay in this session only until you log in.'
              : hasFollowedPortals
                ? `You are following ${followedPortalCount} career ${portalLabel}. Review your preferred companies and keep your search setup current.`
                : 'Choose the career portals you want to monitor and start building your personalized job search workspace.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {isGuest ? (
            <>
              <Link
                href="/sign-in"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LogIn className="size-4" aria-hidden="true" />
                Log in
              </Link>

              <Link
                href="/sign-up"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-soft px-4 text-sm font-semibold text-[#333] transition-colors hover:bg-primary-soft-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-foreground"
              >
                <UserPlus className="size-4" aria-hidden="true" />
                Create account
              </Link>
            </>
          ) : (
            <>
              <AddPrivatePortalDialog triggerVariant="banner" />

              <Link
                href="/portals"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-soft px-4 text-sm font-semibold text-[#333] transition-colors hover:bg-primary-soft-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-foreground"
              >
                <Building2 className="size-4" aria-hidden="true" />
                Manage portals
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
