'use client';

import { useId, useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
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
import {
  deletePrivatePortalEntry,
  updatePrivatePortal,
} from '@/features/portals/server/actions';

type PrivatePortalActionsProps = {
  portalId: string;
  portalName: string;
  currentLabel: string;
  currentUrl: string;
  spacing?: 'default' | 'wide';
};

export function PrivatePortalActions({
  portalId,
  portalName,
  currentLabel,
  currentUrl,
  spacing = 'default',
}: PrivatePortalActionsProps) {
  const router = useRouter();
  const fieldId = useId();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editError, setEditError] = useState('');
  const [deleteError, setDeleteError] = useState('');

  function handleEditOpenChange(nextOpen: boolean) {
    if (isEditing) {
      return;
    }

    if (nextOpen) {
      setEditError('');
    }

    setEditOpen(nextOpen);
  }

  function handleDeleteOpenChange(nextOpen: boolean) {
    if (isDeleting) {
      return;
    }

    if (nextOpen) {
      setDeleteError('');
    }

    setDeleteOpen(nextOpen);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isEditing) {
      return;
    }

    const formData = new FormData(event.currentTarget);

    setIsEditing(true);
    setEditError('');

    try {
      const result = await updatePrivatePortal({
        portalId,
        companyName: String(formData.get('companyName') ?? ''),
        url: String(formData.get('url') ?? ''),
      });

      if (!result.ok) {
        setEditError(result.message);
        return;
      }

      setEditOpen(false);
      router.refresh();
    } catch (error) {
      console.error('Private portal update failed:', error);
      setEditError(
        'We could not reach the server. Check your connection and try again.',
      );
    } finally {
      setIsEditing(false);
    }
  }

  async function handleDelete() {
    if (isDeleting) {
      return;
    }

    setIsDeleting(true);
    setDeleteError('');

    try {
      const result = await deletePrivatePortalEntry({
        portalId,
      });

      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }

      setDeleteOpen(false);
      router.refresh();
    } catch (error) {
      console.error('Private portal deletion failed:', error);
      setDeleteError(
        'We could not reach the server. Check your connection and try again.',
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <div
        className={`flex items-center ${spacing === 'wide' ? 'gap-4' : 'gap-3'}`}
      >
        <Button
          type="button"
          variant="muted"
          size="icon-sm"
          onClick={() => handleEditOpenChange(true)}
          aria-label={`Edit ${portalName}`}
          title={`Edit ${portalName}`}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant="destructive"
          size="icon-sm"
          onClick={() => handleDeleteOpenChange(true)}
          aria-label={`Delete ${portalName}`}
          title={`Delete ${portalName}`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <Dialog open={editOpen} onOpenChange={handleEditOpenChange}>
        <DialogContent showCloseButton={!isEditing}>
          <form onSubmit={handleEditSubmit} aria-busy={isEditing}>
            <DialogHeader>
              <DialogTitle>Edit private portal</DialogTitle>

              <DialogDescription>
                Update the company name and career portal URL saved in your
                private library.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-5 py-5">
              <div className="grid gap-2">
                <Label htmlFor={`${fieldId}-company-name`}>Company name</Label>

                <Input
                  id={`${fieldId}-company-name`}
                  name="companyName"
                  defaultValue={currentLabel}
                  autoComplete="organization"
                  maxLength={120}
                  disabled={isEditing}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor={`${fieldId}-url`}>Career portal URL</Label>

                <Input
                  id={`${fieldId}-url`}
                  name="url"
                  type="url"
                  defaultValue={currentUrl}
                  aria-describedby={`${fieldId}-url-hint`}
                  autoComplete="url"
                  disabled={isEditing}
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

              {editError && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive"
                >
                  {editError}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="cancel"
                onClick={() => handleEditOpenChange(false)}
                disabled={isEditing}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={isEditing}>
                {isEditing ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={handleDeleteOpenChange}>
        <DialogContent showCloseButton={!isDeleting}>
          <DialogHeader>
            <DialogTitle>Delete private portal?</DialogTitle>

            <DialogDescription>
              {portalName} will be removed from your private library and
              unfollowed. The shared portal record and other users will not be
              affected.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-destructive"
            >
              {deleteError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="cancel"
              onClick={() => handleDeleteOpenChange(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting…' : 'Delete portal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
