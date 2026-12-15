'use client';

import Link from 'next/link';
import { Eye, EyeOff, LoaderCircle, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { checkExistingSignUpEmail } from '@/features/auth/actions';
import { authClient } from '@/lib/auth/auth-client';

export default function SignUpPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Enter your name.');
      return;
    }

    if (password.length < 8) {
      setError('Your password must be at least 8 characters.');
      return;
    }

    if (password !== confirmation) {
      setError('Passwords do not match.');
      return;
    }

    setPending(true);

    try {
      const { exists } = await checkExistingSignUpEmail(trimmedEmail);

      if (exists) {
        setError(
          'An account already exists with this email address. Please sign in instead.',
        );
        return;
      }

      const result = await authClient.signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
        callbackURL: '/sign-in',
      });

      if (result.error) {
        const message = result.error.message || '';
        setError(
          message.toLowerCase().includes('already exists')
            ? 'An account already exists with this email address. Please sign in instead.'
            : message || 'Could not create the account.',
        );
        return;
      }

      setSubmittedEmail(trimmedEmail);
    } catch (registrationError) {
      console.error('Registration failed:', registrationError);
      setError(
        'Could not complete registration. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title={submittedEmail ? 'Check your inbox' : 'Create your account'}
      description={
        submittedEmail
          ? 'Verify your email address before signing in to your workspace.'
          : 'Create your account to save portals, preferences, and opportunities.'
      }
      footer={
        <p>
          Already have an account?{' '}
          <Link
            href="/sign-in"
            className="font-semibold text-primary transition-colors hover:text-primary-hover"
          >
            Sign in
          </Link>
        </p>
      }
    >
      {submittedEmail ? (
        <div className="space-y-6 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-gold/15 text-mustard">
            <MailCheck className="size-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-semibold tracking-tight text-foreground">
              Verification email sent
            </h2>

            <p className="text-sm leading-6 text-muted-foreground">
              We sent a verification link to{' '}
              <span className="font-semibold text-foreground">
                {submittedEmail}
              </span>
              . Open the link, then return to sign in.
            </p>
          </div>

          <p className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm leading-6 text-mustard">
            If you do not see the message, check your spam or junk folder.
          </p>

          <Link
            href="/sign-in"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#333] bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:border-[#242424] hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Continue to sign in
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-5 rounded-xl border border-gold/30 bg-gold/10 px-4 py-2.5">
            <p className="text-sm leading-6 text-mustard">
              <span className="font-semibold text-foreground">
                Exploring the site?
              </span>{' '}
              Continue as a guest now and import temporary portal selections
              after creating your account.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            aria-busy={pending}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="sign-up-name">Full name</Label>

              <Input
                id="sign-up-name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Sunny Raj"
                minLength={2}
                maxLength={100}
                disabled={pending}
                className="h-11"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sign-up-email">Email address</Label>

              <Input
                id="sign-up-email"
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

            <PasswordField
              id="sign-up-password"
              label="Password"
              placeholder="At least 8 characters"
              value={password}
              show={showPassword}
              onChange={setPassword}
              onToggle={() => setShowPassword((current) => !current)}
              disabled={pending}
            />

            <PasswordField
              id="sign-up-password-confirmation"
              label="Confirm password"
              placeholder="Enter your password again"
              value={confirmation}
              show={showConfirmation}
              onChange={setConfirmation}
              onToggle={() => setShowConfirmation((current) => !current)}
              disabled={pending}
            />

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

              {pending ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <Link
            href="/dashboard"
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-xl border border-border/50 bg-white px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Continue without creating an account
          </Link>

          <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">
            Temporary guest portals and selections in this browser tab will be
            imported automatically after you sign in.
          </p>
        </>
      )}
    </AuthShell>
  );
}

type PasswordFieldProps = {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  show: boolean;
  onChange: (value: string) => void;
  onToggle: () => void;
  disabled: boolean;
};

function PasswordField({
  id,
  label,
  placeholder,
  value,
  show,
  onChange,
  onToggle,
  disabled,
}: PasswordFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>

      <div className="relative">
        <Input
          id={id}
          name={id}
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          minLength={8}
          maxLength={128}
          disabled={disabled}
          className="h-11 pr-11"
          required
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={show ? `Hide ${label}` : `Show ${label}`}
          aria-pressed={show}
          disabled={disabled}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {show ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
