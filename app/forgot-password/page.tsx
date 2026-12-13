'use client';

import Link from 'next/link';
import { LoaderCircle, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth/auth-client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setError('');
    setPending(true);

    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: '/reset-password',
      });

      if (result.error) {
        setError(
          result.error.message ||
            'We could not process the password-reset request.',
        );
        return;
      }

      setSubmitted(true);
    } catch (requestError) {
      console.error('Password-reset request failed:', requestError);
      setError(
        'Could not request a password reset. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title={submitted ? 'Check your email' : 'Reset your password'}
      description={
        submitted
          ? 'If an account exists for this address, a password-reset link has been sent.'
          : 'Enter your account email and we will send you a secure password-reset link.'
      }
      footer={
        <p>
          Remember your password?{' '}
          <Link
            href="/sign-in"
            className="font-semibold text-primary transition-colors hover:text-primary-hover"
          >
            Return to sign in
          </Link>
        </p>
      }
    >
      {submitted ? (
        <div className="space-y-6 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-gold/15 text-mustard">
            <MailCheck className="size-7" aria-hidden="true" />
          </div>

          <p className="text-sm leading-6 text-muted-foreground">
            Check your inbox and follow the link to choose a new password. The
            link expires after one hour.
          </p>

          <Link
            href="/sign-in"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#333] bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:border-[#242424] hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Return to sign in
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          aria-busy={pending}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="reset-email">Email address</Label>

            <Input
              id="reset-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              disabled={pending}
              className="h-11"
              required
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <Button type="submit" disabled={pending} className="h-11 w-full">
            {pending && (
              <LoaderCircle
                className="size-4 animate-spin"
                aria-hidden="true"
              />
            )}

            {pending ? 'Sending reset link…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
