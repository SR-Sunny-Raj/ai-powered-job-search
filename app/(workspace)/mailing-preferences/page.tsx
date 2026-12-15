import Link from 'next/link';
import { LockKeyhole, Mail } from 'lucide-react';
import { MailingPreferencesForm } from '@/features/mailing-preferences/components/mailing-preferences-form';
import { DEFAULT_MAILING_PREFERENCES } from '@/features/mailing-preferences/constants';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';

export default async function MailingPreferencesPage() {
  const viewer = await getWorkspaceViewer();

  if (viewer.kind === 'guest') {
    return (
      <MailingPreferencesLayout>
        <GuestMailingPreferenceGate />
      </MailingPreferencesLayout>
    );
  }

  const savedPreference = await prisma.mailingPreference.findUnique({
    where: {
      userId: viewer.user.id,
    },
    select: {
      enabled: true,
      frequency: true,
      minMatchScore: true,
      maxJobsPerDigest: true,
      lastDigestSentAt: true,
    },
  });

  const initialValues = savedPreference
    ? {
        enabled: savedPreference.enabled,
        frequency: savedPreference.frequency,
        minMatchScore: savedPreference.minMatchScore,
        maxJobsPerDigest: savedPreference.maxJobsPerDigest,
      }
    : DEFAULT_MAILING_PREFERENCES;

  return (
    <MailingPreferencesLayout>
      <MailingPreferencesForm
        initialValues={initialValues}
        lastDigestSentAt={
          savedPreference?.lastDigestSentAt?.toISOString() ?? null
        }
      />
    </MailingPreferencesLayout>
  );
}

function MailingPreferencesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
          <Mail className="size-4" aria-hidden="true" />
          Mailing Preference
        </p>

        <h2 className="mt-1 text-xl font-semibold tracking-tight">
          Job alert delivery
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Control your scheduled job match digest emails, cadence, and match
          score threshold.
        </p>
      </header>

      {children}
    </div>
  );
}

function GuestMailingPreferenceGate() {
  return (
    <section className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <div className="p-6 sm:p-8">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-gold/15 text-mustard sm:mx-0">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </div>

        <h3 className="mt-5 text-center text-lg font-semibold text-foreground sm:text-left">
          Log in to manage email digests
        </h3>

        <p className="mt-2 max-w-xl text-center text-sm leading-6 text-muted-foreground sm:text-left">
          Scheduled job match digests require a verified account email address.
          Log in or create an account to customize your delivery schedule.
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
