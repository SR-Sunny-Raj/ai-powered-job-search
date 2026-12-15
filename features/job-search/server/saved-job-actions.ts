'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

export type SaveJobResult =
  | { ok: true; saved: boolean }
  | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function setJobSavedState(input: unknown): Promise<SaveJobResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to save jobs.',
    };
  }

  if (
    !isRecord(input) ||
    typeof input.jobId !== 'string' ||
    !input.jobId.trim() ||
    input.jobId.length > 128 ||
    typeof input.saved !== 'boolean'
  ) {
    return {
      ok: false,
      message: 'The selected job is invalid.',
    };
  }

  const jobId = input.jobId.trim();
  const userId = session.user.id;

  try {
    if (input.saved) {
      const visibleJob = await prisma.jobPosting.findFirst({
        where: {
          id: jobId,
          isActive: true,
          OR: [
            {
              searchResults: {
                some: {
                  searchRun: {
                    userId,
                  },
                },
              },
            },
            {
              userMatches: {
                some: {
                  userId,
                },
              },
            },
          ],
        },
        select: {
          id: true,
        },
      });

      if (!visibleJob) {
        return {
          ok: false,
          message: 'This job is no longer available to save.',
        };
      }

      await prisma.userSavedJob.upsert({
        where: {
          userId_jobId: {
            userId,
            jobId,
          },
        },
        create: {
          userId,
          jobId,
        },
        update: {},
      });
    } else {
      await prisma.userSavedJob.deleteMany({
        where: {
          userId,
          jobId,
        },
      });
    }

    revalidatePath('/saved-jobs');
    revalidatePath('/search-jobs');
    revalidatePath('/dashboard');

    return {
      ok: true,
      saved: input.saved,
    };
  } catch (error) {
    console.error('Failed to update saved job state:', error);

    return {
      ok: false,
      message: 'We could not update this saved job. Please try again.',
    };
  }
}
