'use client';

import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth/auth-client';
import Link from 'next/link';

export default function SignInPage() {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');

    setError('');
    setPending(true);

    try {
      const result = await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(result.error.message || 'Sign-in failed. Please try again.');
        return;
      }

      window.location.replace('/dashboard');
    } catch {
      setError(
        'Could not complete sign-in. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="mb-4 text-2xl font-semibold">Sign in</h1>
      <form onSubmit={handleSubmit} className="grid gap-4">
        <label className="grid gap-1">
          Email
          <input
            className="rounded border p-2"
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        </label>
        <label className="grid gap-1">
          Password
          <input
            className="rounded border p-2"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="rounded border p-2" type="submit" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <Link href="/sign-up" className="mt-4 inline-block underline">
        Create an account
      </Link>
    </main>
  );
}
