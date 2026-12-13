import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { auth } from '@/lib/auth/auth';
import {
  getResumeExtension,
  getResumeNamespace,
  MAX_RESUME_SIZE_BYTES,
  RESUME_CONTENT_TYPES,
} from '@/features/resume/resume';

export async function POST(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user.emailVerified) {
    return Response.json(
      { error: 'Log in with a verified account to upload a resume.' },
      { status: 401 },
    );
  }

  let body: HandleUploadBody;

  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return Response.json(
      { error: 'The upload request was not valid.' },
      { status: 400 },
    );
  }

  try {
    const response = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const namespace = getResumeNamespace(session.user.id);
        const filename = pathname.slice(namespace.length);
        const extension = getResumeExtension(filename);

        if (
          !pathname.startsWith(namespace) ||
          !extension ||
          !/^[0-9a-f-]{36}\.(pdf|docx)$/.test(filename)
        ) {
          throw new Error('The resume upload path was not valid.');
        }

        return {
          allowedContentTypes: [...RESUME_CONTENT_TYPES],
          maximumSizeInBytes: MAX_RESUME_SIZE_BYTES,
          addRandomSuffix: false,
          tokenPayload: JSON.stringify({
            userId: session.user.id,
          }),
        };
      },
    });

    return Response.json(response);
  } catch (error) {
    console.error('Resume upload token generation failed:', error);

    return Response.json(
      { error: 'We could not authorize this resume upload. Please try again.' },
      { status: 400 },
    );
  }
}
