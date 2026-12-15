'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { DigestFrequency } from '@/app/generated/prisma/enums';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';
import {
  MAX_JOBS_PER_DIGEST_RANGE,
  MIN_MATCH_SCORE_RANGE,
  type MailingPreferencesInput,
} from '@/features/mailing-preferences/constants';

export type SaveMailingPreferencesResult =
  | {
      ok: true;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export async function saveMailingPreferences(
  input: MailingPreferencesInput,
): Promise<SaveMailingPreferencesResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to save mailing preferences.',
    };
  }

  if (typeof input.enabled !== 'boolean') {
    return {
      ok: false,
      message: 'Choose whether email digests are enabled or paused.',
    };
  }

  const frequency =
    input.frequency === DigestFrequency.WEEKLY
      ? DigestFrequency.WEEKLY
      : input.frequency === DigestFrequency.DAILY
        ? DigestFrequency.DAILY
        : null;

  if (!frequency) {
    return {
      ok: false,
      message: 'Select a valid digest frequency.',
    };
  }

  const minMatchScore = Number(input.minMatchScore);
  if (
    !Number.isInteger(minMatchScore) ||
    minMatchScore < MIN_MATCH_SCORE_RANGE.min ||
    minMatchScore > MIN_MATCH_SCORE_RANGE.max
  ) {
    return {
      ok: false,
      message: `Minimum match score must be between ${MIN_MATCH_SCORE_RANGE.min}% and ${MIN_MATCH_SCORE_RANGE.max}%.`,
    };
  }

  const maxJobsPerDigest = Number(input.maxJobsPerDigest);
  if (
    !Number.isInteger(maxJobsPerDigest) ||
    maxJobsPerDigest < MAX_JOBS_PER_DIGEST_RANGE.min ||
    maxJobsPerDigest > MAX_JOBS_PER_DIGEST_RANGE.max
  ) {
    return {
      ok: false,
      message: `Maximum jobs per email must be between ${MAX_JOBS_PER_DIGEST_RANGE.min} and ${MAX_JOBS_PER_DIGEST_RANGE.max}.`,
    };
  }

  try {
    await prisma.mailingPreference.upsert({
      where: {
        userId: session.user.id,
      },
      create: {
        userId: session.user.id,
        enabled: input.enabled,
        frequency,
        minMatchScore,
        maxJobsPerDigest,
      },
      update: {
        enabled: input.enabled,
        frequency,
        minMatchScore,
        maxJobsPerDigest,
      },
    });

    revalidatePath('/mailing-preferences');
    revalidatePath('/dashboard');

    return {
      ok: true,
      message: input.enabled
        ? 'Mailing preferences saved. Future job digests will follow these settings.'
        : 'Job digest emails paused. You can re-enable them anytime.',
    };
  } catch (error) {
    console.error('Failed to save mailing preferences:', error);

    return {
      ok: false,
      message: 'We could not save your mailing preferences. Please try again.',
    };
  }
}
