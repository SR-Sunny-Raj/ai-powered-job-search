'use client';

import Link from 'next/link';
import { CheckCircle2, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth/auth-client';

type ResetPasswordFormProps = {
  token: string;
};

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    setError('');

    if (password.length < 8) {
      setError('Your new password must be at least 8 characters.');
      return;
    }

    if (password !== confirmation) {
      setError('Passwords do not match.');
      return;
    }

    setPending(true);

    try {
      const result = await authClient.resetPassword({
        newPassword: password,
        token,
      });

      if (result.error) {
        setError(
          result.error.message || 'The reset link is invalid or has expired.',
        );
        return;
      }

      setCompleted(true);
    } catch (resetError) {
      console.error('Password reset failed:', resetError);
      setError(
        'Could not reset your password. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  if (completed) {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-green-100 text-green-700">
          <CheckCircle2 className="size-7" aria-hidden="true" />
        </div>

        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            Password updated
          </h2>

          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Your password was reset successfully. Sign in using your new
            password.
          </p>
        </div>

        <Link
          href="/sign-in"
          className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#333] bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:border-[#242424] hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={pending}
      className="space-y-4"
    >
      <PasswordField
        id="new-password"
        label="New password"
        value={password}
        show={showPassword}
        onChange={setPassword}
        onToggle={() => setShowPassword((current) => !current)}
        disabled={pending}
      />

      <PasswordField
        id="confirm-new-password"
        label="Confirm new password"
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
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        )}

        {pending ? 'Resetting password…' : 'Reset password'}
      </Button>
    </form>
  );
}

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  show: boolean;
  onChange: (value: string) => void;
  onToggle: () => void;
  disabled: boolean;
};

function PasswordField({
  id,
  label,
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
          placeholder="At least 8 characters"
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
