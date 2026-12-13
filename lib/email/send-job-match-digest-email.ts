import 'server-only';

import { sendEmail } from '@/lib/email/send-email';

type JobMatchEmailItem = {
  title: string;
  companyName: string;
  locationText: string | null;
  matchScore: number;
  applicationUrl: string;
};

export async function sendJobMatchDigestEmail({
  to,
  name,
  matches,
  dashboardUrl,
}: {
  to: string;
  name: string;
  matches: JobMatchEmailItem[];
  dashboardUrl: string;
}) {
  const jobLines = matches.flatMap((match, index) => [
    `${index + 1}. ${match.title}`,
    `${match.companyName}${
      match.locationText ? ` · ${match.locationText}` : ''
    }`,
    `${match.matchScore}% preference match`,
    match.applicationUrl,
    '',
  ]);

  await sendEmail({
    to,
    subject: `${matches.length} new job ${
      matches.length === 1 ? 'match' : 'matches'
    } found`,
    text: [
      `Hi ${name.trim() || 'there'},`,
      '',
      `We found ${matches.length} new ${
        matches.length === 1 ? 'role' : 'roles'
      } from the career portals you follow.`,
      '',
      ...jobLines,
      'Review your latest matches:',
      dashboardUrl,
      '',
      'You received this because background job discovery is active for portals you follow.',
    ].join('\n'),
  });
}
