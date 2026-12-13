import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="text-4xl font-semibold">AI Powered Job Search</h1>
      <p className="mt-4 text-lg">
        Create an account to save your workspace, or explore the app as a guest.
      </p>
      <nav aria-label="Account" className="mt-8 flex gap-6">
        <Link href="/dashboard" className="underline">
          Continue as guest
        </Link>
        <Link href="/sign-up" className="font-semibold underline">
          Create an account
        </Link>
        <Link href="/sign-in" className="underline">
          Sign in
        </Link>
      </nav>
    </main>
  );
}
