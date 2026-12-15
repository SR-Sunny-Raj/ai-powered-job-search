import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-card-border/80 bg-card px-6 py-10 text-center shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <SearchX className="size-7" aria-hidden="true" />
        </div>

        <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-primary">
          404
        </p>

        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          Page not found
        </h1>

        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          The page you are looking for may have been moved, removed, or the
          address may be incorrect.
        </p>

        <Link
          href="/dashboard"
          className="mt-7 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Return to dashboard
        </Link>
      </div>
    </main>
  );
}
