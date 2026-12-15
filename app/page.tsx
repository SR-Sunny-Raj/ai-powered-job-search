import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';

export default function Home() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  );
}

async function RootRedirect() {
  const viewer = await getWorkspaceViewer();
  return redirect(viewer.kind === 'authenticated' ? '/dashboard' : '/sign-in');
}
