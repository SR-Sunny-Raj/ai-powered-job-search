import { headers } from 'next/headers';
import { auth } from '@/lib/auth/auth';
import {
  getCityOptions,
  hasTechHubCoverage,
  isValidCountryCode,
} from '@/lib/locations/server';

export async function GET(request: Request) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return Response.json(
      { message: 'Log in to load city options.' },
      { status: 401 },
    );
  }

  const countryCode = new URL(request.url).searchParams
    .get('country')
    ?.trim()
    .toUpperCase();

  if (
    !countryCode ||
    !isValidCountryCode(countryCode) ||
    !hasTechHubCoverage(countryCode)
  ) {
    return Response.json(
      { message: 'Select a supported country.' },
      { status: 400 },
    );
  }

  return Response.json({
    cities: getCityOptions(countryCode),
  });
}
