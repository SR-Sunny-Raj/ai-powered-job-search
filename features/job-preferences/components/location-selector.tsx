'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, LoaderCircle, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { LocationOption } from '@/lib/locations/types';

type LocationSelectorProps = {
  countries: LocationOption[];
  countryCode: string | null;
  cities: string[];
  onCountryChange: (countryCode: string | null) => void;
  onCitiesChange: (cities: string[]) => void;
  disabled?: boolean;
  maxCities?: number;
};

type CitiesResponse = {
  cities?: LocationOption[];
  message?: string;
};

export function LocationSelector({
  countries,
  countryCode,
  cities,
  onCountryChange,
  onCitiesChange,
  disabled = false,
  maxCities = 10,
}: LocationSelectorProps) {
  const fieldId = useId();
  const countryInputRef = useRef<HTMLInputElement>(null);
  const [countrySearch, setCountrySearch] = useState('');
  const [isCountryListOpen, setIsCountryListOpen] = useState(false);
  const [cityOptions, setCityOptions] = useState<LocationOption[]>([]);
  const [citySearch, setCitySearch] = useState('');
  const [isCityListOpen, setIsCityListOpen] = useState(false);
  const [isLoadingCities, setIsLoadingCities] = useState(false);
  const [cityError, setCityError] = useState('');
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    if (!countryCode) {
      return;
    }

    const controller = new AbortController();
    const selectedCountryCode = countryCode;

    async function loadCities() {
      setIsLoadingCities(true);
      setCityError('');
      setCityOptions([]);

      try {
        const response = await fetch(
          `/api/locations/cities?country=${encodeURIComponent(selectedCountryCode)}`,
          {
            signal: controller.signal,
          },
        );
        const result = (await response.json()) as CitiesResponse;

        if (!response.ok || !Array.isArray(result.cities)) {
          setCityError(result.message || 'We could not load city options.');
          return;
        }

        setCityOptions(result.cities);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        console.error('Failed to load city options:', error);
        setCityError(
          'We could not load city options. Check your connection and try again.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingCities(false);
        }
      }
    }

    void loadCities();

    return () => controller.abort();
  }, [countryCode, retryVersion]);

  const selectedCitySet = useMemo(
    () => new Set(cities.map((city) => city.toLocaleLowerCase())),
    [cities],
  );

  const filteredCountries = useMemo(() => {
    const query = countrySearch.trim().toLocaleLowerCase();

    return countries
      .filter(
        (country) =>
          !query || country.label.toLocaleLowerCase().includes(query),
      )
      .slice(0, 100);
  }, [countries, countrySearch]);

  const filteredCities = useMemo(() => {
    const query = citySearch.trim().toLocaleLowerCase();

    return cityOptions
      .filter(
        (city) =>
          (!query || city.label.toLocaleLowerCase().includes(query)),
      )
      .slice(0, 100);
  }, [cityOptions, citySearch]);

  const selectedCountry = countries.find(
    (country) => country.value === countryCode,
  );
  const cityInputDisabled = disabled || !countryCode || isLoadingCities;

  function handleCountryChange(nextCountryCode: string) {
    onCountryChange(nextCountryCode || null);
    onCitiesChange([]);
    setCitySearch('');
    setCityOptions([]);
    setCityError('');
    setRetryVersion(0);
    setCountrySearch('');
    setIsCountryListOpen(false);
    setIsCityListOpen(false);
    countryInputRef.current?.blur();
  }

  function toggleCity(city: string) {
    if (selectedCitySet.has(city.toLocaleLowerCase())) {
      removeCity(city);
      return;
    }

    if (cities.length >= maxCities) {
      return;
    }

    onCitiesChange([...cities, city]);
  }

  function removeCity(cityToRemove: string) {
    onCitiesChange(cities.filter((city) => city !== cityToRemove));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-2">
        <Label htmlFor={`${fieldId}-country-search`}>Country</Label>

        <div className="relative">
          <Input
            ref={countryInputRef}
            className="text-sm!"
            id={`${fieldId}-country-search`}
            value={
              isCountryListOpen
                ? countrySearch
                : (selectedCountry?.label ?? '')
            }
            onChange={(event) => {
              setCountrySearch(event.target.value);
              setIsCountryListOpen(true);
            }}
            onFocus={() => {
              setCountrySearch('');
              setIsCountryListOpen(true);
            }}
            onBlur={() => setIsCountryListOpen(false)}
            placeholder="Search countries"
            disabled={disabled}
            autoComplete="off"
            role="combobox"
            aria-expanded={isCountryListOpen && !disabled}
            aria-controls={`${fieldId}-country-options`}
          />

          {isCountryListOpen && !disabled && (
            <div
              id={`${fieldId}-country-options`}
              role="listbox"
              className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border/50 bg-white p-1 shadow-lg"
            >
              <button
                type="button"
                role="option"
                aria-selected={!countryCode}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => handleCountryChange('')}
                className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span>No country preference</span>
                {!countryCode && (
                  <Check className="size-4 shrink-0" aria-hidden="true" />
                )}
              </button>

              {filteredCountries.map((country) => {
                const selected = country.value === countryCode;

                return (
                  <button
                    key={country.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => handleCountryChange(country.value)}
                    className={`flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring ${
                      selected ? 'bg-muted' : ''
                    }`}
                  >
                    <span>{country.label}</span>
                    {selected && (
                      <Check className="size-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })}

              {filteredCountries.length === 0 && (
                <p className="px-2.5 py-3 text-sm text-muted-foreground">
                  No matching countries found.
                </p>
              )}
            </div>
          )}
        </div>

        <p className="text-xs leading-5 text-muted-foreground">
          Select one country to unlock its city options.
        </p>
      </div>

      <div className="grid content-start gap-2">
        <Label htmlFor={`${fieldId}-city-search`}>Cities</Label>

        <div className="relative">
          <Input
            id={`${fieldId}-city-search`}
            className="placeholder:text-sm!"
            value={citySearch}
            onChange={(event) => {
              setCitySearch(event.target.value);
              setIsCityListOpen(true);
            }}
            onFocus={() => setIsCityListOpen(true)}
            onBlur={() => setIsCityListOpen(false)}
            placeholder={
              countryCode
                ? `Search cities in ${selectedCountry?.label ?? 'country'}`
                : 'Select a country first'
            }
            disabled={cityInputDisabled}
            autoComplete="off"
            role="combobox"
            aria-expanded={isCityListOpen && !cityInputDisabled}
            aria-controls={`${fieldId}-city-options`}
            aria-describedby={`${fieldId}-city-hint`}
          />

          {isLoadingCities && (
            <LoaderCircle
              className="absolute right-2.5 top-2 size-4 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          )}

          {isCityListOpen && !cityInputDisabled && (
            <div
              id={`${fieldId}-city-options`}
              role="listbox"
              className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border/50 bg-white p-1 shadow-lg"
            >
              {filteredCities.length > 0 ? (
                filteredCities.map((city) => {
                  const selected = selectedCitySet.has(
                    city.value.toLocaleLowerCase(),
                  );
                  const optionDisabled = !selected && cities.length >= maxCities;

                  return (
                    <button
                      key={city.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={() => toggleCity(city.value)}
                      disabled={optionDisabled}
                      className={`flex min-h-9 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected ? 'bg-muted' : ''
                      }`}
                    >
                      <span>{city.label}</span>
                      {selected && (
                        <Check className="size-4 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })
              ) : (
                <p className="px-2.5 py-3 text-sm text-muted-foreground">
                  No matching cities found.
                </p>
              )}
            </div>
          )}
        </div>

        <div
          id={`${fieldId}-city-hint`}
          className="flex items-center justify-between gap-3 text-xs leading-5 text-muted-foreground"
        >
          <span>
            {cityError ||
              `Choose up to ${maxCities} major IT hubs from the selected country.`}
          </span>

          {cityError && countryCode && (
            <button
              type="button"
              onClick={() => setRetryVersion((version) => version + 1)}
              disabled={disabled || isLoadingCities}
              className="shrink-0 cursor-pointer font-semibold text-foreground underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Retry
            </button>
          )}
        </div>

        {cities.length > 0 && (
          <ul
            aria-label="Selected cities"
            className="flex flex-wrap gap-2 pt-1"
          >
            {cities.map((city) => (
              <li
                key={city.toLocaleLowerCase()}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-foreground"
              >
                <span className="max-w-56 truncate">{city}</span>
                <button
                  type="button"
                  onClick={() => removeCity(city)}
                  disabled={disabled}
                  aria-label={`Remove ${city}`}
                  className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-border/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </li>
            ))}

            <li>
              <button
                type="button"
                onClick={() => onCitiesChange([])}
                disabled={disabled}
                className="inline-flex cursor-pointer items-center rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
              >
                Clear filters
              </button>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
