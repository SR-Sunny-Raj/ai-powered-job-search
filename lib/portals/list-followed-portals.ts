import 'server-only';

import { prisma } from '@/lib/db/prisma';

export async function listFollowedPortals(userId: string) {
  const follows = await prisma.portalFollow.findMany({
    where: { userId },
    select: {
      portal: {
        select: {
          id: true,
          canonicalUrl: true,
          status: true,
          company: { select: { name: true } },
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }, { portalId: 'asc' }],
  });

  return follows.map(({ portal }) => portal);
}
