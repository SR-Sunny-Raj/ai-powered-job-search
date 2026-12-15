import Link from 'next/link';
import { ArrowRight, FileText, LockKeyhole, SlidersHorizontal } from 'lucide-react';
import { JobPreferencesForm } from '@/features/job-preferences/components/job-preferences-form';
import type { JobPreferencesInput } from '@/features/job-preferences/server/actions';
import { getWorkspaceViewer } from '@/lib/auth/get-workspace-viewer';
import { prisma } from '@/lib/db/prisma';
import {
  getCountryOptions,
  hasTechHubCoverage,
  normalizeStoredCityValues,
} from '@/lib/locations/server';

export default async function JobPreferencesPage() {
  const viewer = await getWorkspaceViewer();

  if (viewer.kind === 'guest') {
    return (
      <JobPreferencesLayout>
        <GuestPreferenceGate />
      </JobPreferencesLayout>
    );
  }

  const countryOptions = getCountryOptions();
  const [preferences, resume] = await Promise.all([
    prisma.jobPreference.findUnique({
      where: {
        userId: viewer.user.id,
      },
      select: {
        jobTitles: true,
        keywords: true,
        skills: true,
        countryCode: true,
        cities: true,
        workModes: true,
        minExperienceYears: true,
        maxExperienceYears: true,
        employmentTypes: true,
        seniorityLevels: true,
      },
    }),
    prisma.resume.findUnique({
      where: {
        userId: viewer.user.id,
      },
      select: {
        originalFilename: true,
      },
    }),
  ]);

  const savedCountryCode =
    preferences?.countryCode && hasTechHubCoverage(preferences.countryCode)
      ? preferences.countryCode
      : null;

  const initialValues: JobPreferencesInput = preferences
    ? {
        jobTitles: preferences.jobTitles,
        keywords: preferences.keywords,
        skills: preferences.skills,
        countryCode: savedCountryCode,
        cities: normalizeStoredCityValues(savedCountryCode, preferences.cities),
        workModes: preferences.workModes,
        minExperienceYears: preferences.minExperienceYears,
        maxExperienceYears: preferences.maxExperienceYears,
        employmentTypes: preferences.employmentTypes,
        seniorityLevels: preferences.seniorityLevels,
      }
    : {
        jobTitles: [],
        keywords: [],
        skills: [],
        countryCode: null,
        cities: [],
        workModes: [],
        minExperienceYears: null,
        maxExperienceYears: null,
        employmentTypes: [],
        seniorityLevels: [],
      };

  return (
    <JobPreferencesLayout>
      <div className="space-y-6">
        <JobPreferencesForm
          key={JSON.stringify(initialValues)}
          initialValues={initialValues}
          hasSavedPreferences={preferences !== null}
          countryOptions={countryOptions}
        />

        <ResumePreferenceLink filename={resume?.originalFilename ?? null} />
      </div>
    </JobPreferencesLayout>
  );
}

function ResumePreferenceLink({ filename }: { filename: string | null }) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-card-border/80 bg-card p-6 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
          <FileText className="size-5" aria-hidden="true" />
        </span>

        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            Resume for matching
          </h3>

          <p className="mt-1 truncate text-sm leading-6 text-muted-foreground">
            {filename
              ? `${filename} is ready for future AI-assisted matching.`
              : 'Upload a private resume to prepare for future AI-assisted matching.'}
          </p>
        </div>
      </div>

      <Link
        href="/resume"
        className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {filename ? 'Manage resume' : 'Upload resume'}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

function JobPreferencesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="mb-8">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-mustard">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Job Preferences
        </p>

        <h2 className="mt-1 text-xl font-semibold tracking-tight">
          Define your ideal job search
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Configure the roles, skills, locations, experience, and employment
          options that will guide your job searches and personalized matches.
        </p>
      </header>

      {children}
    </div>
  );
}

function GuestPreferenceGate() {
  return (
    <section className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <div className="p-6 sm:p-8">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-gold/15 text-mustard sm:mx-0">
          <LockKeyhole className="size-5" aria-hidden="true" />
        </div>

        <h3 className="mt-5 text-center text-lg font-semibold text-foreground sm:text-left">
          Log in to save job preferences
        </h3>

        <p className="mt-2 max-w-xl text-center text-sm leading-6 text-muted-foreground sm:text-left">
          Job preferences are connected to your account so they can be reused
          for job searches, AI-assisted matching, and personalized email
          digests.
        </p>

        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <Link
            href="/sign-in"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#333] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#242424] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            Log in
          </Link>

          <Link
            href="/sign-up"
            className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-border/50 bg-white px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
          >
            Create account
          </Link>
        </div>
      </div>
    </section>
  );
}
