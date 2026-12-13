export default function JobPreferencesLoading() {
  return (
    <div
      aria-label="Loading job preferences"
      aria-busy="true"
      className="mx-auto w-full max-w-6xl"
    >
      <span className="sr-only">Loading job preferences</span>

      <header className="mb-8">
        <div className="h-5 w-28 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-7 w-72 max-w-full animate-pulse rounded bg-muted" />
        <div className="mt-3 h-4 w-[32rem] max-w-full animate-pulse rounded bg-muted" />
      </header>

      <div className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <div className="flex items-start justify-between gap-4 border-b border-divider px-6 py-5 sm:px-8">
          <div className="space-y-2">
            <div className="h-5 w-32 animate-pulse rounded bg-muted" />
            <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
          </div>

          <div className="h-6 w-24 animate-pulse rounded-full bg-muted" />
        </div>

        {[1, 2, 3].map((section) => (
          <section
            key={section}
            className="space-y-6 border-b border-divider px-6 py-6 last:border-b-0 sm:px-8"
          >
            <div className="space-y-2">
              <div className="h-5 w-44 animate-pulse rounded bg-muted" />
              <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-20 animate-pulse rounded-xl bg-muted" />
              <div className="h-20 animate-pulse rounded-xl bg-muted" />
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-12 animate-pulse rounded-xl bg-muted" />
              <div className="h-12 animate-pulse rounded-xl bg-muted" />
              <div className="h-12 animate-pulse rounded-xl bg-muted" />
            </div>
          </section>
        ))}

        <div className="flex flex-col-reverse gap-3 border-t border-divider bg-muted/50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="h-4 w-36 animate-pulse rounded bg-muted" />

          <div className="flex gap-2">
            <div className="h-10 w-32 animate-pulse rounded-xl bg-muted" />
            <div className="h-10 w-36 animate-pulse rounded-xl bg-muted" />
          </div>
        </div>
      </div>
    </div>
  );
}
