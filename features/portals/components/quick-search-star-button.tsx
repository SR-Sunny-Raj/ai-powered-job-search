'use client';

import { Star } from 'lucide-react';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { setQuickSearchPortal } from '@/features/portals/server/actions';

type QuickSearchStarButtonProps = {
  portalId: string;
  portalName: string;
  selected: boolean;
  disabled: boolean;
};

export function QuickSearchStarButton({
  portalId,
  portalName,
  selected,
  disabled,
}: QuickSearchStarButtonProps) {
  const [isPending, startTransition] = useTransition();
  const actionLabel = selected
    ? `Remove ${portalName} from default quick search`
    : `Add ${portalName} to default quick search`;
  const disabledAtLimit = disabled && !selected;

  function handleClick() {
    startTransition(async () => {
      await setQuickSearchPortal({
        portalId,
        selected: !selected,
      });
    });
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={handleClick}
      disabled={isPending || disabledAtLimit}
      aria-label={actionLabel}
      title={
        disabledAtLimit
          ? 'Remove one of your 10 quick-search portals before adding another.'
          : actionLabel
      }
      className={`group bg-gold/10 ${
        selected
          ? 'text-gold hover:bg-gold/20 hover:text-mustard'
          : 'text-muted-foreground hover:bg-gold/15 hover:text-gold'
      }`}
    >
      <Star
        className={`size-4 ${
          selected
            ? 'fill-gold text-gold group-hover:fill-mustard group-hover:text-mustard'
            : ''
        }`}
        aria-hidden="true"
      />
    </Button>
  );
}
