import {
  executeJobSearchRun,
  JobSearchExecutionError,
} from '@/features/job-search/server/execute-job-search-run';
import { getJobSearchProgress } from '@/features/job-search/server/get-job-search-progress';
import { auth } from '@/lib/auth/auth';

export const maxDuration = 300;

type JobSearchRouteContext = {
  params: Promise<{
    searchRunId: string;
  }>;
};

function noStoreJson(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);

  headers.set('Cache-Control', 'private, no-store');

  return Response.json(body, {
    ...init,
    headers,
  });
}

export async function GET(
  request: Request,
  { params }: JobSearchRouteContext,
) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user.emailVerified) {
    return noStoreJson(
      {
        message: 'Log in with a verified account to view this job search.',
      },
      {
        status: 401,
      },
    );
  }

  const { searchRunId: searchRunIdInput } = await params;
  const searchRunId = searchRunIdInput.trim();

  if (!searchRunId) {
    return noStoreJson(
      {
        message: 'A job search ID is required.',
      },
      {
        status: 400,
      },
    );
  }

  try {
    const progress = await getJobSearchProgress({
      searchRunId,
      userId: session.user.id,
    });

    if (!progress) {
      return noStoreJson(
        {
          message: 'Job search not found.',
        },
        {
          status: 404,
        },
      );
    }

    return noStoreJson(progress);
  } catch (error) {
    console.error(`Failed to load job search ${searchRunId}:`, error);

    return noStoreJson(
      {
        message: 'We could not load this job search. Please try again.',
      },
      {
        status: 500,
      },
    );
  }
}

export async function POST(
  request: Request,
  { params }: JobSearchRouteContext,
) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user.emailVerified) {
    return noStoreJson(
      {
        message: 'Log in with a verified account to start this job search.',
      },
      {
        status: 401,
      },
    );
  }

  const { searchRunId: searchRunIdInput } = await params;
  const searchRunId = searchRunIdInput.trim();

  if (!searchRunId) {
    return noStoreJson(
      {
        message: 'A job search ID is required.',
      },
      {
        status: 400,
      },
    );
  }

  try {
    const result = await executeJobSearchRun({
      searchRunId,
      userId: session.user.id,
    });

    return noStoreJson({
      message: 'Job search completed.',
      result,
    });
  } catch (error) {
    if (error instanceof JobSearchExecutionError) {
      return noStoreJson(
        {
          message: error.message,
        },
        {
          status: error.httpStatus,
        },
      );
    }

    console.error(`Failed to execute job search ${searchRunId}:`, error);

    return noStoreJson(
      {
        message: 'We could not execute this job search. Please try again.',
      },
      {
        status: 500,
      },
    );
  }
}
