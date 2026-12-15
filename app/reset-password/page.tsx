import { Suspense } from 'react';
import Link from 'next/link';
import { CircleAlert } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';

type ResetPasswordPageProps = {
  searchParams: Promise<{
    token?: string | string[];
    error?: string | string[];
  }>;
};

function getSingleValue(value: string | string[] | undefined) {
  return typeof value === 'string' ? value : null;
}

export default function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  return (
    <Suspense
      fallback={
        <AuthShell
          title="Choose a new password"
          description="Enter a new password for your AI Powered Job Search account."
          footer={
            <p>
              Return to{' '}
              <Link
                href="/sign-in"
                className="font-semibold text-primary transition-colors hover:text-primary-hover"
              >
                sign in
              </Link>
            </p>
          }
        >
          <div className="h-44 animate-pulse rounded-xl bg-muted" />
        </AuthShell>
      }
    >
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPasswordContent({
  searchParams,
}: ResetPasswordPageProps) {
  const query = await searchParams;
  const token = getSingleValue(query.token);
  const error = getSingleValue(query.error);
  const invalidToken = error === 'INVALID_TOKEN' || !token;

  return (
    <AuthShell
      title={
        invalidToken ? 'Reset link unavailable' : 'Choose a new password'
      }
      description={
        invalidToken
          ? 'This password-reset link is invalid or has expired.'
          : 'Enter a new password for your AI Powered Job Search account.'
      }
      footer={
        <p>
          Return to{' '}
          <Link
            href="/sign-in"
            className="font-semibold text-primary transition-colors hover:text-primary-hover"
          >
            sign in
          </Link>
        </p>
      }
    >
      {invalidToken ? (
        <div className="space-y-6 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-100 text-destructive">
            <CircleAlert className="size-7" aria-hidden="true" />
          </div>

          <p className="text-sm leading-6 text-muted-foreground">
            Request a new reset link to continue.
          </p>

          <Link
            href="/forgot-password"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#333] bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:border-[#242424] hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Request another link
          </Link>
        </div>
      ) : (
        <ResetPasswordForm token={token} />
      )}
    </AuthShell>
  );
}
