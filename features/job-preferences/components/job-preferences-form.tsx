'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  PreferenceOptionGroup,
  type PreferenceOption,
} from '@/features/job-preferences/components/preference-option-group';
import { LocationSelector } from '@/features/job-preferences/components/location-selector';
import { TagInput } from '@/features/job-preferences/components/tag-input';
import {
  saveJobPreferences,
  type JobPreferencesInput,
} from '@/features/job-preferences/server/actions';
import { hasSearchTextFilters } from '@/features/job-search/matching/has-configured-preferences';
import type { LocationOption } from '@/lib/locations/types';

type WorkModeValue = JobPreferencesInput['workModes'][number];
type EmploymentTypeValue = JobPreferencesInput['employmentTypes'][number];
type SeniorityLevelValue = JobPreferencesInput['seniorityLevels'][number];

type JobPreferencesFormProps = {
  initialValues: JobPreferencesInput;
  hasSavedPreferences: boolean;
  countryOptions: LocationOption[];
};

type Feedback = {
  type: 'success' | 'error';
  message: string;
} | null;

const MAX_EXPERIENCE_YEARS = 50;

const workModeOptions = [
  {
    value: WorkMode.REMOTE,
    label: 'Remote',
    description: 'Work primarily outside a company office.',
  },
  {
    value: WorkMode.HYBRID,
    label: 'Hybrid',
    description: 'Split time between remote and office work.',
  },
  {
    value: WorkMode.ONSITE,
    label: 'On-site',
    description: 'Work primarily from a company location.',
  },
] satisfies readonly PreferenceOption<WorkModeValue>[];

const employmentTypeOptions = [
  {
    value: EmploymentType.FULL_TIME,
    label: 'Full-time',
    description: 'Standard full-time employment.',
  },
  {
    value: EmploymentType.PART_TIME,
    label: 'Part-time',
    description: 'Reduced weekly working hours.',
  },
  {
    value: EmploymentType.CONTRACT,
    label: 'Contract',
    description: 'Fixed-term contractual work.',
  },
  {
    value: EmploymentType.TEMPORARY,
    label: 'Temporary',
    description: 'Short-term employment.',
  },
  {
    value: EmploymentType.INTERNSHIP,
    label: 'Internship',
    description: 'Structured early-career experience.',
  },
  {
    value: EmploymentType.FREELANCE,
    label: 'Freelance',
    description: 'Independent project-based work.',
  },
] satisfies readonly PreferenceOption<EmploymentTypeValue>[];

const seniorityLevelOptions = [
  {
    value: SeniorityLevel.ENTRY_LEVEL,
    label: 'Entry level',
    description: 'Starting a professional career.',
  },
  {
    value: SeniorityLevel.ASSOCIATE,
    label: 'Associate',
    description: 'Early-career professional roles.',
  },
  {
    value: SeniorityLevel.MID_LEVEL,
    label: 'Mid level',
    description: 'Independent contributor roles.',
  },
  {
    value: SeniorityLevel.SENIOR_LEVEL,
    label: 'Senior level',
    description: 'Experienced specialist roles.',
  },
  {
    value: SeniorityLevel.LEAD,
    label: 'Lead',
    description: 'Technical or functional leadership.',
  },
  {
    value: SeniorityLevel.MANAGER,
    label: 'Manager',
    description: 'People or delivery management.',
  },
  {
    value: SeniorityLevel.DIRECTOR,
    label: 'Director',
    description: 'Department-level leadership.',
  },
  {
    value: SeniorityLevel.EXECUTIVE,
    label: 'Executive',
    description: 'Senior organizational leadership.',
  },
] satisfies readonly PreferenceOption<SeniorityLevelValue>[];

function clonePreferences(values: JobPreferencesInput): JobPreferencesInput {
  return {
    ...values,
    jobTitles: [...values.jobTitles],
    keywords: [...values.keywords],
    skills: [...values.skills],
    cities: [...values.cities],
    workModes: [...values.workModes],
    employmentTypes: [...values.employmentTypes],
    seniorityLevels: [...values.seniorityLevels],
  };
}

function preferencesMatch(
  first: JobPreferencesInput,
  second: JobPreferencesInput,
) {
  return JSON.stringify(first) === JSON.stringify(second);
}

function getExperienceError(value: number | null, label: string) {
  if (value === null) {
    return '';
  }

  if (!Number.isInteger(value) || value < 0 || value > MAX_EXPERIENCE_YEARS) {
    return `${label} must be a whole number between 0 and ${MAX_EXPERIENCE_YEARS}.`;
  }

  return '';
}

export function JobPreferencesForm({
  initialValues,
  hasSavedPreferences,
  countryOptions,
}: JobPreferencesFormProps) {
  const router = useRouter();

  const [values, setValues] = useState<JobPreferencesInput>(() =>
    clonePreferences(initialValues),
  );

  const [savedValues, setSavedValues] = useState<JobPreferencesInput>(() =>
    clonePreferences(initialValues),
  );

  const [hasSaved, setHasSaved] = useState(hasSavedPreferences);

  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    try {
      if (
        window.sessionStorage.getItem('job-preferences-needs-refresh') === '1'
      ) {
        window.sessionStorage.removeItem('job-preferences-needs-refresh');
        router.refresh();
      }
    } catch {
      // Ignore storage errors.
    }
  }, [router]);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const isDirty = !preferencesMatch(values, savedValues);
  const minimumExperienceError = getExperienceError(
    values.minExperienceYears,
    'Minimum experience',
  );
  const maximumExperienceError = getExperienceError(
    values.maxExperienceYears,
    'Maximum experience',
  );
  const experienceRangeError =
    !minimumExperienceError &&
    !maximumExperienceError &&
    values.minExperienceYears !== null &&
    values.maxExperienceYears !== null &&
    values.minExperienceYears > values.maxExperienceYears
      ? 'Minimum experience cannot be greater than maximum experience.'
      : '';

  function updateField<K extends keyof JobPreferencesInput>(
    field: K,
    value: JobPreferencesInput[K],
  ) {
    setValues((currentValues) => ({
      ...currentValues,
      [field]: value,
    }));

    setFeedback(null);
  }

  function handleReset() {
    setValues(clonePreferences(savedValues));
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    if (!hasSearchTextFilters(values)) {
      setFeedback({
        type: 'error',
        message:
          'Add at least one job title, keyword, or skill before saving.',
      });
      return;
    }

    const experienceError =
      minimumExperienceError ||
      maximumExperienceError ||
      experienceRangeError;

    if (experienceError) {
      setFeedback({
        type: 'error',
        message: experienceError,
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const result = await saveJobPreferences(values);

      if (!result.ok) {
        setFeedback({
          type: 'error',
          message: result.message,
        });
        return;
      }

      setSavedValues(clonePreferences(values));
      setHasSaved(true);
      setFeedback({
        type: 'success',
        message: result.message,
      });

      router.refresh();
    } catch (error) {
      console.error('Job preference save failed:', error);

      setFeedback({
        type: 'error',
        message:
          'We could not reach the server. Check your connection and try again.',
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isSaving}
      className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b border-divider px-6 py-5 sm:px-8">
        <h3 className="row-start-1 font-semibold text-foreground">Search profile</h3>

        <p className="row-start-2 col-span-2 mt-1 text-sm leading-6 text-muted-foreground sm:col-span-1">
          These preferences will power job searches and future personalized
          matching.
        </p>

        <span
          className={`col-start-2 row-start-1 justify-self-end rounded-full px-2.5 py-1 text-xs font-semibold ${
            hasSaved
              ? 'bg-emerald-50 text-emerald-600'
              : 'bg-gold/15 text-mustard'
          }`}
        >
          {hasSaved ? 'Configured' : 'Setup required'}
        </span>
      </div>

      <FormSection
        title="Roles and matching terms"
        description="Describe the positions you want and the terms that should influence matching."
      >
        <TagInput
          label="Job titles"
          description="Add the role names you want to find."
          placeholder="Frontend Developer"
          values={values.jobTitles}
          onChange={(jobTitles) => updateField('jobTitles', jobTitles)}
          disabled={isSaving}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <TagInput
            label="Keywords"
            description="Add technologies, domains, or important search terms."
            placeholder="Next.js"
            values={values.keywords}
            onChange={(keywords) => updateField('keywords', keywords)}
            disabled={isSaving}
          />

          <TagInput
            label="Skills"
            description="Add skills that should appear in strong matches."
            placeholder="TypeScript"
            values={values.skills}
            onChange={(skills) => updateField('skills', skills)}
            disabled={isSaving}
          />
        </div>
      </FormSection>

      <FormSection
        title="Location and workplace"
        description="Choose where you want to work and how you prefer to work."
      >
        <LocationSelector
          countries={countryOptions}
          countryCode={values.countryCode}
          cities={values.cities}
          onCountryChange={(countryCode) =>
            updateField('countryCode', countryCode)
          }
          onCitiesChange={(cities) => updateField('cities', cities)}
          disabled={isSaving}
        />

        <PreferenceOptionGroup
          label="Work modes"
          description="Select every workplace arrangement you are willing to consider."
          options={workModeOptions}
          values={values.workModes}
          onChange={(workModes) => updateField('workModes', workModes)}
          disabled={isSaving}
        />
      </FormSection>

      <FormSection
        title="Experience and employment"
        description="Set the experience range and employment arrangements that fit your search."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="grid self-start gap-2">
            <Label htmlFor="minimum-experience">Minimum experience</Label>

            <Input
              id="minimum-experience"
              name="minimumExperience"
              type="number"
              min={0}
              max={50}
              step={1}
              inputMode="numeric"
              value={values.minExperienceYears ?? ''}
              onChange={(event) => {
                const experience = event.target.valueAsNumber;

                updateField(
                  'minExperienceYears',
                  Number.isNaN(experience) ? null : experience,
                );
              }}
              disabled={isSaving}
              aria-invalid={Boolean(
                minimumExperienceError || experienceRangeError,
              )}
              aria-describedby={`minimum-experience-hint${
                minimumExperienceError || experienceRangeError
                  ? ' minimum-experience-error'
                  : ''
              }`}
            />

            <p
              id="minimum-experience-hint"
              className="text-xs leading-5 text-muted-foreground"
            >
              Leave empty when there is no minimum.
            </p>

            {(minimumExperienceError || experienceRangeError) && (
              <p
                id="minimum-experience-error"
                role="alert"
                className="text-xs font-medium text-destructive"
              >
                {minimumExperienceError || experienceRangeError}
              </p>
            )}
          </div>

          <div className="grid self-start gap-2">
            <Label htmlFor="maximum-experience">Maximum experience</Label>

            <Input
              id="maximum-experience"
              name="maximumExperience"
              type="number"
              min={0}
              max={50}
              step={1}
              inputMode="numeric"
              value={values.maxExperienceYears ?? ''}
              onChange={(event) => {
                const experience = event.target.valueAsNumber;

                updateField(
                  'maxExperienceYears',
                  Number.isNaN(experience) ? null : experience,
                );
              }}
              disabled={isSaving}
              aria-invalid={Boolean(
                maximumExperienceError || experienceRangeError,
              )}
              aria-describedby={`maximum-experience-hint${
                maximumExperienceError || experienceRangeError
                  ? ' maximum-experience-error'
                  : ''
              }`}
            />

            <p
              id="maximum-experience-hint"
              className="text-xs leading-5 text-muted-foreground"
            >
              Leave empty when there is no maximum.
            </p>

            {(maximumExperienceError || experienceRangeError) && (
              <p
                id="maximum-experience-error"
                role="alert"
                className="text-xs font-medium text-destructive"
              >
                {maximumExperienceError || experienceRangeError}
              </p>
            )}
          </div>
        </div>

        <PreferenceOptionGroup
          label="Employment types"
          description="Select up to three employment arrangements you want to include."
          options={employmentTypeOptions}
          values={values.employmentTypes}
          onChange={(employmentTypes) =>
            updateField('employmentTypes', employmentTypes)
          }
          disabled={isSaving}
          maxSelections={3}
        />

        <PreferenceOptionGroup
          label="Seniority levels"
          description="Select up to three role levels that match your current search."
          options={seniorityLevelOptions}
          values={values.seniorityLevels}
          onChange={(seniorityLevels) =>
            updateField('seniorityLevels', seniorityLevels)
          }
          disabled={isSaving}
          maxSelections={3}
        />
      </FormSection>

      <div className="border-t border-divider bg-muted/50 px-6 py-5 sm:px-8">
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`mb-4 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
              feedback.type === 'error'
                ? 'border border-red-200 bg-red-50 text-destructive'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
            )}

            <span>{feedback.message}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {!hasSearchTextFilters(values)
              ? 'Add at least one job title, keyword, or skill above to save your job preferences.'
              : isDirty
                ? 'You have unsaved changes.'
                : 'Your current changes are saved.'}
          </p>

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={handleReset}
              disabled={isSaving || !isDirty}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset changes
            </Button>

            <Button
              type="submit"
              disabled={isSaving || !isDirty || !hasSearchTextFilters(values)}
            >
              {isSaving ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}

              {isSaving
                ? 'Saving…'
                : hasSaved
                  ? 'Update preferences'
                  : 'Save preferences'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-6 border-b border-divider px-6 py-6 last:border-b-0 sm:px-8">
      <div>
        <h4 className="font-semibold text-foreground">{title}</h4>

        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </div>

      {children}
    </section>
  );
}
