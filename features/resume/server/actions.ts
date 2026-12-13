'use server';

import { del } from '@vercel/blob';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

export type ResumeActionResult =
  | {
      ok: true;
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

function refreshResumeViews() {
  revalidatePath('/dashboard');
  revalidatePath('/job-preferences');
  revalidatePath('/resume');
}

export async function deleteResume(): Promise<ResumeActionResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to delete a resume.',
    };
  }

  const resume = await prisma.resume.findUnique({
    where: {
      userId: session.user.id,
    },
  });

  if (!resume) {
    return {
      ok: false,
      message: 'This resume has already been removed.',
    };
  }

  try {
    await prisma.resume.delete({
      where: {
        userId: session.user.id,
      },
    });
  } catch (error) {
    console.error('Resume metadata deletion failed:', error);

    return {
      ok: false,
      message: 'We could not delete the resume. Please try again.',
    };
  }

  try {
    await del(resume.pathname, {
      ifMatch: resume.etag,
    });
  } catch (error) {
    console.error('Resume blob deletion failed:', error);

    try {
      await prisma.resume.create({
        data: {
          userId: resume.userId,
          pathname: resume.pathname,
          url: resume.url,
          originalFilename: resume.originalFilename,
          contentType: resume.contentType,
          size: resume.size,
          etag: resume.etag,
          createdAt: resume.createdAt,
          updatedAt: resume.updatedAt,
        },
      });
    } catch (rollbackError) {
      console.error('Resume deletion rollback failed:', rollbackError);
    }

    return {
      ok: false,
      message: 'We could not safely delete the resume. Please try again.',
    };
  }

  refreshResumeViews();

  return {
    ok: true,
    message: 'Resume deleted.',
  };
}
