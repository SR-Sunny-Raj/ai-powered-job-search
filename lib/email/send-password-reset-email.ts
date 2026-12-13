import 'server-only';

import { sendEmail } from '@/lib/email/send-email';

export async function sendPasswordResetEmail(
  to: string,
  url: string,
): Promise<void> {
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
  });
}
