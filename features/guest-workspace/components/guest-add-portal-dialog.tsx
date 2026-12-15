'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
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

type GuestAddPortalDialogProps = {
  triggerVariant?: 'primary' | 'banner';
};

export function GuestAddPortalDialog({
  triggerVariant = 'primary',
}: GuestAddPortalDialogProps) {
  const fieldId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const { addCustomPortal } = useGuestWorkspace();

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setFormError('');
    } else {
      formRef.current?.reset();
    }

    setOpen(nextOpen);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;

    const intent = submitter?.value;

    if (intent !== 'add' && intent !== 'add-and-select') {
      setFormError('Choose Add or Add and select.');
      return;
    }

    const formData = new FormData(event.currentTarget);

    const result = addCustomPortal({
      companyName: String(formData.get('companyName') ?? ''),
      url: String(formData.get('url') ?? ''),
      select: intent === 'add-and-select',
    });

    if (!result.ok) {
      setFormError(result.message);
      return;
    }

    formRef.current?.reset();
    setOpen(false);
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
        <DialogContent>
          <form ref={formRef} onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Add a temporary career portal</DialogTitle>

              <DialogDescription>
                This portal will remain for this session only until you log in.
                It will not be added to the shared catalog.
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
                  required
                />

                <p
                  id={`${fieldId}-url-hint`}
                  className="text-xs leading-5 text-muted-foreground"
                >
                  Use a public HTTPS careers page, not an application or
                  invitation link.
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

              <p className="rounded-xl bg-gold/10 px-3 py-2 text-xs leading-5 text-mustard">
                Log in during this session to save this portal to your private
                library.
              </p>
            </div>

            <DialogFooter className="flex-col! sm:flex-row!">
              <Button
                type="button"
                variant="cancel"
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>

              <Button type="submit" name="intent" value="add" variant="outline">
                Add without selecting
              </Button>

              <Button type="submit" name="intent" value="add-and-select">
                Add and select
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
