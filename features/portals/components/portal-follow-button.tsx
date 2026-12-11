'use client';

import { useFormStatus } from 'react-dom';

export function PortalFollowButton({
  actionLabel,
  portalName,
}: {
  actionLabel: string;
  portalName: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={`${actionLabel} ${portalName}`}
      className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-white px-3 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
    >
      {pending ? 'Updating…' : actionLabel}
    </button>
  );
}
