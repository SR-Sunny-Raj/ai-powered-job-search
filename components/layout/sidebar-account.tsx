'use client';

import { LoaderCircle, LogOut } from 'lucide-react';
import { useState } from 'react';
import { authClient } from '@/lib/auth/auth-client';

type SidebarAccountProps = {
  userName: string;
  userEmail: string;
  onNavigate?: () => void;
};

function getInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || 'U';
}

export function SidebarAccount({
  userName,
  userEmail,
  onNavigate,
}: SidebarAccountProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  async function handleSignOut() {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);
    setSignOutError('');

    try {
      const result = await authClient.signOut();

      if (result.error) {
        setSignOutError(result.error.message || 'Sign-out failed. Try again.');
        setIsSigningOut(false);
        return;
      }

      onNavigate?.();
      window.location.replace('/sign-in');
    } catch (error) {
      console.error('Sign-out failed:', error);
      setSignOutError('Could not confirm sign-out. Check your connection.');
      setIsSigningOut(false);
    }
  }

  return (
    <div className="mt-2 shrink-0 border-t border-white/10 pt-3">
      <div className="flex min-w-0 items-center gap-3 px-2">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-sm font-semibold text-gold"
        >
          {getInitial(userName)}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{userName}</p>
          <p className="truncate text-xs text-stone-400" title={userEmail}>
            {userEmail}
          </p>
        </div>

        <button
          type="button"
          disabled={isSigningOut}
          onClick={handleSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-destructive/80 hover:text-white focus-visible:outline-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSigningOut ? (
            <LoaderCircle
              className="size-4 animate-spin"
              aria-hidden="true"
            />
          ) : (
            <LogOut className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {signOutError && (
        <p
          role="alert"
          className="mt-2 px-2 text-xs leading-5 text-red-300"
        >
          {signOutError}
        </p>
      )}
    </div>
  );
}
