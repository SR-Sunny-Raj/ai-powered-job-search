import 'server-only';

import {
  renderActionButton,
  renderEmailLayout,
  renderFallbackLink,
} from '@/lib/email/email-template';
import { sendEmail } from '@/lib/email/send-email';

export async function sendVerificationEmail(
  to: string,
  url: string,
): Promise<void> {
  const html = renderEmailLayout({
    previewText: 'Verify your email address to activate your AI Powered Job Search workspace.',
    eyebrow: 'Email verification',
    title: 'Verify your email address',
    subtitle: 'One quick step to activate your job search workspace.',
    bodyHtml: `
      <p style="margin: 0; font-size: 15px; line-height: 23px; color: #333333;">
        Confirm your email address to save your preferred career portals, configure job preferences, and receive job match digests.
      </p>
      ${renderActionButton('Verify email address', url)}
      ${renderFallbackLink(url)}
    `,
    footerHtml:
      "If you didn't sign up for AI Powered Job Search, you can safely ignore this email.",
  });

  await sendEmail({
    to,
    subject: 'Verify your email for AI Powered Job Search',
    text: [
      'Open this link to verify your email:',
      url,
      '',
      "If you didn't sign up, you can ignore this email.",
    ].join('\n'),
    html,
  });
}
