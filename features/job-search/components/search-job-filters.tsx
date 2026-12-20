'use client';

import {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import type { Dispatch, SetStateAction } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LocationSelector } from '@/features/job-preferences/components/location-selector';
import type { PreferenceOption } from '@/features/job-preferences/components/preference-option-group';
import { MultiSelectFilter } from '@/features/job-search/components/multi-select-filter';
import { TagInput } from '@/features/job-preferences/components/tag-input';
import { hasSearchTextFilters } from '@/features/job-search/matching/has-configured-preferences';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';
import type { LocationOption } from '@/lib/locations/types';

type SearchJobFiltersProps = {
  values: JobPreferencesInput;
  onChange: Dispatch<SetStateAction<JobPreferencesInput>>;
  countryOptions: LocationOption[];
  disabled?: boolean;
  isSearching?: boolean;
  onSearch: () => void;
  onSearchUsingPreferences: () => void;
  canSearchUsingPreferences: boolean;
  showUsePreferences?: boolean;
  hasSelectedPortals: boolean;
};

const workModes = [
  { value: WorkMode.REMOTE, label: 'Remote' },
  { value: WorkMode.HYBRID, label: 'Hybrid' },
  { value: WorkMode.ONSITE, label: 'On-site' },
] satisfies readonly PreferenceOption<
  JobPreferencesInput['workModes'][number]
>[];

const employmentTypes = [
  { value: EmploymentType.FULL_TIME, label: 'Full-time' },
  { value: EmploymentType.PART_TIME, label: 'Part-time' },
  { value: EmploymentType.CONTRACT, label: 'Contract' },
  { value: EmploymentType.TEMPORARY, label: 'Temporary' },
  { value: EmploymentType.INTERNSHIP, label: 'Internship' },
  { value: EmploymentType.FREELANCE, label: 'Freelance' },
] satisfies readonly PreferenceOption<
  JobPreferencesInput['employmentTypes'][number]
>[];

const seniorityLevels = [
  { value: SeniorityLevel.ENTRY_LEVEL, label: 'Entry level' },
  { value: SeniorityLevel.ASSOCIATE, label: 'Associate' },
  { value: SeniorityLevel.MID_LEVEL, label: 'Mid level' },
  { value: SeniorityLevel.SENIOR_LEVEL, label: 'Senior level' },
  { value: SeniorityLevel.LEAD, label: 'Lead' },
  { value: SeniorityLevel.MANAGER, label: 'Manager' },
  { value: SeniorityLevel.DIRECTOR, label: 'Director' },
  { value: SeniorityLevel.EXECUTIVE, label: 'Executive' },
] satisfies readonly PreferenceOption<
  JobPreferencesInput['seniorityLevels'][number]
>[];

export function SearchJobFilters({
  values,
  onChange,
  countryOptions,
  disabled = false,
  isSearching = false,
  onSearch,
  onSearchUsingPreferences,
  canSearchUsingPreferences,
  showUsePreferences = true,
  hasSelectedPortals,
}: SearchJobFiltersProps) {
  function update<K extends keyof JobPreferencesInput>(
    field: K,
    value: JobPreferencesInput[K],
  ) {
    onChange((currentValues) => ({ ...currentValues, [field]: value }));
  }

  return (
    <section className="relative z-10 mb-6 rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <header className="border-b border-divider px-5 py-5 sm:px-6">
        <h3 className="font-semibold text-foreground">Job filters</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Add at least one job title, keyword, or skill to search. These filters
          apply to this search only; your saved preferences stay unchanged.
        </p>
      </header>
      <div className="grid gap-8 p-5 sm:p-6">
        <div className="grid gap-6">
          <TagInput
            label="Job titles"
            description="Role names to search for."
            placeholder="Frontend Developer"
            values={values.jobTitles}
            onChange={(v) => update('jobTitles', v)}
            disabled={disabled}
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <TagInput
              label="Keywords"
              description="Technologies, domains, or important search terms."
              placeholder="Next.js"
              values={values.keywords}
              onChange={(v) => update('keywords', v)}
              disabled={disabled}
            />
            <TagInput
              label="Skills"
              description="Skills that should influence matching."
              placeholder="TypeScript"
              values={values.skills}
              onChange={(v) => update('skills', v)}
              disabled={disabled}
            />
          </div>
        </div>
        <div className="grid gap-6">
          <LocationSelector
            countries={countryOptions}
            countryCode={values.countryCode}
            cities={values.cities}
            onCountryChange={(v) =>
              onChange((currentValues) => ({
                ...currentValues,
                countryCode: v?.trim() || null,
                cities: [],
              }))
            }
            onCitiesChange={(v) => update('cities', v)}
            disabled={disabled}
          />
          <MultiSelectFilter
            label="Work modes"
            description="Choose workplace arrangements to include."
            options={workModes}
            values={values.workModes}
            onChange={(v) => update('workModes', v)}
            disabled={disabled}
          />
        </div>
        <div className="grid gap-6">
          <div className="grid gap-6 sm:grid-cols-2">
            {(['minExperienceYears', 'maxExperienceYears'] as const).map(
              (field) => {
                const id =
                  field === 'minExperienceYears'
                    ? 'search-min-experience'
                    : 'search-max-experience';
                const label =
                  field === 'minExperienceYears'
                    ? 'Minimum experience (years)'
                    : 'Maximum experience (years)';
                return (
                  <div key={field} className="grid gap-2">
                    <Label htmlFor={id}>{label}</Label>
                    <Input
                      id={id}
                      type="number"
                      min={0}
                      max={50}
                      step={1}
                      inputMode="numeric"
                      value={values[field] ?? ''}
                      onChange={(event) =>
                        update(
                          field,
                          Number.isNaN(event.target.valueAsNumber)
                            ? null
                            : event.target.valueAsNumber,
                        )
                      }
                      disabled={disabled}
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave empty for no{' '}
                      {field === 'minExperienceYears' ? 'minimum' : 'maximum'}.
                    </p>
                  </div>
                );
              },
            )}
          </div>
          <MultiSelectFilter
            label="Employment types"
            description="Select employment arrangements to include."
            options={employmentTypes}
            values={values.employmentTypes}
            onChange={(v) => update('employmentTypes', v)}
            disabled={disabled}
            maxSelections={3}
          />
          <MultiSelectFilter
            label="Seniority levels"
            description="Select role levels to include."
            options={seniorityLevels}
            values={values.seniorityLevels}
            onChange={(v) => update('seniorityLevels', v)}
            disabled={disabled}
            maxSelections={3}
          />
        </div>
      </div>
      <footer className="flex flex-col gap-3 border-t border-divider bg-muted/50 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs text-muted-foreground">
          {!hasSearchTextFilters(values)
            ? 'Add at least one job title, keyword, or skill above to search.'
            : !hasSelectedPortals
              ? 'Select at least one portal to search.'
              : 'Ready to search.'}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          {showUsePreferences && (
            <span
              className={`inline-flex w-full sm:w-auto ${
                disabled || isSearching || !canSearchUsingPreferences
                  ? 'cursor-not-allowed'
                  : ''
              }`}
            >
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={disabled || isSearching || !canSearchUsingPreferences}
                onClick={onSearchUsingPreferences}
              >
                Use saved preferences
              </Button>
            </span>
          )}
          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={
              disabled ||
              isSearching ||
              !hasSelectedPortals ||
              !hasSearchTextFilters(values)
            }
            onClick={onSearch}
          >
            {isSearching ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Searching jobs
              </>
            ) : (
              'Search'
            )}
          </Button>
        </div>
      </footer>
    </section>
  );
}
