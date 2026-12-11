-- CreateTable
CREATE TABLE "PrivatePortalEntry" (
    "userId" TEXT NOT NULL,
    "portalId" TEXT NOT NULL,
    "companyName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivatePortalEntry_pkey" PRIMARY KEY ("userId","portalId")
);

-- CreateIndex
CREATE INDEX "PrivatePortalEntry_portalId_idx" ON "PrivatePortalEntry"("portalId");

-- AddForeignKey
ALTER TABLE "PrivatePortalEntry" ADD CONSTRAINT "PrivatePortalEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivatePortalEntry" ADD CONSTRAINT "PrivatePortalEntry_portalId_fkey" FOREIGN KEY ("portalId") REFERENCES "CareerPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only custom portal follows belong in the user's private library.
INSERT INTO "PrivatePortalEntry" ("userId", "portalId", "createdAt")
SELECT f."userId", f."portalId", f."createdAt"
FROM "PortalFollow" AS f
JOIN "CareerPortal" AS p ON p."id" = f."portalId"
WHERE p."companyId" IS NULL
ON CONFLICT ("userId", "portalId") DO NOTHING;
