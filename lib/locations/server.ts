import 'server-only';

import { Country } from 'country-state-city';
import { techHubNamesByCountry } from '@/lib/locations/tech-hubs';
import type { LocationOption } from '@/lib/locations/types';

export function getCountryOptions(): LocationOption[] {
  return Country.getAllCountries()
    .filter((country) => techHubNamesByCountry.has(country.isoCode))
    .map((country) => ({
      value: country.isoCode,
      label: country.name,
    }))
    .sort((first, second) => first.label.localeCompare(second.label));
}

export function isValidCountryCode(countryCode: string) {
  return Boolean(Country.getCountryByCode(countryCode));
}

export function hasTechHubCoverage(countryCode: string) {
  return techHubNamesByCountry.has(countryCode);
}

export function getCityOptions(countryCode: string): LocationOption[] {
  const techHubNames = techHubNamesByCountry.get(countryCode);
  if (!techHubNames) {
    return [];
  }

  const options = new Map<string, LocationOption>();

  for (const label of techHubNames.values()) {
    options.set(label.toLocaleLowerCase(), {
      value: label,
      label,
    });
  }

  return Array.from(options.values()).sort((first, second) =>
    first.label.localeCompare(second.label),
  );
}

export function getValidCityValues(countryCode: string) {
  return new Set(getCityOptions(countryCode).map((city) => city.value));
}

export function normalizeStoredCityValues(
  countryCode: string | null,
  cities: string[],
) {
  if (!countryCode) {
    return [];
  }

  const techHubNames = techHubNamesByCountry.get(countryCode);
  const validCities = getValidCityValues(countryCode);
  const normalizedCities = cities
    .map((city) => {
      const cityName = city.split(',')[0]?.trim();
      return cityName ? (techHubNames?.get(cityName) ?? cityName) : '';
    })
    .filter((city): city is string => Boolean(city) && validCities.has(city));

  return Array.from(new Set(normalizedCities));
}
