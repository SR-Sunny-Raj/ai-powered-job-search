'use client';

import { Bookmark } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import type { GuestSavedJob } from '@/features/guest-workspace/types';

export function GuestSaveJobButton({
  job,
  sizeClassName = '',
}: {
  job: Omit<GuestSavedJob, 'savedAt'>;
  sizeClassName?: string;
}) {
  const { workspace, saveGuestJob, removeGuestSavedJob } = useGuestWorkspace();
  const [feedback, setFeedback] = useState('');
  const saved = (workspace.savedJobs ?? []).some(
    (savedJob) => savedJob.id === job.id,
  );

  function toggleSaved() {
    const result = saved
      ? removeGuestSavedJob(job.id)
      : saveGuestJob(job);

    setFeedback(result.ok ? '' : result.message);
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size={sizeClassName ? 'icon-sm' : 'icon'}
        variant="muted"
        className={sizeClassName}
        aria-pressed={saved}
        aria-label={saved ? 'Remove saved job' : 'Save job for this session'}
        title={saved ? 'Remove saved job' : 'Save job for this session'}
        onClick={toggleSaved}
      >
        <Bookmark
          className={`size-4 ${saved ? 'fill-current' : ''}`}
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
