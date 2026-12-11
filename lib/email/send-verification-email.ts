import 'server-only';

import nodemailer from 'nodemailer';

export async function sendVerificationEmail(to: string, url: string) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error('Gmail SMTP credentials are missing.');
  }

  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
  });

  await transport.sendMail({
    from: { name: 'AI Powered Job Search', address: user },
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
