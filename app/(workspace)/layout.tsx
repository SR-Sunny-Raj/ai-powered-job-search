import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import type { AppShellViewer } from '@/components/layout/types';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';

export const instant = false;

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const viewer = await getWorkspaceViewer();

  const shellViewer: AppShellViewer =
    viewer.kind === 'guest'
      ? {
          kind: 'guest',
        }
      : {
          kind: 'authenticated',
          userName: viewer.user.name,
          userEmail: viewer.user.email,
        };

  return <AppShell viewer={shellViewer}>{children}</AppShell>;
}
