import { Suspense } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/auth';
import Link from 'next/link';
import { ArrowRight, Building2 } from 'lucide-react';
import { prisma } from '@/lib/db/prisma';

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <PrivateDashboard />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <div
      className="h-64 animate-pulse rounded-3xl bg-muted"
      aria-label="Loading dashboard"
    />
  );
}

async function PrivateDashboard() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const followedCount = await prisma.portalFollow.count({
    where: { userId: session.user.id },
  });

  return (
    <section
      aria-labelledby="dashboard-summary-title"
      className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-foreground text-white shadow-[0_22px_60px_-36px_rgba(154,52,18,0.75)]"
    >
      <div className="relative isolate grid gap-8 px-6 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:px-10 lg:py-10">
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-28 -z-10 size-72 rounded-full bg-primary/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 right-36 -z-10 size-64 rounded-full bg-gold/10 blur-3xl"
        />
        <div>
          <div className="mb-3 flex items-center gap-2">
            <span
              className="size-1.5 rounded-full bg-gold"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
              Job search overview
            </p>
          </div>
          <h2
            id="dashboard-summary-title"
            className="max-w-2xl text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            Preferred Job Search Overview
          </h2>
          <div className="mt-5 flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-white/10">
              <Building2 className="size-5 text-gold" aria-hidden="true" />
            </span>
            <div>
              <p className="text-2xl font-semibold">{followedCount}</p>
              <p className="text-sm text-white/65">
                followed career {followedCount === 1 ? 'portal' : 'portals'}
              </p>
            </div>
          </div>
          <p className="mt-5 max-w-xl text-sm leading-6 text-white/65">
            {followedCount === 0
              ? 'Add and follow career portals to build the foundation for your focused job search.'
              : 'Your preferred portals are ready. Job discovery will be added in a future step.'}
          </p>
        </div>
        <Link
          href="/portals"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Manage portals
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
