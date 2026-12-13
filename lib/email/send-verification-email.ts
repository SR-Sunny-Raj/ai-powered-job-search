import 'server-only';

import { sendEmail } from '@/lib/email/send-email';

export async function sendVerificationEmail(
  to: string,
  url: string,
): Promise<void> {
  await sendEmail({
    to,
    subject: 'Verify your email for AI Powered Job Search',
    text: [
      'Open this link to verify your email:',
      url,
      '',
      "If you didn't sign up, you can ignore this email.",
    ].join('\n'),
  });
}
