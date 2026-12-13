'use client';

import { Star } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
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
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);
  const actionLabel = selected
    ? `Remove ${portalName} from default quick search`
    : `Add ${portalName} to default quick search`;
  const disabledAtLimit = disabled && !selected;

  function handleClick() {
    setFeedback(null);

    startTransition(async () => {
      const result = await setQuickSearchPortal({
        portalId,
        selected: !selected,
      });

      setFeedback({
        message: result.message,
        type: result.ok ? 'success' : 'error',
      });

      if (result.ok) {
        router.refresh();
      }
    });
  }

  return (
    <span className="relative inline-flex">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={handleClick}
        disabled={isPending || disabledAtLimit}
        aria-label={actionLabel}
        aria-describedby={
          feedback ? `quick-search-${portalId}-status` : undefined
        }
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

      {feedback && (
        <span
          id={`quick-search-${portalId}-status`}
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-destructive'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {feedback.message}
        </span>
      )}
    </span>
  );
}
