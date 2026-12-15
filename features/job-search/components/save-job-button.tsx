'use client';

import { Bookmark } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { setJobSavedState } from '@/features/job-search/server/saved-job-actions';

export function SaveJobButton({
  jobId,
  initiallySaved,
  sizeClassName = '',
}: {
  jobId: string;
  initiallySaved: boolean;
  sizeClassName?: string;
}) {
  const [saved, setSaved] = useState(initiallySaved);
  const [feedback, setFeedback] = useState('');
  const [pending, startTransition] = useTransition();

  function toggleSaved() {
    const nextSaved = !saved;
    setFeedback('');

    startTransition(async () => {
      const result = await setJobSavedState({
        jobId,
        saved: nextSaved,
      });

      if (!result.ok) {
        setFeedback(result.message);
        return;
      }

      setSaved(result.saved);
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size={sizeClassName ? 'icon-sm' : 'icon'}
        variant="muted"
        className={sizeClassName}
        disabled={pending}
        aria-pressed={saved}
        aria-label={saved ? 'Remove saved job' : 'Save job'}
        title={saved ? 'Remove saved job' : 'Save job'}
        onClick={toggleSaved}
      >
        <Bookmark
          className={`size-4 ${saved ? 'fill-current' : ''} ${pending ? 'animate-pulse' : ''}`}
          aria-hidden="true"
        />
      </Button>
      {feedback && (
        <p role="alert" className="max-w-48 text-xs text-destructive">
          {feedback}
        </p>
      )}
    </div>
  );
}
