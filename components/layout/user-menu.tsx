'use client';

import { Menu } from '@base-ui/react/menu';
import {
  ChevronDown,
  LoaderCircle,
  LogIn,
  LogOut,
  Settings,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { authClient } from '@/lib/auth/auth-client';

type UserMenuProps = {
  userName: string;
  userEmail: string;
};

function getInitials(name: string) {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U'
  );
}

function AccountMenuTrigger({
  userName,
  userEmail,
}: {
  userName: string;
  userEmail: string;
}) {
  return (
    <Menu.Trigger className="group flex min-w-0 items-center gap-2 rounded-xl p-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/20 sm:gap-3 sm:pr-2.5">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-xs font-bold text-mustard">
        {getInitials(userName)}
      </span>
      <span className="hidden min-w-0 sm:block">
        <span className="block max-w-36 truncate text-sm font-semibold">
          {userName}
        </span>
        <span className="block max-w-36 truncate text-xs text-muted-foreground">
          {userEmail}
        </span>
      </span>
      <ChevronDown
        className="hidden size-4 text-muted-foreground transition-transform group-data-popup-open:rotate-180 sm:block"
        aria-hidden="true"
      />
    </Menu.Trigger>
  );
}

export function UserMenu({ userName, userEmail }: UserMenuProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  async function handleSignOut() {
    setIsSigningOut(true);
    setSignOutError('');

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setSignOutError(result.error.message || 'Sign-out failed. Try again.');
        setIsSigningOut(false);
        return;
      }
      window.location.replace('/sign-in');
    } catch (error) {
      console.error('Sign-out failed:', error);
      setSignOutError('Could not confirm sign-out. Check your connection.');
      setIsSigningOut(false);
    }
  }

  return (
    <Menu.Root modal={false}>
      <AccountMenuTrigger userName={userName} userEmail={userEmail} />
      <Menu.Portal>
        <Menu.Positioner
          align="end"
          side="bottom"
          sideOffset={8}
          className="z-50"
        >
          <Menu.Popup className="w-72 rounded-xl border border-border bg-white p-2 shadow-xl outline-none">
            <div className="px-2 py-2">
              <p className="truncate text-sm font-semibold">{userName}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {userEmail}
              </p>
            </div>
            <div className="my-1 h-px bg-border" />
            <Menu.Item
              render={
                <Link
                  href="/settings"
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-foreground outline-none focus:bg-muted"
                />
              }
            >
              <Settings className="size-4" aria-hidden="true" />
              Settings
            </Menu.Item>
            <Menu.Item
              disabled={isSigningOut}
              onClick={handleSignOut}
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-destructive outline-none focus:bg-destructive/10 data-disabled:cursor-not-allowed data-disabled:opacity-50"
            >
              {isSigningOut ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="size-4" aria-hidden="true" />
              )}
              {isSigningOut ? 'Signing out…' : 'Sign out'}
            </Menu.Item>
            {signOutError && (
              <p role="alert" className="px-2 py-2 text-xs text-destructive">
                {signOutError}
              </p>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function GuestUserMenu() {
  const userName = 'Guest';
  const userEmail = 'You@example.com';

  return (
    <Menu.Root modal={false}>
      <AccountMenuTrigger userName={userName} userEmail={userEmail} />
      <Menu.Portal>
        <Menu.Positioner
          align="end"
          side="bottom"
          sideOffset={8}
          className="z-50"
        >
          <Menu.Popup className="w-72 rounded-xl border border-border bg-white p-2 shadow-xl outline-none">
            <div className="px-2 py-2">
              <p className="truncate text-sm font-semibold">{userName}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {userEmail}
              </p>
            </div>

            <div className="my-1 h-px bg-border" />

            <Link
              href="/sign-in"
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
            >
              <LogIn className="size-4" aria-hidden="true" />
              Log in
            </Link>

            <Link
              href="/sign-up"
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
            >
              <UserPlus className="size-4" aria-hidden="true" />
              Create account
            </Link>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
