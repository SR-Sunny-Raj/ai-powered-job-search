import { timingSafeEqual } from 'node:crypto';
import { runBackgroundJobDiscovery } from '@/features/job-search/server/run-background-job-discovery';

export const maxDuration = 300;

function isAuthorized(request: Request, secret: string) {
  const authorization = request.headers.get('authorization') ?? '';
  const expectedAuthorization = `Bearer ${secret}`;
  const providedBuffer = Buffer.from(authorization);
  const expectedBuffer = Buffer.from(expectedAuthorization);

  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

function noStoreJson(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);

  headers.set('Cache-Control', 'private, no-store');

  return Response.json(body, {
    ...init,
    headers,
  });
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();

  if (!cronSecret) {
    console.error('Background job discovery is missing CRON_SECRET.');

    return noStoreJson(
      {
        message: 'Background job discovery is not configured.',
      },
      {
        status: 503,
      },
    );
  }

  if (!isAuthorized(request, cronSecret)) {
    return noStoreJson(
      {
        message: 'Unauthorized.',
      },
      {
        status: 401,
      },
    );
  }

  try {
    const result = await runBackgroundJobDiscovery();

    return noStoreJson({
      message: 'Background job discovery completed.',
      result,
    });
  } catch (error) {
    console.error('Background job discovery failed:', error);

    return noStoreJson(
      {
        message: 'Background job discovery could not be completed.',
      },
      {
        status: 500,
      },
    );
  }
}
