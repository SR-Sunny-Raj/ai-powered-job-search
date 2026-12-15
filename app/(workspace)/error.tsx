'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { RefreshCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

type WorkspaceErrorProps = {
  error: unknown;
  retry: () => void;
};

export default function WorkspaceError({ error, retry }: WorkspaceErrorProps) {
  useEffect(() => {
    console.error('Workspace route failed:', error);
  }, [error]);

  const digest =
    error instanceof Error &&
    'digest' in error &&
    typeof error.digest === 'string'
      ? error.digest
      : null;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-10rem)] w-full max-w-7xl items-center justify-center">
      <div className="w-full max-w-lg rounded-2xl border border-red-200 bg-card px-6 py-10 text-center shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-50 text-destructive">
          <TriangleAlert className="size-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-xl font-semibold tracking-tight text-foreground">
          Something went wrong
        </h1>

        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          We could not load this part of your job search workspace. The issue
          may be temporary.
        </p>

        {digest && (
          <p className="mt-3 font-mono text-xs text-muted-foreground/80">
            Reference: {digest}
          </p>
        )}

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Button type="button" onClick={() => retry()}>
            <RefreshCcw className="size-4" aria-hidden="true" />
            Try again
          </Button>

          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-border/50 bg-white px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Return to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
