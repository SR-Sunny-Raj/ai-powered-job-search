import 'server-only';

import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { prisma } from '@/lib/db/prisma';

import { randomUUID } from 'node:crypto';
import { after } from 'next/server';
import { sendPasswordResetEmail } from '@/lib/email/send-password-reset-email';
import { sendVerificationEmail } from '@/lib/email/send-verification-email';

const ONE_HOUR_IN_SECONDS = 60 * 60;

export const auth = betterAuth({
  appName: 'AI Powered Job Search',
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    resetPasswordTokenExpiresIn: ONE_HOUR_IN_SECONDS,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      after(() => sendPasswordResetEmail(user.email, url));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    expiresIn: ONE_HOUR_IN_SECONDS,
    sendVerificationEmail: async ({ user, url }) => {
      const normalizedEmail = user.email.trim().toLowerCase();
      const identifier = `email-verification-sent:${normalizedEmail}`;
      const expiresAt = new Date(Date.now() + ONE_HOUR_IN_SECONDS * 1000);

      await prisma.$transaction([
        prisma.verification.deleteMany({ where: { identifier } }),
        prisma.verification.create({
          data: {
            id: randomUUID(),
            identifier,
            value: normalizedEmail,
            expiresAt,
          },
        }),
      ]);

      after(() => sendVerificationEmail(user.email, url));
    },
  },
});
