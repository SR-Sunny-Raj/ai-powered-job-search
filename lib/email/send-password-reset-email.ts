import 'server-only';

import {
  renderActionButton,
  renderEmailLayout,
  renderFallbackLink,
} from '@/lib/email/email-template';
import { sendEmail } from '@/lib/email/send-email';

export async function sendPasswordResetEmail(
  to: string,
  url: string,
): Promise<void> {
  const html = renderEmailLayout({
    previewText: 'Reset your AI Powered Job Search password (link expires in 1 hour).',
    eyebrow: 'Account security',
    title: 'Reset your password',
    subtitle: 'This reset link is valid for one hour.',
    bodyHtml: `
      <p style="margin: 0; font-size: 15px; line-height: 23px; color: #333333;">
        We received a request to reset the password for your AI Powered Job Search account. Click the button below to choose a new password.
      </p>
      ${renderActionButton('Reset password', url)}
      ${renderFallbackLink(url)}
    `,
    footerHtml:
      "If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged.",
  });

  await sendEmail({
    to,
    subject: 'Reset your AI Powered Job Search password',
    text: [
      'We received a request to reset your password.',
      '',
      'Open this link to choose a new password:',
      url,
      '',
      'This link expires after one hour.',
      '',
      "If you didn't request a password reset, you can ignore this email.",
    ].join('\n'),
    html,
  });
}
