This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Background job discovery

The scheduled `GET /api/cron/job-discovery` route checks every searchable
career portal followed by a verified user, updates current job matches, and
sends pending match digests through the configured SMTP account.

Set `CRON_SECRET` to a long random value in every deployed environment. The
route requires `Authorization: Bearer <CRON_SECRET>`. The included
`vercel.json` schedule runs once per day at 03:00 UTC.

## Career portal support

The shared catalog starts with verified searchable portals and has no fixed
company ceiling. Private portal URLs are automatically recognized when they use Greenhouse, Lever,
SmartRecruiters, Workday, Oracle Recruiting, Ashby, Recruitee, Workable,
Teamtailor, Breezy HR, Pinpoint, Rippling, Personio, BambooHR, Dover, JazzHR,
Jobvite, Manatal, or Comeet. Eightfold supports Microsoft plus tenant/domain configurations
from public PCSX URLs. The app also supports the configured Amazon and
Atlassian feeds.

Portals backed by a verified public ATS feed are labeled **Supported**.
Unrecognized public HTTPS portals are also checked for schema.org
`JobPosting` data, RSS/Atom feeds, and same-host sitemaps. When jobs are found
through this bounded fallback, the portal is labeled **Partial** because the
site may expose only part of its inventory.

The fallback honors robots restrictions, never executes JavaScript, rejects
private-network destinations, and limits redirects, response sizes, sitemap
documents, discovered URLs, and fetched job pages. A URL that cannot be
recognized or safely probed is still saved privately as **Needs review**.
Direct ATS career URLs remain the most reliable choice; the app does not
claim universal portal support and does not bypass authentication, CAPTCHA,
bot protection, or private APIs.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
