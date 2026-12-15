import Link from 'next/link';
import { FileText, LockKeyhole } from 'lucide-react';
import { ResumeManager } from '@/features/resume/components/resume-manager';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';

export default async function ResumePage() {
  const viewer = await getWorkspaceViewer();

  if (viewer.kind === 'guest') {
    return (
      <ResumeLayout>
        <GuestResumeGate />
      </ResumeLayout>
    );
  }

  const resume = await prisma.resume.findUnique({
    where: {
      userId: viewer.user.id,
    },
    select: {
      originalFilename: true,
      contentType: true,
      size: true,
      updatedAt: true,
    },
  });

  return (
    <ResumeLayout>
      <ResumeManager
        userId={viewer.user.id}
        initialResume={
          resume
            ? {
                ...resume,
                updatedAt: resume.updatedAt.toISOString(),
              }
            : null
        }
      />
    </ResumeLayout>
  );
}

function ResumeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
          <FileText className="size-4" aria-hidden="true" />
          Resume
        </p>

        <h2 className="mt-1 text-xl font-semibold tracking-tight">
          Manage your current resume
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Store one private resume for AI-assisted matching and future job
          application workflows.
        </p>
      </header>

      {children}
    </div>
  );
}

function GuestResumeGate() {
  return (
    <section className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <div className="p-6 sm:p-8">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-gold/15 text-mustard sm:mx-0">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </div>

        <h3 className="mt-5 text-center text-lg font-semibold text-foreground sm:text-left">
          Log in to manage your resume
        </h3>

        <p className="mt-2 max-w-xl text-center text-sm leading-6 text-muted-foreground sm:text-left">
          Resume files are private account data and can only be uploaded,
          downloaded, replaced, or deleted while you are logged in.
        </p>

        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <Link
            href="/sign-in"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            Log in
          </Link>

          <Link
            href="/sign-up"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-border/50 bg-white px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            Create account
          </Link>
        </div>
      </div>
    </section>
  );
}
