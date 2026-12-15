'use server';

import { prisma } from '@/lib/db/prisma';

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
