# AI Powered Job Search

A full-stack job discovery workspace built with **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **PostgreSQL (Prisma 7)**. Track preferred company career portals, search across **100+ ATS platforms**, auto-fill job preferences from your resume using AI, run fast job-fit analysis, and receive automated daily/weekly email match digests.

---

## Key Features

- **Dual Guest & Authenticated Modes**
  - **Guest mode:** Browse portals, pick up to 5 sources, filter by country/city, search jobs, and bookmark roles in session-only client state. Temporary selections can be imported after signing in.
  - **Verified accounts (Better Auth):** Email/password auth with 1-hour email verification links (+ conditional resend once 1 hour has elapsed), 1-hour password resets, 5-minute signed `session.cookieCache`, profile updates, account reset, and account deletion.
- **100+ ATS Platform Support & AI Portal Discovery**
  - **20 core ATS adapters:** Greenhouse, Lever, SmartRecruiters, Workday, Oracle Recruiting, Eightfold, Ashby, Recruitee, Workable, Teamtailor, Breezy HR, Pinpoint, Rippling, Personio, BambooHR, Dover, JazzHR, Jobvite, Manatal, and Comeet.
  - **Dedicated custom parsers:** Amazon, Atlassian, Cognizant, SAP SuccessFactors (RSS + HTML), iCIMS, Zoho Recruit, Freshteam, and Darwinbox.
  - **74+ hosted ATS registry (`lib/portals/hosted-ats-registry.ts`):** Data-driven detection with tightened path patterns routed through `structured-web` (+ Firecrawl & AI fallback) and honestly labeled **Partial**.
  - **Custom portal discovery (`discoverPortalAdapterWithAi`):** Scans HTML, same-origin JS bundles, `robots.txt`/`sitemap.xml`, and Firecrawl-rendered pages, then asks AI to identify a known ATS board or jobs URL and verifies it live before saving.
- **Resilient Live Job Search**
  - Bounded worker concurrency (`8` portals), 20-minute freshness cache, per-portal `Promise.race` + `AbortController` timeouts (`180s` interactive / `45s` cron), overall deadlines (`240s` interactive / `220s` cron, safely under `maxDuration = 300`), and automatic stale-run recovery during polling.
  - **Structured Web + AI Job Extraction fallback:** Parses JSON-LD `JobPosting`, RSS/Atom feeds, and sitemaps; falls back to **Firecrawl `/v2/scrape`** on HTTP 403 and extracts concrete job openings with AI (including following top `/jobs` links and inferring `countryCode` + `cities`).
- **Resume Upload, AI Auto-Fill & Job-Fit Analysis**
  - Direct **Vercel Blob** uploads/downloads (`/api/resume/upload`, `/complete`, `/download`) with cleanup on replace/delete.
  - Multi-provider AI REST client (`lib/ai/client.ts`): **Gemini → Groq → OpenAI** with heuristic fallback.
  - Fast **Analyze fit** button using `preferGroq`, `8s` timeout, trimmed description excerpt, and a 15-minute `(userId, jobId)` cache (shown on search results and on saved jobs when preferences are configured).
- **Mailing Preferences & Automated Email Digests**
  - Configure digests (enabled/paused, `DAILY` or `WEEKLY`, minimum match score, max jobs per digest) on `/mailing-preferences`.
  - Scheduled `GET /api/cron/job-discovery` (`0 3 * * *` UTC via `vercel.json`) updates matches and sends HTML + plain-text emails through **Nodemailer (Gmail SMTP)**, tracking `UserJobMatch.emailedAt` to avoid duplicates.
- **Responsive UI & Frontend Performance**
  - Desktop tables (`xl:block`) and mobile cards (`xl:hidden`) on `/portals`.
  - Instant client-side portal search (`useDeferredValue` + `window.history.replaceState`), `<Suspense>` streaming skeletons, `prefetch={true}` on sidebar links, `loading="eager"` on LCP brand icon, `scrollbar-gutter: stable` to prevent layout shift, and scoped `500px–600px` height auth layout rules.

---

## System Architecture

```mermaid
flowchart TB
    User["Browser (React 19 Client Components)"]
    Next["Next.js 16 App Router (Vercel)"]
    SC["Server Components & Layouts"]
    SA["Server Actions (mutations & AI fit)"]
    API["API Route Handlers (/api/*)"]
    Cron["Vercel Cron (0 3 * * * UTC)"]

    DB[("PostgreSQL / Neon (Prisma 7)")]
    Blob["Vercel Blob (Resumes)"]
    ATS["100+ ATS & Career Sites"]
    FC["Firecrawl /v2/scrape"]
    AI["AI Pipeline: Gemini / Groq / OpenAI"]
    SMTP["Gmail SMTP (Nodemailer)"]

    User -->|"RSC + Streaming"| SC
    User -->|"Forms & Actions"| SA
    User -->|"Polling / Uploads / Cities"| API
    Cron -->|"Bearer CRON_SECRET"| API

    SC --> Next
    SA --> Next
    API --> Next

    Next --> DB
    Next --> Blob
    Next --> ATS
    Next --> FC
    Next --> AI
    Next --> SMTP
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Framework | Next.js `16.5.1` (App Router, Turbopack, `cacheComponents`), React `19.3.1`, TypeScript `5` |
| Styling & UI | Tailwind CSS v4, `@base-ui/react`, `lucide-react` |
| Database & ORM | PostgreSQL (Neon), Prisma `7.10.1` (`@prisma/adapter-pg`) |
| Auth | Better Auth `1.7.30` (`@better-auth/prisma-adapter`) |
| Storage | Vercel Blob (`@vercel/blob`) |
| Email | Nodemailer `10.6.6` (Gmail SMTP) |
| Scraping & Parsing | Firecrawl `/v2/scrape`, `node-html-parser`, `fast-xml-parser` |
| AI Providers | Gemini API, Groq API (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`), OpenAI API (`gpt-4o-mini`) |
| Testing | Vitest `4.0.18` |

---

## Folder Structure

```text
app/
  page.tsx                              # Root redirect -> /dashboard or /sign-in
  layout.tsx, globals.css               # Fonts, metadata, theme tokens, scoped media queries
  loading.tsx, not-found.tsx            # Global loading fallback & 404
  sign-in/, sign-up/, forgot-password/, reset-password/
  (workspace)/                          # Shared AppShell (Sidebar + Header)
    dashboard/                          # Summary, preferred portals, recent jobs, setup & mailing cards
    portals/                            # Shared catalog + private portals, quick search, instant filter
    search-jobs/                        # Multi-portal search, filters, progress polling, AI fit
    saved-jobs/                         # Bookmarked jobs + AI fit (when preferences configured)
    job-preferences/                    # Roles, keywords, skills, location, work mode, experience
    resume/                             # Vercel Blob resume upload & AI auto-fill
    mailing-preferences/                # Digest frequency, min match score, max jobs/email
    settings/                           # Profile, password, logout, reset & delete account
  api/
    auth/[...all]/route.ts              # Better Auth catch-all handler
    cron/job-discovery/route.ts         # Scheduled discovery + digest emailer
    job-search/runs/[searchRunId]/      # GET progress (stale recovery) / POST execute run
    locations/cities/route.ts           # Public city lookup by country code
    me/portals/route.ts                 # Authenticated user portals API
    resume/{upload,complete,download}/  # Vercel Blob resume endpoints

components/
  auth/, dashboard/, layout/, ui/       # Shared shell, cards, dialogs, menus, form primitives

features/
  auth/                                 # Email check & 1-hour resend eligibility actions
  guest-workspace/                      # Session-only guest state & post-sign-in importer
  job-preferences/                      # Preference form, LocationSelector, TagInput, actions
  job-search/
    components/, matching/, providers/, server/
  mailing-preferences/                  # Digest constants, form, server action
  portals/                              # Instant client list, search input, AI discovery, actions
  resume/                               # Blob manager & AI/heuristic profile extractor
  settings/                             # Account management form & actions

lib/
  ai/client.ts                          # Unified Gemini -> Groq -> OpenAI JSON client
  auth/                                 # Better Auth config, client, cached getWorkspaceViewer()
  db/prisma.ts                          # Singleton PrismaClient with @prisma/adapter-pg
  email/                                # Shared HTML layout + verification, reset & digest emails
  locations/                            # Country/city tech-hub helpers (country-state-city)
  portals/                              # URL normalization, detectJobProvider, hosted-ats-registry
```

---

## Database Schema Overview

Defined in `prisma/schema.prisma` (19 models, 9 enums):

- **Catalog & Portals:** `Company`, `CareerPortal`, `PortalFollow`, `QuickSearchPortal`, `PrivatePortalEntry`
- **Search & Matching:** `JobPosting`, `JobSearchRun`, `JobSearchPortalRun`, `JobSearchResult`, `UserJobMatch`, `UserSavedJob`
- **Preferences & Assets:** `JobPreference`, `Resume`, `MailingPreference`
- **Auth (Better Auth):** `User`, `Session`, `Account`, `Verification`

---

## Security & Resilience

- **SSRF protection (`features/job-search/providers/safe-public-web.ts`):** HTTPS-only, DNS resolution with private IPv4/IPv6 blocking, DNS IP pinning (prevents DNS rebinding), max 3 same-host redirects, and response byte caps.
- **Cron authentication:** Constant-time comparison (`crypto.timingSafeEqual`) on `Authorization: Bearer <CRON_SECRET>`.
- **Server-only isolation:** Modules using secrets/DB/SMTP are guarded with `import 'server-only'`.
- **No dynamic code execution:** AI returns validated JSON (never executable code) that is verified live before saving.

---

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled PostgreSQL connection string (e.g., Neon pooler) |
| `DIRECT_URL` | Yes | Direct PostgreSQL connection string for Prisma migrations |
| `BETTER_AUTH_SECRET` | Yes | Secret key for signing auth sessions & cookie cache |
| `BETTER_AUTH_URL` | Yes | App origin (`http://localhost:3000` locally, `https://ajs-sraj.vercel.app` in Production) |
| `SMTP_USER` | Yes | Gmail address used by Nodemailer |
| `SMTP_APP_PASSWORD` | Yes | Gmail App Password for SMTP auth |
| `CRON_SECRET` | Yes | Long random token protecting `GET /api/cron/job-discovery` |
| `BLOB_READ_WRITE_TOKEN` | Yes | Vercel Blob token for resume uploads/deletes |
| `GEMINI_API_KEY` | Optional | Primary AI provider (supports PDF resume parsing) |
| `GROQ_API_KEY` | Optional | Fast/free AI fallback (preferred for **Analyze fit**) |
| `OPENAI_API_KEY` | Optional | Final AI fallback (`gpt-4o-mini`) |
| `FIRECRAWL_API_KEY` | Optional | Headless rendering & HTTP 403 fallback (`/v2/scrape`) |

---

## Local Development

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts & Checks

```bash
npm run dev      # Start local dev server
npm run build    # Runs prisma generate && next build
npm run lint     # ESLint
npm test         # Vitest unit tests
npx tsc --noEmit # TypeScript type check
```

---

## Deployment Notes (Vercel)

- `package.json` runs `prisma generate && next build` so the gitignored Prisma client is always generated on deploy.
- Set `BETTER_AUTH_URL` to your production domain (`https://ajs-sraj.vercel.app`) so verification, password-reset, and digest email links point to the live site.
- `vercel.json` schedules `/api/cron/job-discovery` daily at `0 3 * * *` (03:00 UTC). Test manually with:

```powershell
curl.exe -i -H "Authorization: Bearer YOUR_CRON_SECRET" "https://ajs-sraj.vercel.app/api/cron/job-discovery"
```
