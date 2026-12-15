'use server';

import { del } from '@vercel/blob';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

export type UpdateProfileResult =
  | {
      ok: true;
      name: string;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

export type AccountActionResult =
  | {
      ok: true;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

function revalidateAllWorkspacePaths() {
  revalidatePath('/dashboard');
  revalidatePath('/portals');
  revalidatePath('/job-preferences');
  revalidatePath('/resume');
  revalidatePath('/search-jobs');
  revalidatePath('/saved-jobs');
  revalidatePath('/mailing-preferences');
  revalidatePath('/settings');
  revalidatePath('/', 'layout');
}

async function deleteStoredResumeBlob(userId: string) {
  const resume = await prisma.resume.findUnique({
    where: { userId },
    select: { pathname: true },
  });

  if (!resume?.pathname) {
    return;
  }

  try {
    await del(resume.pathname);
  } catch (error) {
    console.error('Failed to delete resume blob during account action:', error);
  }
}

export async function updateProfileName(input: {
  name: string;
}): Promise<UpdateProfileResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to update your profile.',
    };
  }

  const trimmedName = input.name.trim();

  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return {
      ok: false,
      message: 'Display name must be between 2 and 80 characters.',
    };
  }

  try {
    await prisma.user.update({
      where: {
        id: session.user.id,
      },
      data: {
        name: trimmedName,
      },
    });

    revalidatePath('/settings');
    revalidatePath('/', 'layout');

    return {
      ok: true,
      name: trimmedName,
      message: 'Profile name updated.',
    };
  } catch (error) {
    console.error('Failed to update profile name:', error);

    return {
      ok: false,
      message: 'We could not update your profile. Please try again.',
    };
  }
}

export async function resetAccountData(): Promise<AccountActionResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to reset your workspace.',
    };
  }

  const userId = session.user.id;

  try {
    await deleteStoredResumeBlob(userId);

    await prisma.$transaction([
      prisma.portalFollow.deleteMany({ where: { userId } }),
      prisma.quickSearchPortal.deleteMany({ where: { userId } }),
      prisma.privatePortalEntry.deleteMany({ where: { userId } }),
      prisma.jobPreference.deleteMany({ where: { userId } }),
      prisma.resume.deleteMany({ where: { userId } }),
      prisma.jobSearchRun.deleteMany({ where: { userId } }),
      prisma.userJobMatch.deleteMany({ where: { userId } }),
      prisma.userSavedJob.deleteMany({ where: { userId } }),
      prisma.mailingPreference.deleteMany({ where: { userId } }),
    ]);

    revalidateAllWorkspacePaths();

    return {
      ok: true,
      message:
        'Your workspace data has been reset. Your login account remains active.',
    };
  } catch (error) {
    console.error('Failed to reset account data:', error);

    return {
      ok: false,
      message: 'We could not reset your account data. Please try again.',
    };
  }
}

export async function deleteAccount(): Promise<AccountActionResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to delete your account.',
    };
  }

  const userId = session.user.id;

  try {
    await deleteStoredResumeBlob(userId);

    await prisma.user.delete({
      where: {
        id: userId,
      },
    });

    revalidateAllWorkspacePaths();

    return {
      ok: true,
      message: 'Your account has been permanently deleted.',
    };
  } catch (error) {
    console.error('Failed to delete account:', error);

    return {
      ok: false,
      message: 'We could not delete your account. Please try again.',
    };
  }
}
