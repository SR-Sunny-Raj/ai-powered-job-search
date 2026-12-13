'use client';

import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';

export function PortalFollowButton({
  actionLabel,
  portalName,
}: {
  actionLabel: 'Follow' | 'Unfollow';
  portalName: string;
}) {
  const { pending } = useFormStatus();
  const isFollowAction = actionLabel === 'Follow';

  return (
    <Button
      type="submit"
      size="sm"
      variant={isFollowAction ? 'primary' : 'outline'}
      disabled={pending}
      aria-label={`${actionLabel} ${portalName}`}
    >
      {pending ? 'Updating…' : actionLabel}
    </Button>
  );
}
