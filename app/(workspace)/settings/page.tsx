import Link from 'next/link';
import { LockKeyhole, Settings } from 'lucide-react';
import { SettingsForm } from '@/features/settings/components/settings-form';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';

export default async function SettingsPage() {
  const viewer = await getWorkspaceViewer();

  if (viewer.kind === 'guest') {
    return (
      <SettingsLayout>
        <GuestSettingsGate />
      </SettingsLayout>
    );
  }

  return (
    <SettingsLayout>
      <SettingsForm
        initialName={viewer.user.name}
        email={viewer.user.email}
      />
    </SettingsLayout>
  );
}

function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
          <Settings className="size-4" aria-hidden="true" />
          Settings
        </p>

        <h2 className="mt-1 text-xl font-semibold tracking-tight">
          Manage your account
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Update your display name, change your password, and manage your
          account security.
        </p>
      </header>

      {children}
    </div>
  );
}

function GuestSettingsGate() {
  return (
    <section className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <div className="p-6 sm:p-8">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-gold/15 text-mustard sm:mx-0">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </div>

        <h3 className="mt-5 text-center text-lg font-semibold text-foreground sm:text-left">
          Log in to manage account settings
        </h3>

        <p className="mt-2 max-w-xl text-center text-sm leading-6 text-muted-foreground sm:text-left">
          Profile details and password settings belong to your verified account.
          Log in or create an account to manage them.
        </p>

        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <Link
            href="/sign-in"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            Log in
          </Link>

          <Link
            href="/sign-up"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-border/50 bg-white px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            Create account
          </Link>
        </div>
      </div>
    </section>
  );
}
