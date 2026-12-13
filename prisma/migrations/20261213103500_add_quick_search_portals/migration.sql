-- CreateTable
CREATE TABLE "QuickSearchPortal" (
    "userId" TEXT NOT NULL,
    "portalId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuickSearchPortal_pkey" PRIMARY KEY ("userId","portalId")
);

-- CreateIndex
CREATE INDEX "QuickSearchPortal_portalId_idx" ON "QuickSearchPortal"("portalId");

-- AddForeignKey
ALTER TABLE "QuickSearchPortal" ADD CONSTRAINT "QuickSearchPortal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickSearchPortal" ADD CONSTRAINT "QuickSearchPortal_portalId_fkey" FOREIGN KEY ("portalId") REFERENCES "CareerPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
