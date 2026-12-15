'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import type { GuestCustomPortal } from '@/features/guest-workspace/types';

export function GuestEditPortalDialog({
  portal,
}: {
  portal: GuestCustomPortal;
}) {
  const fieldId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { updateCustomPortal } = useGuestWorkspace();

  function handleOpenChange(nextOpen: boolean) {
    if (saving) return;
    setOpen(nextOpen);
    if (nextOpen) setError('');
    else formRef.current?.reset();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setError('');

    const result = updateCustomPortal({
      portalId: portal.id,
      companyName: String(formData.get('companyName') ?? ''),
      url: String(formData.get('url') ?? ''),
    });

    if (!result.ok) {
      setError(result.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="muted"
        size="icon-sm"
        onClick={() => handleOpenChange(true)}
        aria-label={`Edit ${portal.companyName}`}
        title={`Edit ${portal.companyName}`}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent showCloseButton={!saving}>
          <form ref={formRef} onSubmit={handleSubmit} aria-busy={saving}>
            <DialogHeader>
              <DialogTitle>Edit temporary career portal</DialogTitle>
              <DialogDescription>
                Update the portal name or public HTTPS careers URL for this session.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-5 py-5">
              <div className="grid gap-2">
                <Label htmlFor={`${fieldId}-company-name`}>Company name</Label>
                <Input
                  id={`${fieldId}-company-name`}
                  name="companyName"
                  defaultValue={portal.companyName}
                  maxLength={120}
                  autoComplete="organization"
                  required
                  disabled={saving}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor={`${fieldId}-url`}>Career portal URL</Label>
                <Input
                  id={`${fieldId}-url`}
                  name="url"
                  type="url"
                  defaultValue={portal.url}
                  autoComplete="url"
                  required
                  disabled={saving}
                />
                <p className="text-xs leading-5 text-muted-foreground">
                  Use a public HTTPS careers page.
                </p>
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="cancel" onClick={() => handleOpenChange(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
