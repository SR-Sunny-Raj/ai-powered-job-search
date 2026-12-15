-- CreateEnum
CREATE TYPE "DigestFrequency" AS ENUM ('DAILY', 'WEEKLY');

-- CreateTable
CREATE TABLE "MailingPreference" (
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "frequency" "DigestFrequency" NOT NULL DEFAULT 'DAILY',
    "minMatchScore" INTEGER NOT NULL DEFAULT 50,
    "maxJobsPerDigest" INTEGER NOT NULL DEFAULT 10,
    "lastDigestSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailingPreference_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "MailingPreference" ADD CONSTRAINT "MailingPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
