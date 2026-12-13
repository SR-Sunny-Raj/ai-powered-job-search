import 'server-only';

import { cache } from 'react';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';

export type WorkspaceViewer =
  | {
      kind: 'guest';
    }
  | {
      kind: 'authenticated';
      user: {
        id: string;
        name: string;
        email: string;
      };
    };

export const getWorkspaceViewer = cache(async (): Promise<WorkspaceViewer> => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      kind: 'guest',
    };
  }

  return {
    kind: 'authenticated',
    user: {
      id: session.user.id,
      name: session.user.name || 'User',
      email: session.user.email,
    },
  };
});
