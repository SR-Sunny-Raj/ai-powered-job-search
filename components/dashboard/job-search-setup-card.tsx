import {
  ArrowRight,
  FileText,
  Mail,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { DEFAULT_MAILING_PREFERENCES } from '@/features/mailing-preferences/constants';

export type JobPreferenceSetupSummary = {
  jobTitleCount: number;
  skillCount: number;
  locationCount: number;
  additionalFilterCount: number;
};

export type MailingPreferenceSetupSummary = {
  enabled: boolean;
  frequency: 'DAILY' | 'WEEKLY';
  minMatchScore: number;
  maxJobsPerDigest: number;
};

type JobSearchSetupCardProps = {
  jobPreferenceSummary: JobPreferenceSetupSummary | null;
  mailingPreferenceSummary: MailingPreferenceSetupSummary | null;
  resumeSummary: {
    originalFilename: string;
  } | null;
};

type SetupItem = {
  title: string;
  status: string;
  description: string;
  icon: LucideIcon;
  iconContainer: string;
  iconColor: string;
  href?: string;
  actionLabel?: string;
};

function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function JobSearchSetupCard({
  jobPreferenceSummary,
  mailingPreferenceSummary,
  resumeSummary,
}: JobSearchSetupCardProps) {
  const effectiveMailingPreference =
    mailingPreferenceSummary ?? DEFAULT_MAILING_PREFERENCES;
  const mailingStatus = !effectiveMailingPreference.enabled
    ? 'Paused'
    : effectiveMailingPreference.frequency === 'WEEKLY'
      ? 'Weekly'
      : 'Daily';
  const mailingDescription = !effectiveMailingPreference.enabled
    ? 'Job match digest emails are currently paused.'
    : `New matches scoring ${effectiveMailingPreference.minMatchScore}%+ from followed portals are emailed ${
        effectiveMailingPreference.frequency === 'WEEKLY'
          ? 'once per week'
          : 'once per day'
      } (up to ${effectiveMailingPreference.maxJobsPerDigest}).`;
  const preferenceStatus = jobPreferenceSummary
    ? formatCount(jobPreferenceSummary.jobTitleCount, 'target role')
    : 'Not configured';

  const preferenceDescription = jobPreferenceSummary
    ? `${formatCount(jobPreferenceSummary.skillCount, 'skill')}, ${formatCount(
        jobPreferenceSummary.locationCount,
        'location',
      )}, and ${formatCount(
        jobPreferenceSummary.additionalFilterCount,
        'additional filter',
      )} saved.`
    : 'Add roles, skills, locations, experience, and employment preferences.';
  const setupItems: SetupItem[] = [
    {
      title: 'Job preferences',
      status: preferenceStatus,
      description: preferenceDescription,
      icon: SlidersHorizontal,
      iconContainer: 'bg-violet-50',
      iconColor: 'text-violet-600',
      href: '/job-preferences',
      actionLabel: jobPreferenceSummary
        ? 'Edit preferences'
        : 'Set up preferences',
    },
    {
      title: 'Mailing preference',
      status: mailingStatus,
      description: mailingDescription,
      icon: Mail,
      iconContainer: 'bg-sky-50',
      iconColor: 'text-sky-600',
      href: '/mailing-preferences',
      actionLabel: 'Edit preferences',
    },
    {
      title: 'Resume',
      status: resumeSummary ? 'Uploaded' : 'Not uploaded',
      description: resumeSummary
        ? `${resumeSummary.originalFilename} is stored privately and ready for future matching.`
        : 'Upload a private PDF or DOCX resume for future AI-assisted job matching.',
      icon: FileText,
      iconContainer: 'bg-muted',
      iconColor: 'text-foreground',
      href: '/resume',
      actionLabel: resumeSummary ? 'Manage resume' : 'Upload resume',
    },
  ];

  return (
    <article className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b border-divider px-5 py-5 sm:px-6">
        <h2 className="row-start-1 font-semibold text-foreground">
          Job search setup
        </h2>

        <p className="row-start-2 col-span-2 mt-1 max-w-71 text-sm text-muted-foreground sm:max-w-none">
          Configuration that will power matching and personalized digests
        </p>

        <span className="col-start-2 row-start-1 shrink-0 justify-self-end rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
          Workspace setup
        </span>
      </header>

      <div className="grid divide-y divide-divider md:grid-cols-3 md:divide-x md:divide-y-0">
        {setupItems.map((item) => {
          const Icon = item.icon;

          return (
            <section
              key={item.title}
              className="flex min-h-56 flex-col p-5 sm:p-6"
            >
              <div
                className={`flex size-11 items-center justify-center rounded-xl ${item.iconContainer}`}
              >
                <Icon
                  className={`size-5 ${item.iconColor}`}
                  aria-hidden="true"
                />
              </div>

              <h3 className="mt-5 text-sm font-semibold text-foreground">
                {item.title}
              </h3>

              <p className="mt-2 text-xl font-semibold tracking-tight text-foreground">
                {item.status}
              </p>

              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                {item.description}
              </p>

              {item.href && item.actionLabel && (
                <Link
                  href={item.href}
                  className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-semibold text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {item.actionLabel}

                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </article>
  );
}
