import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { auth } from '@/lib/auth/auth';

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  return (
    <AppShell
      userName={session.user.name || 'User'}
      userEmail={session.user.email}
    >
      {children}
    </AppShell>
  );
}
