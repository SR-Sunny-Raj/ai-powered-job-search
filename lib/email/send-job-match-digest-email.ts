import 'server-only';

import {
  escapeHtml,
  renderActionButton,
  renderEmailLayout,
  sanitizeHref,
} from '@/lib/email/email-template';
import { sendEmail } from '@/lib/email/send-email';

type JobMatchEmailItem = {
  title: string;
  companyName: string;
  locationText: string | null;
  matchScore: number;
  applicationUrl: string;
};

function getMailingPreferencesUrl(dashboardUrl: string): string {
  try {
    return new URL('/mailing-preferences', dashboardUrl).toString();
  } catch {
    return dashboardUrl;
  }
}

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
  const displayName = name.trim() || 'there';
  const matchCountLabel = `${matches.length} new ${
    matches.length === 1 ? 'role' : 'roles'
  }`;
  const subject = `${matches.length} new job ${
    matches.length === 1 ? 'match' : 'matches'
  } found`;

  const jobLines = matches.flatMap((match, index) => [
    `${index + 1}. ${match.title}`,
    `${match.companyName}${
      match.locationText ? ` · ${match.locationText}` : ''
    }`,
    `${match.matchScore}% preference match`,
    match.applicationUrl,
    '',
  ]);

  const matchCardsHtml = matches
    .map((match) => {
      const safeTitle = escapeHtml(match.title);
      const safeCompany = escapeHtml(match.companyName);
      const safeLocation = match.locationText
        ? escapeHtml(match.locationText)
        : null;
      const safeApplyUrl = escapeHtml(sanitizeHref(match.applicationUrl));

      return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 12px; border: 1px solid #ded4ca; border-radius: 12px; background-color: #ffffff;">
          <tr>
            <td style="padding: 16px 18px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align: top;">
                    <p style="margin: 0; font-size: 15px; line-height: 21px; font-weight: 600; color: #333333;">
                      ${safeTitle}
                    </p>
                    <p style="margin: 4px 0 0 0; font-size: 13px; line-height: 19px; color: #645850;">
                      ${safeCompany}${safeLocation ? ` &middot; ${safeLocation}` : ''}
                    </p>
                  </td>
                  <td align="right" style="vertical-align: top; padding-left: 12px; white-space: nowrap;">
                    <span style="display: inline-block; padding: 4px 10px; border-radius: 9999px; background-color: #fbf5e2; font-size: 12px; font-weight: 600; color: #765600;">
                      ${match.matchScore}% match
                    </span>
                  </td>
                </tr>
              </table>

              <p style="margin: 12px 0 0 0; font-size: 13px; font-weight: 600;">
                <a href="${safeApplyUrl}" target="_blank" rel="noopener noreferrer" style="color: #c2410c; text-decoration: none;">
                  View &amp; apply &rarr;
                </a>
              </p>
            </td>
          </tr>
        </table>
      `;
    })
    .join('');

  const safePreferencesUrl = escapeHtml(
    sanitizeHref(getMailingPreferencesUrl(dashboardUrl)),
  );

  const html = renderEmailLayout({
    previewText: `Hi ${displayName}, we found ${matchCountLabel} from the career portals you follow.`,
    eyebrow: 'Job match digest',
    title: subject,
    subtitle: `Fresh opportunities from your followed career portals`,
    bodyHtml: `
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 23px; color: #333333;">
        Hi ${escapeHtml(displayName)},
      </p>
      <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 22px; color: #645850;">
        We found ${escapeHtml(matchCountLabel)} matching your job preferences from the career portals you follow.
      </p>
      ${matchCardsHtml}
      ${renderActionButton('Open dashboard', dashboardUrl)}
    `,
    footerHtml: `
      You are receiving this digest because you follow career portals on AI Powered Job Search.
      <a href="${safePreferencesUrl}" target="_blank" rel="noopener noreferrer" style="color: #c2410c; text-decoration: underline;">
        Manage mailing preferences
      </a>.
    `,
  });

  await sendEmail({
    to,
    subject,
    text: [
      `Hi ${displayName},`,
      '',
      `We found ${matchCountLabel} from the career portals you follow.`,
      '',
      ...jobLines,
      `Review all matches on your dashboard: ${dashboardUrl}`,
    ].join('\n'),
    html,
  });
}
