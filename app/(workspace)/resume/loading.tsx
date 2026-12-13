export default function ResumeLoading() {
  return (
    <div
      aria-label="Loading resume"
      aria-busy="true"
      className="mx-auto w-full max-w-6xl"
    >
      <span className="sr-only">Loading resume</span>

      <header className="mb-8">
        <div className="h-5 w-20 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-7 w-72 max-w-full animate-pulse rounded bg-muted" />
        <div className="mt-3 h-4 w-[32rem] max-w-full animate-pulse rounded bg-muted" />
      </header>

      <div className="overflow-hidden rounded-2xl border border-card-border/80 bg-card">
        <div className="flex items-start justify-between border-b border-divider px-6 py-5 sm:px-8">
          <div className="space-y-2">
            <div className="h-5 w-28 animate-pulse rounded bg-muted" />
            <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
          </div>
          <div className="h-6 w-24 animate-pulse rounded-full bg-muted" />
        </div>

        <div className="space-y-4 px-6 py-6 sm:px-8">
          <div className="h-5 w-40 animate-pulse rounded bg-muted" />
          <div className="h-44 animate-pulse rounded-xl bg-muted" />
        </div>

        <div className="flex justify-end border-t border-divider bg-muted/50 px-6 py-5 sm:px-8">
          <div className="h-10 w-36 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}
