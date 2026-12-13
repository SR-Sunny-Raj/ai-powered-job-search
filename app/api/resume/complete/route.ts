import { del, head } from '@vercel/blob';
import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';
import {
  getResumeNamespace,
  isAllowedResumeContentType,
  isValidResumeFile,
} from '@/features/resume/resume';

type CompleteResumeUploadBody = {
  url?: unknown;
  originalFilename?: unknown;
};

function normalizeOriginalFilename(value: unknown) {
  if (typeof value !== 'string') {
    return null;
  }

  const filename = value.split(/[\\/]/).pop()?.trim();

  return filename && filename.length <= 255 ? filename : null;
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user.emailVerified) {
    return Response.json(
      { message: 'Log in with a verified account to save a resume.' },
      { status: 401 },
    );
  }

  let body: CompleteResumeUploadBody;

  try {
    body = (await request.json()) as CompleteResumeUploadBody;
  } catch {
    return Response.json(
      { message: 'The uploaded resume details were not valid.' },
      { status: 400 },
    );
  }

  const originalFilename = normalizeOriginalFilename(body.originalFilename);

  if (typeof body.url !== 'string' || !originalFilename) {
    return Response.json(
      { message: 'The uploaded resume details were not valid.' },
      { status: 400 },
    );
  }

  let blob: Awaited<ReturnType<typeof head>>;

  try {
    blob = await head(body.url);
  } catch (error) {
    console.error('Uploaded resume verification failed:', error);

    return Response.json(
      { message: 'We could not verify the uploaded resume.' },
      { status: 400 },
    );
  }

  const namespace = getResumeNamespace(session.user.id);

  if (
    !blob.pathname.startsWith(namespace) ||
    !isAllowedResumeContentType(blob.contentType) ||
    !isValidResumeFile(originalFilename, blob.contentType, blob.size)
  ) {
    try {
      if (blob.pathname.startsWith(namespace)) {
        await del(blob.pathname, { ifMatch: blob.etag });
      }
    } catch (cleanupError) {
      console.error('Invalid resume cleanup failed:', cleanupError);
    }

    return Response.json(
      { message: 'Upload a PDF or DOCX resume no larger than 5 MB.' },
      { status: 400 },
    );
  }

  const previousResume = await prisma.resume.findUnique({
    where: {
      userId: session.user.id,
    },
  });

  try {
    await prisma.resume.upsert({
      where: {
        userId: session.user.id,
      },
      create: {
        userId: session.user.id,
        pathname: blob.pathname,
        url: blob.url,
        originalFilename,
        contentType: blob.contentType,
        size: blob.size,
        etag: blob.etag,
      },
      update: {
        pathname: blob.pathname,
        url: blob.url,
        originalFilename,
        contentType: blob.contentType,
        size: blob.size,
        etag: blob.etag,
      },
    });
  } catch (error) {
    console.error('Resume metadata save failed:', error);

    try {
      await del(blob.pathname, { ifMatch: blob.etag });
    } catch (cleanupError) {
      console.error('Unsaved resume blob cleanup failed:', cleanupError);
    }

    return Response.json(
      { message: 'We could not save the uploaded resume. Please try again.' },
      { status: 500 },
    );
  }

  if (previousResume && previousResume.pathname !== blob.pathname) {
    try {
      await del(previousResume.pathname, {
        ifMatch: previousResume.etag,
      });
    } catch (error) {
      console.error('Previous resume blob deletion failed:', error);

      try {
        await prisma.resume.update({
          where: {
            userId: session.user.id,
          },
          data: {
            pathname: previousResume.pathname,
            url: previousResume.url,
            originalFilename: previousResume.originalFilename,
            contentType: previousResume.contentType,
            size: previousResume.size,
            etag: previousResume.etag,
            createdAt: previousResume.createdAt,
            updatedAt: previousResume.updatedAt,
          },
        });
        await del(blob.pathname, { ifMatch: blob.etag });
      } catch (rollbackError) {
        console.error('Resume replacement rollback failed:', rollbackError);
      }

      return Response.json(
        {
          message:
            'We could not safely replace the previous resume. Please try again.',
        },
        { status: 500 },
      );
    }
  }

  revalidatePath('/dashboard');
  revalidatePath('/job-preferences');
  revalidatePath('/resume');

  return Response.json({
    resume: {
      originalFilename,
      contentType: blob.contentType,
      size: blob.size,
      updatedAt: blob.uploadedAt.toISOString(),
    },
  });
}
