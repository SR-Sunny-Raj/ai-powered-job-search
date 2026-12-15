'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LogOut,
  Mail,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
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
  deleteAccount,
  resetAccountData,
  updateProfileName,
} from '@/features/settings/server/actions';
import { authClient } from '@/lib/auth/auth-client';

export function SettingsForm({
  initialName,
  email,
}: {
  initialName: string;
  email: string;
}) {
  const router = useRouter();

  const [name, setName] = useState(initialName);
  const [profileFeedback, setProfileFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSavingProfile, startSavingProfile] = useTransition();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isResettingAccount, startResettingAccount] = useTransition();
  const [isDeletingAccount, startDeletingAccount] = useTransition();
  const [accountFeedback, setAccountFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileFeedback(null);

    startSavingProfile(async () => {
      const result = await updateProfileName({ name });

      setProfileFeedback({
        kind: result.ok ? 'success' : 'error',
        message: result.message,
      });

      if (result.ok) {
        setName(result.name);
        router.refresh();
      }
    });
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({
        kind: 'error',
        message: 'Enter your current password.',
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordFeedback({
        kind: 'error',
        message: 'New password must be at least 8 characters.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        kind: 'error',
        message: 'New passwords do not match.',
      });
      return;
    }

    setIsUpdatingPassword(true);

    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      });

      if (result.error) {
        setPasswordFeedback({
          kind: 'error',
          message:
            result.error.message ||
            'Could not update password. Check your current password and try again.',
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setRevokeOtherSessions(false);
      setPasswordFeedback({
        kind: 'success',
        message: 'Password updated successfully.',
      });
    } catch (error) {
      console.error('Password change failed:', error);
      setPasswordFeedback({
        kind: 'error',
        message:
          'We could not reach the server. Check your connection and try again.',
      });
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    setAccountFeedback(null);

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setAccountFeedback({
          kind: 'error',
          message: result.error.message || 'Sign-out failed. Please try again.',
        });
        setIsSigningOut(false);
        return;
      }

      window.location.replace('/sign-in');
    } catch (error) {
      console.error('Sign-out failed:', error);
      setAccountFeedback({
        kind: 'error',
        message:
          'Could not confirm sign-out. Check your connection and try again.',
      });
      setIsSigningOut(false);
    }
  }

  function handleResetAccount() {
    setAccountFeedback(null);

    startResettingAccount(async () => {
      const result = await resetAccountData();
      setIsResetDialogOpen(false);
      setAccountFeedback({
        kind: result.ok ? 'success' : 'error',
        message: result.message,
      });

      if (result.ok) {
        router.refresh();
      }
    });
  }

  function handleDeleteAccount() {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      return;
    }

    setAccountFeedback(null);

    startDeletingAccount(async () => {
      const result = await deleteAccount();

      if (!result.ok) {
        setIsDeleteDialogOpen(false);
        setAccountFeedback({
          kind: 'error',
          message: result.message,
        });
        return;
      }

      window.location.replace('/sign-in');
    });
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleProfileSubmit}
        className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b border-divider px-6 py-5 sm:px-8">
          <h3 className="row-start-1 font-semibold text-foreground">
            Profile information
          </h3>
          <p className="row-start-2 col-span-2 mt-1 text-sm leading-6 text-muted-foreground sm:col-span-1">
            Update the display name shown across your workspace and email
            digests.
          </p>
          <span className="col-start-2 row-start-1 inline-flex items-center gap-1.5 justify-self-end rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Verified
          </span>
        </div>

        <div className="grid gap-6 px-6 py-6 sm:grid-cols-2 sm:px-8">
          <div className="grid gap-2">
            <Label htmlFor="settings-display-name">Display name</Label>
            <Input
              id="settings-display-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setProfileFeedback(null);
              }}
              minLength={2}
              maxLength={80}
              required
              disabled={isSavingProfile}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="settings-email">Email address</Label>
            <Input
              id="settings-email"
              value={email}
              readOnly
              disabled
              className="bg-muted/50"
            />
          </div>

          {profileFeedback && (
            <p
              role={profileFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`sm:col-span-2 rounded-xl border px-4 py-3 text-sm font-medium ${
                profileFeedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-destructive'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {profileFeedback.message}
            </p>
          )}
        </div>

        <footer className="flex justify-end border-t border-divider bg-muted/50 px-6 py-5 sm:px-8">
          <Button
            type="submit"
            disabled={isSavingProfile}
            className="w-full sm:w-auto"
          >
            {isSavingProfile ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Saving...
              </>
            ) : (
              'Save profile'
            )}
          </Button>
        </footer>
      </form>

      <form
        onSubmit={handlePasswordSubmit}
        className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-divider px-6 py-5 sm:px-8">
          <div>
            <h3 className="font-semibold text-foreground">
              Password &amp; security
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Change your account password. Use at least 8 characters.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowPasswords((current) => !current)}
          >
            {showPasswords ? (
              <>
                <EyeOff className="size-3.5" aria-hidden="true" />
                Hide
              </>
            ) : (
              <>
                <Eye className="size-3.5" aria-hidden="true" />
                Show
              </>
            )}
          </Button>
        </div>

        <div className="grid gap-6 px-6 py-6 sm:px-8">
          <div className="grid gap-2 sm:max-w-md">
            <Label htmlFor="settings-current-password">Current password</Label>
            <Input
              id="settings-current-password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                setPasswordFeedback(null);
              }}
              disabled={isUpdatingPassword}
              required
            />
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="settings-new-password">New password</Label>
              <Input
                id="settings-new-password"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  setPasswordFeedback(null);
                }}
                disabled={isUpdatingPassword}
                minLength={8}
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="settings-confirm-password">
                Confirm new password
              </Label>
              <Input
                id="settings-confirm-password"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setPasswordFeedback(null);
                }}
                disabled={isUpdatingPassword}
                minLength={8}
                required
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              checked={revokeOtherSessions}
              onChange={(event) => setRevokeOtherSessions(event.target.checked)}
              disabled={isUpdatingPassword}
              className="size-4 rounded border-border accent-[#333]"
            />
            <span>
              Sign out of other active sessions after changing password
            </span>
          </label>

          {passwordFeedback && (
            <p
              role={passwordFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                passwordFeedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-destructive'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {passwordFeedback.message}
            </p>
          )}
        </div>

        <footer className="flex justify-end border-t border-divider bg-muted/50 px-6 py-5 sm:px-8">
          <Button
            type="submit"
            disabled={isUpdatingPassword}
            className="w-full sm:w-auto"
          >
            {isUpdatingPassword ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Updating...
              </>
            ) : (
              'Update password'
            )}
          </Button>
        </footer>
      </form>

      <section className="flex flex-col gap-5 rounded-2xl border border-card-border/80 bg-card p-6 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
            <Mail className="size-5" aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">
              Email digest preferences
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Manage daily or weekly job alert emails and minimum match score
              thresholds.
            </p>
          </div>
        </div>

        <Link
          href="/mailing-preferences"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Manage digests
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>

      <section className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <div className="border-b border-divider px-6 py-5 sm:px-8">
          <h3 className="font-semibold text-foreground">
            Session &amp; account actions
          </h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Log out of your current session, reset your saved workspace data, or
            permanently delete your account.
          </p>
        </div>

        <div className="space-y-4 px-6 py-6 sm:px-8">
          <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Log out</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                End your current session on this device.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={isSigningOut}
              onClick={handleSignOut}
              className="w-full sm:w-auto"
            >
              {isSigningOut ? (
                <>
                  <LoaderCircle
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                  Logging out...
                </>
              ) : (
                <>
                  <LogOut className="size-4" aria-hidden="true" />
                  Log out
                </>
              )}
            </Button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Reset account
              </p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                Clear followed portals, preferences, resume, search runs, and
                saved jobs while keeping your login account.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={isResettingAccount}
              onClick={() => setIsResetDialogOpen(true)}
              className="w-full sm:w-auto"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset account
            </Button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-destructive">
                Delete account
              </p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                Permanently remove your account, resume, and all workspace data.
                This cannot be undone.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeletingAccount}
              onClick={() => {
                setDeleteConfirmText('');
                setIsDeleteDialogOpen(true);
              }}
              className="w-full sm:w-auto"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete account
            </Button>
          </div>

          {accountFeedback && (
            <p
              role={accountFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                accountFeedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-destructive'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {accountFeedback.message}
            </p>
          )}
        </div>
      </section>

      <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset account data?</DialogTitle>
            <DialogDescription>
              This clears your followed portals, quick-search selections,
              private portals, job preferences, resume, search history, saved
              jobs, and mailing preferences. Your login email and password will
              stay active.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col! sm:flex-row!">
            <Button
              type="button"
              variant="outline"
              disabled={isResettingAccount}
              onClick={() => setIsResetDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isResettingAccount}
              onClick={handleResetAccount}
            >
              {isResettingAccount ? 'Resetting...' : 'Yes, reset account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete account permanently?</DialogTitle>
            <DialogDescription>
              This permanently deletes your account, uploaded resume, and all
              workspace data. Type <strong>DELETE</strong> below to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="delete-account-confirm">Confirmation</Label>
            <Input
              id="delete-account-confirm"
              value={deleteConfirmText}
              onChange={(event) => setDeleteConfirmText(event.target.value)}
              placeholder="Type DELETE"
              disabled={isDeletingAccount}
            />
          </div>
          <DialogFooter className="flex-col! sm:flex-row!">
            <Button
              type="button"
              variant="outline"
              disabled={isDeletingAccount}
              onClick={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                isDeletingAccount ||
                deleteConfirmText.trim().toUpperCase() !== 'DELETE'
              }
              onClick={handleDeleteAccount}
            >
              {isDeletingAccount ? 'Deleting...' : 'Delete account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
