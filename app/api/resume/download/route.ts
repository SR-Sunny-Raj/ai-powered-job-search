import { get } from '@vercel/blob';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

function encodeContentDisposition(filename: string) {
  const fallbackFilename = filename
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  const encodedFilename = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${fallbackFilename}"; filename*=UTF-8''${encodedFilename}`;
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user.emailVerified) {
    return Response.json(
      { message: 'Log in with a verified account to download a resume.' },
      { status: 401 },
    );
  }

  const resume = await prisma.resume.findUnique({
    where: {
      userId: session.user.id,
    },
  });

  if (!resume) {
    return Response.json({ message: 'Resume not found.' }, { status: 404 });
  }

  try {
    const result = await get(resume.pathname, {
      access: 'private',
      useCache: false,
    });

    if (!result || result.statusCode !== 200) {
      return Response.json({ message: 'Resume not found.' }, { status: 404 });
    }

    return new Response(result.stream, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Disposition': encodeContentDisposition(
          resume.originalFilename,
        ),
        'Content-Length': String(result.blob.size),
        'Content-Type': result.blob.contentType,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Private resume download failed:', error);

    return Response.json(
      { message: 'We could not download the resume. Please try again.' },
      { status: 502 },
    );
  }
}
