'use client';

import Link from 'next/link';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getVerificationResendStatus } from '@/features/auth/actions';
import { authClient } from '@/lib/auth/auth-client';

function isEmailNotVerifiedError(error: {
  code?: string;
  status?: number;
  message?: string;
}) {
  return (
    error.code === 'EMAIL_NOT_VERIFIED' ||
    (error.status === 403 &&
      Boolean(error.message?.toLowerCase().includes('not verified')))
  );
}

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [resendPending, setResendPending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || resendPending) {
      return;
    }

    const trimmedEmail = email.trim();

    setError('');
    setUnverifiedEmail('');
    setCanResendVerification(false);
    setResendSuccess('');
    setPending(true);

    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (result.error) {
        setError(result.error.message || 'Sign-in failed. Please try again.');

        if (isEmailNotVerifiedError(result.error)) {
          try {
            const { canResend } =
              await getVerificationResendStatus(trimmedEmail);

            if (canResend) {
              setUnverifiedEmail(trimmedEmail);
              setCanResendVerification(true);
            }
          } catch (statusError) {
            console.error(
              'Could not check verification resend status:',
              statusError,
            );
          }
        }

        return;
      }

      window.location.replace('/dashboard');
    } catch (signInError) {
      console.error('Sign-in failed:', signInError);
      setError(
        'Could not complete sign-in. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  async function handleResendVerification() {
    if (!unverifiedEmail || resendPending) {
      return;
    }

    setResendPending(true);
    setResendSuccess('');

    try {
      const result = await authClient.sendVerificationEmail({
        email: unverifiedEmail,
        callbackURL: '/sign-in',
      });

      if (result.error) {
        setError(
          result.error.message ||
            'Could not resend verification email. Please try again.',
        );
        return;
      }

      setError('');
      setCanResendVerification(false);
      setResendSuccess(
        `Verification email sent to ${unverifiedEmail}. Check your inbox — the link is valid for 1 hour.`,
      );
    } catch (resendError) {
      console.error('Resend verification failed:', resendError);
      setError(
        'Could not resend verification email. Check your connection and try again.',
      );
    } finally {
      setResendPending(false);
    }
  }

  return (
    <AuthShell
      title="Sign in to your account"
      description="Access your preferred portals, search setup, and saved opportunities."
      footer={
        <p>
          Don&apos;t have an account?{' '}
          <Link
            href="/sign-up"
            className="font-semibold text-primary transition-colors hover:text-primary-hover"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <div className="mb-5 rounded-xl border border-gold/30 bg-gold/10 px-4 py-2.5">
        <p className="text-sm leading-6 text-mustard">
          <span className="font-semibold text-foreground">
            Exploring the site?
          </span>{' '}
          Continue as a guest and save your temporary portals after signing in.
        </p>
      </div>

      <form onSubmit={handleSubmit} aria-busy={pending} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="sign-in-email">Email address</Label>

          <Input
            id="sign-in-email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (unverifiedEmail || canResendVerification || resendSuccess) {
                setUnverifiedEmail('');
                setCanResendVerification(false);
                setResendSuccess('');
              }
            }}
            placeholder="you@example.com"
            disabled={pending || resendPending}
            className="h-11"
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="sign-in-password">Password</Label>

            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-primary transition-colors hover:text-primary-hover hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <div className="relative">
            <Input
              id="sign-in-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              disabled={pending}
              className="h-11 pr-11"
              required
            />

            <button
              type="button"
              onClick={() => setShowPassword((currentValue) => !currentValue)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              disabled={pending}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="space-y-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-destructive"
          >
            <p>{error}</p>
            {canResendVerification && unverifiedEmail && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-200/80 pt-2">
                <span className="text-xs text-destructive/90">
                  Your previous verification link has expired.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={resendPending}
                  onClick={handleResendVerification}
                  className="h-8 border-red-300 bg-white text-xs font-semibold text-destructive hover:bg-red-50"
                >
                  {resendPending && (
                    <LoaderCircle
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  {resendPending ? 'Sending…' : 'Resend verification email'}
                </Button>
              </div>
            )}
          </div>
        )}

        {resendSuccess && (
          <p
            role="status"
            className="rounded-lg border border-gold/30 bg-gold/10 px-3 py-2.5 text-sm text-mustard"
          >
            {resendSuccess}
          </p>
        )}

        <Button
          type="submit"
          disabled={pending || resendPending}
          className="h-11 w-full"
        >
          {pending && (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          )}

          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <Link
        href="/dashboard"
        className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl border border-border/50 bg-white px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Continue without signing in
      </Link>

      <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
        Temporary guest portals and selections in this browser tab will be
        imported automatically when you sign in.
      </p>
    </AuthShell>
  );
}
