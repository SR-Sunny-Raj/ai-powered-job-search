'use client';

import { useState, type ReactNode } from 'react';
import { AppHeader } from './app-header';
import { AppSidebar } from './app-sidebar';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';

type AppShellProps = {
  children: ReactNode;
  userName: string;
  userEmail: string;
};

export function AppShell({
  children,
  userName,
  userEmail,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-dvh min-w-0 bg-background">
      <div className="hidden lg:block">
        <AppSidebar />
      </div>
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent>
          <SheetTitle className="sr-only">Main navigation</SheetTitle>
          <AppSidebar
            mobile
            onClose={() => setMobileMenuOpen(false)}
            onNavigate={() => setMobileMenuOpen(false)}
          />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          userName={userName}
          userEmail={userEmail}
          onMenuClick={() => setMobileMenuOpen(true)}
        />
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
