'use client';

import { useState, type ReactNode } from 'react';
import { AppHeader } from './app-header';
import { AppSidebar } from './app-sidebar';
import type { AppShellViewer } from './types';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { GuestWorkspaceProvider } from '@/features/guest-workspace/components/guest-workspace-provider';
import { GuestWorkspaceImporter } from '@/features/guest-workspace/components/guest-workspace-importer';

type AppShellProps = {
  children: ReactNode;
  viewer: AppShellViewer;
};

export function AppShell({ children, viewer }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <GuestWorkspaceProvider>
      {viewer.kind === 'authenticated' && <GuestWorkspaceImporter />}
      <div className="flex min-h-dvh min-w-0 bg-background">
        <div className="hidden lg:block">
          <AppSidebar viewer={viewer} />
        </div>

        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent>
            <SheetTitle className="sr-only">Main navigation</SheetTitle>

            <AppSidebar
              viewer={viewer}
              mobile
              onClose={() => setMobileMenuOpen(false)}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            viewer={viewer}
            onMenuClick={() => setMobileMenuOpen(true)}
          />

          <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </GuestWorkspaceProvider>
  );
}
