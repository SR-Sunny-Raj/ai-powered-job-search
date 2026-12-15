import Image from 'next/image';
import type { ReactNode } from 'react';
import { BriefcaseBusiness, Search, ShieldCheck } from 'lucide-react';

type AuthShellProps = {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
};

const highlights = [
  {
    icon: Search,
    title: 'Focused portal search',
    description: 'Choose the career portals most relevant to your job search.',
  },
  {
    icon: BriefcaseBusiness,
    title: 'One career workspace',
    description:
      'Keep portal selections, preferences, and opportunities together.',
  },
  {
    icon: ShieldCheck,
    title: 'Private account data',
    description: 'Your private portal labels and saved setup remain isolated.',
  },
] as const;

export function AuthShell({
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="min-h-dvh bg-muted/60 lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(30rem,0.95fr)] lg:overflow-hidden">
      <section className="relative hidden overflow-hidden bg-charcoal px-10 py-8 text-white lg:flex lg:h-dvh lg:min-h-0 lg:flex-col xl:px-14">
        <div
          aria-hidden="true"
          className="absolute -left-32 top-16 size-96 rounded-full bg-primary/15 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="absolute -bottom-28 -right-20 size-96 rounded-full bg-gold/10 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3">
          <Image
            src="/ai-job-search-1.png"
            alt="AI Powered Job Search"
            width={44}
            height={44}
            className="size-11 shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(194,65,12,0.35)]"
          />

          <div>
            <p className="font-semibold tracking-tight">AI Powered</p>
            <p className="text-xs text-stone-400">Job Search</p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-xl py-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold">
            Job discovery made focused
          </p>

          <h2 className="mt-5 text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            Build every job search around the companies you trust.
          </h2>

          <p className="mt-5 max-w-lg text-base leading-8 text-stone-300">
            One workspace for preferred career portals, job preferences,
            discovered opportunities, and personalized updates.
          </p>

          <div className="mt-7 space-y-3">
            {highlights.map((highlight) => {
              const Icon = highlight.icon;

              return (
                <div
                  key={highlight.title}
                  className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary-soft">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">{highlight.title}</h3>

                    <p className="mt-1 text-sm leading-6 text-stone-400">
                      {highlight.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative z-10 text-xs text-stone-500">
          Secure authentication · Private workspaces · Session-only guest access
        </p>
      </section>

      <section className="flex min-h-dvh items-start justify-center px-4 py-6 sm:px-6 lg:h-dvh lg:min-h-0 lg:overflow-y-auto lg:px-8 lg:py-6">
        <div className="my-auto w-full max-w-lg">
          <div className="mb-6 flex items-center justify-center gap-3 lg:hidden">
            <Image
              src="/ai-job-search-1.png"
              alt="AI Powered Job Search"
              width={40}
              height={40}
              className="size-10 shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(194,65,12,0.35)]"
            />

            <div>
              <p className="text-lg font-semibold tracking-tight text-foreground">
                AI Powered
              </p>

              <p className="text-sm text-muted-foreground">Job Search</p>
            </div>
          </div>

          <div className="rounded-2xl border border-card-border/80 bg-white p-6 shadow-sm sm:p-7">
            <div className="mb-5">
              <p className="text-base font-semibold text-mustard lg:text-sm">
                Welcome
              </p>

              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground lg:text-3xl">
                {title}
              </h1>

              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            </div>

            {children}

            <div className="mt-6 border-t border-divider pt-5 text-center text-sm text-muted-foreground">
              {footer}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
