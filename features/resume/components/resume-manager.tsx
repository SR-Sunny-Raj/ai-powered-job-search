'use client';

import { upload } from '@vercel/blob/client';
import {
  Download,
  FileText,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getResumeExtension,
  getResumeNamespace,
  isValidResumeFile,
  type ResumeSummary,
} from '@/features/resume/resume';
import {
  deleteResume,
  extractAndApplyResumePreferences,
} from '@/features/resume/server/actions';

type ResumeManagerProps = {
  userId: string;
  initialResume: ResumeSummary | null;
};

type Feedback = {
  type: 'success' | 'error';
  message: string;
} | null;

function formatFileSize(size: number) {
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
  }).format(new Date(value));
}

function getFileValidationMessage(file: File) {
  if (!isValidResumeFile(file.name, file.type, file.size)) {
    return 'Choose a PDF or DOCX file no larger than 5 MB.';
  }

  return null;
}

export function ResumeManager({
  userId,
  initialResume,
}: ResumeManagerProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [resume, setResume] = useState(initialResume);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isPending = isUploading || isDeleting || isExtracting;

  useEffect(() => {
    if (feedback?.type !== 'success') {
      return;
    }

    const timer = window.setTimeout(() => {
      setFeedback(null);
    }, 4_000);

    return () => window.clearTimeout(timer);
  }, [feedback]);

  function selectFile(file: File | undefined) {
    if (!file) {
      return;
    }

    const validationMessage = getFileValidationMessage(file);

    if (validationMessage) {
      setSelectedFile(null);
      setFeedback({
        type: 'error',
        message: validationMessage,
      });

      if (inputRef.current) {
        inputRef.current.value = '';
      }

      return;
    }

    setSelectedFile(file);
    setFeedback(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    selectFile(event.target.files?.[0]);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);

    if (!isPending) {
      selectFile(event.dataTransfer.files[0]);
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedFile || isPending) {
      return;
    }

    const extension = getResumeExtension(selectedFile.name);

    if (!extension) {
      setFeedback({
        type: 'error',
        message: 'Choose a PDF or DOCX file no larger than 5 MB.',
      });
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setFeedback(null);

    try {
      const isReplacement = resume !== null;
      const pathname = `${getResumeNamespace(userId)}${crypto.randomUUID()}.${extension}`;
      const blob = await upload(pathname, selectedFile, {
        access: 'private',
        handleUploadUrl: '/api/resume/upload',
        onUploadProgress: ({ percentage }) => {
          setUploadProgress(Math.round(percentage));
        },
      });
      const response = await fetch('/api/resume/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: blob.url,
          originalFilename: selectedFile.name,
        }),
      });
      const result = (await response.json()) as {
        message?: string;
        resume?: ResumeSummary;
      };

      if (!response.ok || !result.resume) {
        throw new Error(
          result.message || 'We could not save the uploaded resume.',
        );
      }

      setResume(result.resume);
      setSelectedFile(null);
      setFeedback({
        type: 'success',
        message: isReplacement
          ? 'Resume replaced successfully.'
          : 'Resume uploaded successfully.',
      });

      if (inputRef.current) {
        inputRef.current.value = '';
      }

      router.refresh();
    } catch (error) {
      console.error('Resume upload failed:', error);
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'We could not upload the resume. Please try again.',
      });
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  }

  function handleDeleteOpenChange(nextOpen: boolean) {
    if (isDeleting) {
      return;
    }

    setDeleteOpen(nextOpen);
  }

  async function handleDelete() {
    if (isPending) {
      return;
    }

    setIsDeleting(true);
    setFeedback(null);

    try {
      const result = await deleteResume();

      if (!result.ok) {
        setFeedback({
          type: 'error',
          message: result.message,
        });
        return;
      }

      setResume(null);
      setSelectedFile(null);
      setDeleteOpen(false);
      setFeedback({
        type: 'success',
        message: result.message,
      });

      if (inputRef.current) {
        inputRef.current.value = '';
      }

      router.refresh();
    } catch (error) {
      console.error('Resume deletion failed:', error);
      setFeedback({
        type: 'error',
        message:
          'We could not reach the server. Check your connection and try again.',
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <article className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b border-divider px-6 py-5 sm:px-8">
          <h3 className="row-start-1 font-semibold text-foreground">Resume file</h3>

          <p className="row-start-2 col-span-2 mt-1 text-sm leading-6 text-muted-foreground sm:col-span-1">
            Keep one current resume ready for secure job matching and future
            applications.
          </p>

          <span
            className={`col-start-2 row-start-1 justify-self-end rounded-full px-2.5 py-1 text-xs font-semibold ${
              resume
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-gold/15 text-mustard'
            }`}
          >
            {resume ? 'Uploaded' : 'Setup required'}
          </span>
        </header>

        {resume && (
          <section className="border-b border-divider px-6 py-6 sm:px-8">
            <div className="flex flex-col gap-5 rounded-xl border border-border/50 bg-muted/35 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-foreground ring-1 ring-border/50">
                  <FileText className="size-5" aria-hidden="true" />
                </span>

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {resume.originalFilename}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatFileSize(resume.size)} · Updated{' '}
                    {formatUploadDate(resume.updatedAt)}
                  </p>
                </div>
              </div>

              <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
                <a
                  href="/api/resume/download"
                  className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-border/50 bg-white px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-none"
                >
                  <Download className="size-4" aria-hidden="true" />
                  Download
                </a>

                <Button
                  type="button"
                  variant="destructive"
                  className="h-10 flex-1 px-3 sm:flex-none"
                  onClick={() => handleDeleteOpenChange(true)}
                  disabled={isPending}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </div>
          </section>
        )}

        <form onSubmit={handleUpload} aria-busy={isUploading}>
          <section className="px-6 py-6 sm:px-8">
            <div>
              <h4 className="text-sm font-semibold text-foreground">
                {resume ? 'Replace your resume' : 'Upload your resume'}
              </h4>

              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                PDF or DOCX only. Maximum file size: 5 MB.
              </p>
            </div>

            <label
              className={`mt-4 flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-8 text-center transition-colors ${
                isDragging
                  ? 'border-foreground/50 bg-muted/70'
                  : 'border-border/50 bg-muted/25 hover:bg-muted/50'
              } ${isPending ? 'pointer-events-none opacity-50' : ''}`}
              onDragEnter={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={handleFileChange}
                disabled={isPending}
              />

              <span className="flex size-11 items-center justify-center rounded-xl bg-white text-foreground ring-1 ring-border/50">
                <UploadCloud className="size-5" aria-hidden="true" />
              </span>

              <span className="mt-4 text-sm font-semibold text-foreground">
                Choose a file or drag it here
              </span>

              <span className="mt-1 text-xs text-muted-foreground">
                Your resume is stored privately and requires your account to
                download.
              </span>
            </label>

            {selectedFile && (
              <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-border/50 bg-white px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {selectedFile.name}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatFileSize(selectedFile.size)}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedFile(null);
                    if (inputRef.current) {
                      inputRef.current.value = '';
                    }
                  }}
                  disabled={isPending}
                >
                  Remove
                </Button>
              </div>
            )}

            {isUploading && (
              <div className="mt-4" aria-live="polite">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Uploading securely</span>
                  <span>{uploadProgress}%</span>
                </div>

                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-[#333] transition-[width]"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {feedback && (
              <p
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`mt-4 rounded-lg border px-3 py-2 text-sm ${
                  feedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-destructive'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {feedback.message}
              </p>
            )}
          </section>

          <footer className="flex flex-col gap-3 border-t border-divider bg-muted/50 px-6 py-5 sm:flex-row sm:items-center sm:justify-end sm:px-8">
            {resume && (
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={isPending}
                onClick={async () => {
                  setIsExtracting(true);
                  setFeedback(null);
                  try {
                    const result = await extractAndApplyResumePreferences();
                    setFeedback({
                      type: result.ok ? 'success' : 'error',
                      message: result.message,
                    });
                    if (result.ok) {
                      try {
                        window.sessionStorage.setItem(
                          'job-preferences-needs-refresh',
                          '1',
                        );
                      } catch {
                        // Ignore storage errors.
                      }
                      router.refresh();
                    }
                  } catch (error) {
                    console.error('Resume extraction failed:', error);
                    setFeedback({
                      type: 'error',
                      message:
                        'We could not extract preferences from your resume.',
                    });
                  } finally {
                    setIsExtracting(false);
                  }
                }}
              >
                {isExtracting ? (
                  <>
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    Extracting…
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" aria-hidden="true" />
                    Auto-fill job preferences
                  </>
                )}
              </Button>
            )}
            <Button
              type="submit"
              className="w-full sm:w-auto"
              disabled={!selectedFile || isPending}
            >
              {resume ? (
                <RefreshCw className="size-4" aria-hidden="true" />
              ) : (
                <UploadCloud className="size-4" aria-hidden="true" />
              )}
              {isUploading
                ? 'Uploading…'
                : resume
                  ? 'Replace resume'
                  : 'Upload resume'}
            </Button>
          </footer>
        </form>
      </article>

      <Dialog open={deleteOpen} onOpenChange={handleDeleteOpenChange}>
        <DialogContent showCloseButton={!isDeleting}>
          <DialogHeader>
            <DialogTitle>Delete resume?</DialogTitle>

            <DialogDescription>
              This permanently removes the current resume from your private
              storage. You can upload another file afterward.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="cancel"
              onClick={() => handleDeleteOpenChange(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>

            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting…' : 'Delete resume'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
