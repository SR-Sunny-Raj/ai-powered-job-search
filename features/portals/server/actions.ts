'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';
import { normalizeCareerUrl } from '@/lib/portals/normalize-career-url';

function refreshPortalViews() {
  revalidatePath('/dashboard');
  revalidatePath('/portals');
}

export async function unfollowPortal(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const portalId = formData.get('portalId');
  if (typeof portalId !== 'string' || !portalId.trim()) {
    throw new Error('A portal ID is required to unfollow a portal.');
  }

  await prisma.portalFollow.deleteMany({
    where: { userId: session.user.id, portalId },
  });

  refreshPortalViews();
}

export async function followPortal(formData: FormData) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const portalId = formData.get('portalId');
  if (typeof portalId !== 'string' || !portalId.trim()) {
    throw new Error('Select a portal to follow.');
  }

  const portal = await prisma.careerPortal.findFirst({
    where: {
      id: portalId,
      OR: [
        { companyId: { not: null } },
        { privatePortalEntries: { some: { userId: session.user.id } } },
      ],
    },
    select: { id: true },
  });

  if (!portal) {
    throw new Error(
      'This portal is not available in your library or the catalog.',
    );
  }

  await prisma.portalFollow.createMany({
    data: [{ userId: session.user.id, portalId: portal.id }],
    skipDuplicates: true,
  });

  refreshPortalViews();
}

export async function addPrivatePortal(
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user.emailVerified) {
    redirect('/sign-in');
  }

  const input = formData.get('url');
  if (typeof input !== 'string') {
    return { ok: false, message: 'Enter a career portal URL.' };
  }

  const result = normalizeCareerUrl(input);
  if (!result.ok) {
    return { ok: false, message: result.error };
  }

  const intent = formData.get('intent');
  if (intent !== 'save' && intent !== 'save-and-follow') {
    return { ok: false, message: 'Choose Save or Save and follow.' };
  }

  const nameInput = formData.get('companyName');
  const companyName = typeof nameInput === 'string' ? nameInput.trim() : '';
  if (!companyName) {
    return { ok: false, message: 'Enter a company name.' };
  }

  const userId = session.user.id;
  const canonicalUrl = result.canonicalUrl;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.careerPortal.createMany({
        data: [{ canonicalUrl }],
        skipDuplicates: true,
      });

      const portal = await tx.careerPortal.findUniqueOrThrow({
        where: { canonicalUrl },
        select: { id: true },
      });

      const entry = { userId, portalId: portal.id };

      await tx.privatePortalEntry.createMany({
        data: [{ ...entry, companyName }],
        skipDuplicates: true,
      });

      if (intent === 'save-and-follow') {
        await tx.portalFollow.createMany({
          data: [entry],
          skipDuplicates: true,
        });
      }
    });
  } catch (error) {
    console.error('Failed to save private portal:', error);
    return {
      ok: false,
      message: 'We could not save this portal. Please try again.',
    };
  }

  refreshPortalViews();
  return {
    ok: true,
    message:
      intent === 'save-and-follow'
        ? 'Saved to your library and followed.'
        : 'Saved to your private portal library.',
  };
}
