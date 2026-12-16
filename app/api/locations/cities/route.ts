import {
  getCityOptions,
  hasTechHubCoverage,
  isValidCountryCode,
} from '@/lib/locations/server';

export async function GET(request: Request) {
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
