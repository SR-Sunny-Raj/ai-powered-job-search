import {
  EmploymentType,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { techHubNamesByCountry } from '@/lib/locations/tech-hubs';

const INDIA_CITIES = [
  ...(techHubNamesByCountry.get('IN')?.keys() ?? []),
  'Bangalore',
].map((city) => city.toLocaleLowerCase());

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function normalizeEmploymentType(value: string | null): EmploymentType | null {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (!normalized) return null;
  if (normalized.includes('part')) return EmploymentType.PART_TIME;
  if (normalized.includes('contract')) return EmploymentType.CONTRACT;
  if (normalized.includes('intern')) return EmploymentType.INTERNSHIP;
  if (normalized.includes('temp')) return EmploymentType.TEMPORARY;
  if (normalized.includes('freelance')) return EmploymentType.FREELANCE;
  if (normalized.includes('full')) return EmploymentType.FULL_TIME;
  return null;
}

export function normalizeWorkMode(value: string | null): WorkMode | null {
  const normalized = value?.toLocaleLowerCase() ?? '';

  if (!normalized) return null;
  if (normalized.includes('remote') || normalized.includes('telecommute')) {
    return WorkMode.REMOTE;
  }
  if (normalized.includes('hybrid')) return WorkMode.HYBRID;
  if (normalized.includes('site') || normalized.includes('office')) {
    return WorkMode.ONSITE;
  }
  return null;
}

export function parseOptionalDate(value: unknown): Date | null {
  const normalized = optionalString(value);

  if (!normalized) return null;

  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function inferCountryCode(
  countryValue: string | null,
  locationText: string | null,
): string | null {
  const country = countryValue?.trim() ?? '';

  if (/^[A-Z]{2}$/i.test(country)) {
    return country.toUpperCase();
  }

  if (country.toLocaleLowerCase() === 'india') {
    return 'IN';
  }

  const location = locationText?.toLocaleLowerCase() ?? '';

  if (
    location.includes('india') ||
    INDIA_CITIES.some((city) => location.includes(city))
  ) {
    return 'IN';
  }

  return null;
}

export function safeNormalizeList<T>(
  items: unknown[],
  normalizer: (item: unknown, index: number) => T | null,
): T[] {
  const results: T[] = [];

  for (let index = 0; index < items.length; index += 1) {
    try {
      const normalized = normalizer(items[index], index);

      if (normalized !== null) {
        results.push(normalized);
      }
    } catch {
      // Skip individual malformed job items rather than failing the entire portal.
    }
  }

  return results;
}
