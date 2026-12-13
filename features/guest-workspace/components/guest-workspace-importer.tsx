'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';
import { useGuestWorkspace } from '@/features/guest-workspace/components/guest-workspace-provider';
import { importGuestWorkspace } from '@/features/guest-workspace/server/import-guest-workspace';
import { useRouter } from 'next/navigation';

type ImportNotice = {
  tone: 'success' | 'error';
  message: string;
};

export function GuestWorkspaceImporter() {
  const router = useRouter();

  const { workspace, isReady, storageError, clearWorkspace } =
    useGuestWorkspace();

  const [notice, setNotice] = useState<ImportNotice | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const lastAttemptedSnapshot = useRef('');

  const workspaceSignature = useMemo(
    () => JSON.stringify(workspace),
    [workspace],
  );

  const hasGuestData =
    workspace.customPortals.length > 0 ||
    workspace.selectedCatalogPortalIds.length > 0 ||
    workspace.selectedCustomPortalIds.length > 0;

  useEffect(() => {
    if (
      !isReady ||
      storageError ||
      !hasGuestData ||
      lastAttemptedSnapshot.current === workspaceSignature
    ) {
      return;
    }

    lastAttemptedSnapshot.current = workspaceSignature;
    let cancelled = false;

    async function runImport() {
      try {
        const result = await importGuestWorkspace(workspace);

        if (cancelled) {
          return;
        }

        if (!result.ok) {
          setNotice({
            tone: 'error',
            message: result.message,
          });
          return;
        }

        const clearResult = clearWorkspace();

        if (!clearResult.ok) {
          setNotice({
            tone: 'error',
            message: `${result.message} However, the temporary browser data could not be cleared. It is safe to retry because the import is duplicate-safe.`,
          });
          return;
        }

        setNotice({
          tone: 'success',
          message: result.message,
        });

        router.refresh();
      } catch (error) {
        console.error('Guest workspace import failed:', error);

        if (!cancelled) {
          setNotice({
            tone: 'error',
            message:
              'The guest workspace could not be imported. Your temporary browser data has not been removed.',
          });
        }
      }
    }

    void runImport();

    return () => {
      cancelled = true;
    };
  }, [
    clearWorkspace,
    hasGuestData,
    isReady,
    retryVersion,
    router,
    storageError,
    workspace,
    workspaceSignature,
  ]);

  if (!notice) {
    return null;
  }

  const isSuccess = notice.tone === 'success';
  const Icon = isSuccess ? CheckCircle2 : CircleAlert;

  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={`fixed bottom-4 right-4 z-50 w-[calc(100%-2rem)] max-w-sm rounded-2xl border p-4 shadow-xl ${
        isSuccess
          ? 'border-green-200 bg-green-50 text-green-900'
          : 'border-red-200 bg-red-50 text-red-900'
      }`}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={`mt-0.5 size-5 shrink-0 ${
            isSuccess ? 'text-green-600' : 'text-destructive'
          }`}
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {isSuccess
              ? 'Guest workspace imported'
              : 'Guest import needs attention'}
          </p>

          <p className="mt-1 text-xs leading-5">{notice.message}</p>

          {!isSuccess && (
            <button
              type="button"
              onClick={() => {
                lastAttemptedSnapshot.current = '';
                setNotice(null);
                setRetryVersion((version) => version + 1);
              }}
              className="mt-3 text-xs font-semibold underline underline-offset-2"
            >
              Retry import
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setNotice(null)}
          aria-label="Dismiss import notification"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
