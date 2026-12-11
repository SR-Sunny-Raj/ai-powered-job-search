'use client';

import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth/auth-client';
import Link from 'next/link';

export default function SignUpPage() {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');

    setError('');
    setPending(true);

    try {
      const name = String(data.get('name') ?? '').trim();
      if (!name) {
        setError('Enter your name.');
        return;
      }

      const result = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL: '/sign-in',
      });

      if (result.error) {
        setError(result.error.message || 'Could not create the account.');
        return;
      }

      setSubmitted(true);
    } catch {
      setError(
        'Could not complete registration. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <main className="mx-auto max-w-sm p-6">
        <h1 className="mb-4 text-2xl font-semibold">Check your inbox</h1>
        <p>Open the verification link in your email, then sign in.</p>
        <Link href="/sign-in" className="mt-4 inline-block underline">
          Go to sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="mb-4 text-2xl font-semibold">Create an account</h1>
      <form onSubmit={handleSubmit} className="grid gap-4">
        <label className="grid gap-1">
          Name
          <input
            className="rounded border p-2"
            name="name"
            autoComplete="name"
            required
          />
        </label>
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
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="rounded border p-2" type="submit" disabled={pending}>
          {pending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </main>
  );
}
