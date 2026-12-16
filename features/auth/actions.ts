'use server';

import { prisma } from '@/lib/db/prisma';

const ONE_HOUR_IN_MS = 60 * 60 * 1000;

export async function checkExistingSignUpEmail(
  email: string,
): Promise<{ exists: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    return { exists: false };
  }

  const existingUser = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
    select: {
      id: true,
    },
  });

  return {
    exists: Boolean(existingUser),
  };
}

export async function getVerificationResendStatus(
  email: string,
): Promise<{ canResend: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail) {
    return { canResend: false };
  }

  const user = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
    select: {
      emailVerified: true,
      createdAt: true,
    },
  });

  if (!user || user.emailVerified) {
    return { canResend: false };
  }

  const latestVerification = await prisma.verification.findFirst({
    where: {
      identifier: `email-verification-sent:${normalizedEmail}`,
    },
    orderBy: {
      updatedAt: 'desc',
    },
    select: {
      expiresAt: true,
    },
  });

  if (latestVerification) {
    return {
      canResend: latestVerification.expiresAt.getTime() <= Date.now(),
    };
  }

  return {
    canResend: Date.now() - user.createdAt.getTime() >= ONE_HOUR_IN_MS,
  };
}
