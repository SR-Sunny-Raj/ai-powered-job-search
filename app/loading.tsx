import { LoaderCircle } from 'lucide-react';

export default function RootLoading() {
  return (
    <main
      className="flex min-h-dvh items-center justify-center bg-background"
      role="status"
      aria-label="Loading application"
    >
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <LoaderCircle className="size-7 animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium">Loading AI Powered Job Search...</p>
      </div>
    </main>
  );
}
