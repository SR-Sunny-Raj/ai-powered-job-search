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
      <section className="auth-left-panel relative hidden overflow-hidden bg-charcoal px-10 py-8 text-white lg:flex lg:h-dvh lg:min-h-0 lg:flex-col xl:px-14">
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
            loading="eager"
            className="size-11 shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(194,65,12,0.35)]"
          />

          <div>
            <p className="font-semibold tracking-tight">AI Powered</p>
            <p className="text-xs text-stone-400">Job Search</p>
          </div>
        </div>

        <div className="auth-left-content relative z-10 my-auto max-w-xl py-4">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="relative flex size-2 shrink-0">
              <span className="absolute -inset-1 inline-flex animate-ping rounded-full bg-gold/45 [animation-duration:1.8s]" />
              <span className="relative inline-flex size-2 rounded-full bg-gold ring-4 ring-gold/15" />
            </span>

            <p className="auth-left-eyebrow text-sm font-semibold uppercase tracking-[0.2em] text-gold">
              Job discovery made focused
            </p>
          </div>

          <h2 className="auth-left-title mt-4 text-[42px] font-semibold leading-tight tracking-tight">
            Build every job search around the companies you trust.
          </h2>

          <p className="auth-left-subtitle mt-5 mb-7 max-w-lg text-base leading-7 text-stone-300">
            One workspace for preferred career portals, job preferences,
            discovered opportunities, and personalized updates.
          </p>

          <div className="auth-highlights space-y-3">
            {highlights.map((highlight) => {
              const Icon = highlight.icon;

              return (
                <div
                  key={highlight.title}
                  className="auth-highlight-card flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm"
                >
                  <div className="auth-highlight-icon flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary-soft">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">{highlight.title}</h3>

                    <p className="auth-highlight-desc mt-1 text-sm leading-6 text-stone-400">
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

      <section className="auth-right-panel flex min-h-dvh items-start justify-center px-4 py-5 sm:px-6 lg:h-dvh lg:min-h-0 lg:overflow-y-auto lg:px-8 lg:py-4">
        <div className="my-auto w-full max-w-lg">
          <div className="mb-5 flex items-center justify-center gap-3 lg:hidden">
            <Image
              src="/ai-job-search-1.png"
              alt="AI Powered Job Search"
              width={40}
              height={40}
              loading="eager"
              className="size-10 shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(194,65,12,0.35)]"
            />

            <div>
              <p className="text-lg font-semibold tracking-tight text-foreground">
                AI Powered
              </p>

              <p className="text-sm text-muted-foreground">Job Search</p>
            </div>
          </div>

          <div className="auth-card rounded-2xl border border-card-border/80 bg-white p-5 shadow-sm sm:p-6">
            <div className="auth-card-header mb-4">
              <p className="text-base font-semibold text-mustard lg:text-sm">
                Welcome
              </p>

              <h1 className="auth-card-title mt-1.5 text-2xl font-semibold tracking-tight text-foreground lg:text-3xl">
                {title}
              </h1>

              <p className="auth-card-desc mt-2 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            </div>

            {children}

            <div className="auth-card-footer mt-6 border-t border-divider pt-5 text-center text-sm text-muted-foreground">
              {footer}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
