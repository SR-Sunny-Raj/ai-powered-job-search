'use server';

import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

const MAX_SEEN_MATCHES = 100;

export async function markJobMatchesSeen(jobIdsInput: unknown) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false as const,
      message: 'Log in with a verified account to update job matches.',
    };
  }

  if (
    !Array.isArray(jobIdsInput) ||
    jobIdsInput.length === 0 ||
    jobIdsInput.length > MAX_SEEN_MATCHES ||
    jobIdsInput.some(
      (jobId) => typeof jobId !== 'string' || !jobId.trim(),
    )
  ) {
    return {
      ok: false as const,
      message: 'The selected job matches are invalid.',
    };
  }

  const jobIds = [...new Set(jobIdsInput.map((jobId) => jobId.trim()))];

  try {
    await prisma.userJobMatch.updateMany({
      where: {
        userId: session.user.id,
        jobId: {
          in: jobIds,
        },
        seenAt: null,
      },
      data: {
        seenAt: new Date(),
      },
    });

    return {
      ok: true as const,
    };
  } catch (error) {
    console.error('Failed to mark job matches as seen:', error);

    return {
      ok: false as const,
      message: 'We could not update the displayed job matches.',
    };
  }
}
