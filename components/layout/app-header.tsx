'use client';

import { Menu } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { navigationItems } from './navigation';
import type { AppShellViewer } from './types';
import { GuestUserMenu, UserMenu } from './user-menu';

type AppHeaderProps = {
  viewer: AppShellViewer;
  onMenuClick: () => void;
};

function getPageDetails(pathname: string) {
  if (pathname === '/settings' || pathname.startsWith('/settings/')) {
    return {
      title: 'Settings',
      description: 'Manage your profile name, password, and account security.',
    };
  }

  return (
    navigationItems.find(
      (item) =>
        item.href &&
        (pathname === item.href || pathname.startsWith(`${item.href}/`)),
    ) ?? navigationItems[0]
  );
}

export function AppHeader({ viewer, onMenuClick }: AppHeaderProps) {
  const pathname = usePathname();
  const currentPage = getPageDetails(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-20 shrink-0 items-center justify-between border-b border-border/80 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/50 bg-white text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
            {currentPage.title}
          </h1>

          <p className="mt-0.5 hidden truncate text-sm text-muted-foreground md:block">
            {currentPage.description}
          </p>
        </div>
      </div>

      {viewer.kind === 'authenticated' ? (
        <UserMenu userName={viewer.userName} userEmail={viewer.userEmail} />
      ) : (
        <GuestUserMenu />
      )}
    </header>
  );
}
