export default function WorkspaceLoading() {
  return (
    <div
      className="mx-auto w-full max-w-7xl animate-pulse"
      role="status"
      aria-label="Loading workspace"
    >
      <span className="sr-only">Loading workspace</span>

      <div className="h-4 w-32 rounded bg-muted" />
      <div className="mt-3 h-9 w-72 max-w-full rounded-lg bg-muted" />
      <div className="mt-3 h-4 w-full max-w-xl rounded bg-muted" />

      <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
        {[1, 2].map((card) => (
          <div
            key={card}
            className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
          >
            <div className="border-b border-divider px-5 py-5 sm:px-6">
              <div className="h-5 w-40 rounded bg-muted" />
              <div className="mt-2 h-3 w-64 max-w-full rounded bg-muted" />
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="flex items-center gap-4">
                  <div className="size-10 shrink-0 rounded-xl bg-muted" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded bg-muted" />
                    <div className="h-3 w-1/2 rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
