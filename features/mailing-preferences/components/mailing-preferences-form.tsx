'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { LoaderCircle, Mail, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DEFAULT_MAILING_PREFERENCES,
  MAX_JOBS_PER_DIGEST_RANGE,
  MIN_MATCH_SCORE_RANGE,
  type MailingDigestFrequency,
  type MailingPreferencesInput,
} from '@/features/mailing-preferences/constants';
import { saveMailingPreferences } from '@/features/mailing-preferences/server/actions';

const SCORE_PRESETS = [35, 50, 65, 80] as const;
const MAX_JOBS_OPTIONS = [5, 10, 15, 20] as const;

function formatLastSent(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

export function MailingPreferencesForm({
  initialValues,
  lastDigestSentAt,
}: {
  initialValues: MailingPreferencesInput;
  lastDigestSentAt: string | null;
}) {
  const [values, setValues] = useState<MailingPreferencesInput>(initialValues);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const formattedLastSent = lastDigestSentAt
    ? formatLastSent(lastDigestSentAt)
    : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await saveMailingPreferences(values);
      setFeedback({
        kind: result.ok ? 'success' : 'error',
        message: result.message,
      });
    });
  }

  function handleResetDefaults() {
    setValues(DEFAULT_MAILING_PREFERENCES);
    setFeedback(null);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="overflow-hidden rounded-2xl border border-card-border/80 bg-card shadow-[0_10px_30px_-24px_rgba(15,23,42,0.45)]"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-b border-divider px-6 py-5 sm:px-8">
        <h3 className="row-start-1 font-semibold text-foreground">
          Digest delivery settings
        </h3>

        <p className="row-start-2 col-span-2 mt-1 text-sm leading-6 text-muted-foreground sm:col-span-1">
          Choose how often you receive job match emails from followed portals
          and set your quality threshold.
        </p>

        <span
          className={`col-start-2 row-start-1 inline-flex items-center gap-1.5 justify-self-end rounded-full px-2.5 py-1 text-xs font-semibold ${
            values.enabled
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-muted text-muted-foreground'
          }`}
        >
          {values.enabled ? (
            <MailCheck className="size-3.5" aria-hidden="true" />
          ) : (
            <Mail className="size-3.5" aria-hidden="true" />
          )}
          {values.enabled ? 'Digests enabled' : 'Digests paused'}
        </span>
      </div>

      <div className="space-y-8 px-6 py-6 sm:px-8">
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Email alerts
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Pause or resume scheduled job match digests sent to your verified
              email address.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  enabled: true,
                  title: 'Send job match digests',
                  description:
                    'Receive emails when new matching roles are discovered.',
                },
                {
                  enabled: false,
                  title: 'Pause email digests',
                  description:
                    'Keep discovering matches on your dashboard without emails.',
                },
              ] as const
            ).map((option) => {
              const selected = values.enabled === option.enabled;

              return (
                <button
                  key={String(option.enabled)}
                  type="button"
                  disabled={isPending}
                  aria-pressed={selected}
                  onClick={() => {
                    setValues((current) => ({
                      ...current,
                      enabled: option.enabled,
                    }));
                    setFeedback(null);
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 ${
                    selected
                      ? 'border-gold/60 bg-gold/10'
                      : 'border-border/60 bg-white hover:bg-muted/40'
                  }`}
                >
                  <p className="text-sm font-semibold text-foreground">
                    {option.title}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {option.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-3 border-t border-divider pt-6">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Delivery cadence
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Control how frequently digests are sent when new matches are
              available.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  value: 'DAILY',
                  title: 'Daily digest',
                  description:
                    'Send once per day whenever new matching roles are found.',
                },
                {
                  value: 'WEEKLY',
                  title: 'Weekly digest',
                  description:
                    'Bundle new matching roles into a single weekly summary.',
                },
              ] as const satisfies readonly {
                value: MailingDigestFrequency;
                title: string;
                description: string;
              }[]
            ).map((option) => {
              const selected = values.frequency === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={isPending || !values.enabled}
                  aria-pressed={selected}
                  onClick={() => {
                    setValues((current) => ({
                      ...current,
                      frequency: option.value,
                    }));
                    setFeedback(null);
                  }}
                  className={`rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected
                      ? 'border-gold/60 bg-gold/10'
                      : 'border-border/60 bg-white hover:bg-muted/40'
                  }`}
                >
                  <p className="text-sm font-semibold text-foreground">
                    {option.title}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {option.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="grid gap-6 border-t border-divider pt-6 sm:grid-cols-2">
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Minimum match score
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Only include roles scoring at least {values.minMatchScore}% (
                {MIN_MATCH_SCORE_RANGE.min}%–{MIN_MATCH_SCORE_RANGE.max}%).
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {SCORE_PRESETS.map((score) => {
                const selected = values.minMatchScore === score;

                return (
                  <Button
                    key={score}
                    type="button"
                    size="sm"
                    variant={selected ? 'primary' : 'outline'}
                    disabled={isPending || !values.enabled}
                    onClick={() => {
                      setValues((current) => ({
                        ...current,
                        minMatchScore: score,
                      }));
                      setFeedback(null);
                    }}
                  >
                    {score}%+
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Maximum jobs per email
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Cap each digest at up to {values.maxJobsPerDigest} top matches (
                {MAX_JOBS_PER_DIGEST_RANGE.min}–{MAX_JOBS_PER_DIGEST_RANGE.max}
                ).
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {MAX_JOBS_OPTIONS.map((count) => {
                const selected = values.maxJobsPerDigest === count;

                return (
                  <Button
                    key={count}
                    type="button"
                    size="sm"
                    variant={selected ? 'primary' : 'outline'}
                    disabled={isPending || !values.enabled}
                    onClick={() => {
                      setValues((current) => ({
                        ...current,
                        maxJobsPerDigest: count,
                      }));
                      setFeedback(null);
                    }}
                  >
                    Up to {count}
                  </Button>
                );
              })}
            </div>
          </div>
        </section>

        {feedback && (
          <p
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.kind === 'error'
                ? 'border-red-200 bg-red-50 text-destructive'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {feedback.message}
          </p>
        )}
      </div>

      <footer className="flex flex-col-reverse gap-3 border-t border-divider bg-muted/50 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="text-xs text-muted-foreground">
          {formattedLastSent
            ? `Last digest sent ${formattedLastSent}`
            : 'No digest emails sent yet'}
        </p>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={handleResetDefaults}
          >
            Reset defaults
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Saving...
              </>
            ) : (
              'Save mailing preferences'
            )}
          </Button>
        </div>
      </footer>
    </form>
  );
}
