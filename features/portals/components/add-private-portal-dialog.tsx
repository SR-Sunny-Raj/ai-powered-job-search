'use client';

import { Plus } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { addPrivatePortal } from '@/features/portals/server/actions';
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

type AddPrivatePortalDialogProps = {
  triggerVariant?: 'primary' | 'banner';
};

export function AddPrivatePortalDialog({
  triggerVariant = 'primary',
}: AddPrivatePortalDialogProps) {
  const router = useRouter();
  const fieldId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  function handleOpenChange(nextOpen: boolean) {
    if (isSaving) return;

    if (nextOpen) {
      setFormError('');
    } else {
      formRef.current?.reset();
    }

    setOpen(nextOpen);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const formData = new FormData(event.currentTarget);
    formData.set('intent', submitter?.value ?? '');

    setIsSaving(true);
    setFormError('');

    try {
      const result = await addPrivatePortal(formData);
      if (!result.ok) {
        setFormError(result.message);
        return;
      }

      formRef.current?.reset();
      setOpen(false);
      router.refresh();
    } catch (error) {
      console.error('Portal submission failed:', error);
      setFormError(
        'We could not reach the server. Check your connection and try again.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        onClick={() => handleOpenChange(true)}
      >
        <Plus className="size-4" aria-hidden="true" />
        Add portal
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent showCloseButton={!isSaving}>
          <form ref={formRef} onSubmit={handleSubmit} aria-busy={isSaving}>
            <DialogHeader>
              <DialogTitle>Add a private career portal</DialogTitle>
              <DialogDescription>
                Add a public company careers page to your private library. It
                will not be published to the shared catalog. Supported ATS links
                become searchable automatically.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-5 py-5">
              <div className="grid gap-2">
                <Label htmlFor={`${fieldId}-company-name`}>Company name</Label>
                <Input
                  id={`${fieldId}-company-name`}
                  name="companyName"
                  placeholder="Enter Company Name"
                  autoComplete="organization"
                  maxLength={120}
                  disabled={isSaving}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor={`${fieldId}-url`}>Career portal URL</Label>
                <Input
                  id={`${fieldId}-url`}
                  name="url"
                  type="url"
                  placeholder="https://company.example/careers"
                  aria-describedby={`${fieldId}-url-hint`}
                  autoComplete="url"
                  disabled={isSaving}
                  required
                />
                <p
                  id={`${fieldId}-url-hint`}
                  className="text-xs leading-5 text-muted-foreground"
                >
                  We automatically recognize Greenhouse, Lever, SmartRecruiters,
                  Workday, Oracle, Ashby, Recruitee, Workable, Teamtailor,
                  Breezy HR, Pinpoint, Rippling, Personio, BambooHR, Dover,
                  JazzHR, Jobvite, Manatal, Comeet, Eightfold, and supported
                  official feeds, with structured-web fallback for public career
                  pages.
                </p>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive"
                >
                  {formError}
                </p>
              )}
            </div>

            <DialogFooter className="flex-col! sm:flex-row!">
              <Button
                type="button"
                variant="cancel"
                onClick={() => handleOpenChange(false)}
                disabled={isSaving}
              >
                Cancel
              </Button>

              <Button
                type="submit"
                name="intent"
                value="save"
                variant="outline"
                disabled={isSaving}
              >
                {isSaving ? 'Saving…' : 'Save without following'}
              </Button>

              <Button
                type="submit"
                name="intent"
                value="save-and-follow"
                disabled={isSaving}
              >
                {isSaving ? 'Saving…' : 'Save and follow'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
