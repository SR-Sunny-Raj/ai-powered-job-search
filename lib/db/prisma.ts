import 'server-only';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/app/generated/prisma/client';

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is required for the application database client.',
    );
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}

const globalForPrisma = globalThis as typeof globalThis & {
  prismaCache?: { source: typeof PrismaClient; client: PrismaClient };
};

const cached = globalForPrisma.prismaCache;
export const prisma =
  cached?.source === PrismaClient ? cached.client : createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaCache = { source: PrismaClient, client: prisma };
}
