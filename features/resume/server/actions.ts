'use server';

import { del } from '@vercel/blob';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { extractResumeProfile } from '@/features/resume/server/extract-resume-profile';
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

function mergeUniqueValues(existing: string[], incoming: string[], maxItems: number) {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const item of [...existing, ...incoming]) {
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }

    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    merged.push(trimmed);

    if (merged.length >= maxItems) {
      break;
    }
  }

  return merged;
}

export async function extractAndApplyResumePreferences(): Promise<ResumeActionResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to parse your resume.',
    };
  }

  const userId = session.user.id;
  const resume = await prisma.resume.findUnique({
    where: { userId },
    select: {
      pathname: true,
      contentType: true,
    },
  });

  if (!resume) {
    return {
      ok: false,
      message: 'Upload a resume first before extracting preferences.',
    };
  }

  try {
    const [extracted, existingPreference] = await Promise.all([
      extractResumeProfile({
        pathname: resume.pathname,
        contentType: resume.contentType,
      }),
      prisma.jobPreference.findUnique({
        where: { userId },
        select: {
          jobTitles: true,
          keywords: true,
          skills: true,
          minExperienceYears: true,
        },
      }),
    ]);

    const jobTitles = mergeUniqueValues(
      existingPreference?.jobTitles ?? [],
      extracted.jobTitles,
      10,
    );
    const skills = mergeUniqueValues(
      existingPreference?.skills ?? [],
      extracted.skills,
      25,
    );
    const keywords = mergeUniqueValues(
      existingPreference?.keywords ?? [],
      extracted.keywords,
      20,
    );
    const minExperienceYears =
      existingPreference?.minExperienceYears ?? extracted.minExperienceYears;

    await prisma.jobPreference.upsert({
      where: { userId },
      create: {
        userId,
        jobTitles,
        skills,
        keywords,
        minExperienceYears,
      },
      update: {
        jobTitles,
        skills,
        keywords,
        ...(existingPreference?.minExperienceYears === null &&
        minExperienceYears !== null
          ? { minExperienceYears }
          : {}),
      },
    });

    refreshResumeViews();

    return {
      ok: true,
      message:
        extracted.source === 'ai'
          ? `Extracted ${extracted.jobTitles.length} target roles and ${extracted.skills.length} skills into Job Preferences.`
          : `Detected ${extracted.jobTitles.length} target roles and ${extracted.skills.length} skills into Job Preferences.${extracted.aiError ? ` (${extracted.aiError})` : ''}`,
    };
  } catch (error) {
    console.error('Resume preference extraction failed:', error);

    return {
      ok: false,
      message:
        'We could not extract preferences from your resume. Please try again.',
    };
  }
}
