-- CreateEnum
CREATE TYPE "PortalProvider" AS ENUM ('GREENHOUSE', 'LEVER', 'SMARTRECRUITERS', 'CUSTOM');

-- CreateEnum
CREATE TYPE "JobSearchRunStatus" AS ENUM ('CREATED', 'RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PortalSearchRunStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMED_OUT', 'CANCELLED');

-- AlterTable
ALTER TABLE "CareerPortal" ADD COLUMN     "provider" "PortalProvider",
ADD COLUMN     "providerKey" TEXT;

-- CreateTable
CREATE TABLE "JobPosting" (
    "id" TEXT NOT NULL,
    "portalId" TEXT NOT NULL,
    "sourceJobId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "department" TEXT,
    "descriptionText" TEXT,
    "locationText" TEXT,
    "countryCode" TEXT,
    "cities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "workMode" "WorkMode",
    "employmentType" "EmploymentType",
    "seniorityLevel" "SeniorityLevel",
    "minExperienceYears" INTEGER,
    "maxExperienceYears" INTEGER,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "applicationUrl" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "JobPosting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobSearchRun" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "JobSearchRunStatus" NOT NULL DEFAULT 'CREATED',
    "preferenceSnapshot" JSONB NOT NULL,
    "portalCount" INTEGER NOT NULL,
    "resultCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "JobSearchRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobSearchPortalRun" (
    "searchRunId" TEXT NOT NULL,
    "portalId" TEXT NOT NULL,
    "status" "PortalSearchRunStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "jobsFound" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "JobSearchPortalRun_pkey" PRIMARY KEY ("searchRunId","portalId")
);

-- CreateTable
CREATE TABLE "JobSearchResult" (
    "searchRunId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "matchScore" INTEGER,
    "matchReasons" JSONB,
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobSearchResult_pkey" PRIMARY KEY ("searchRunId","jobId")
);

-- CreateTable
CREATE TABLE "UserJobMatch" (
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "matchScore" INTEGER NOT NULL,
    "matchReasons" JSONB,
    "firstMatchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMatchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMP(3),
    "dismissedAt" TIMESTAMP(3),
    "emailedAt" TIMESTAMP(3),

    CONSTRAINT "UserJobMatch_pkey" PRIMARY KEY ("userId","jobId")
);

-- CreateIndex
CREATE INDEX "JobPosting_portalId_isActive_idx" ON "JobPosting"("portalId", "isActive");

-- CreateIndex
CREATE INDEX "JobPosting_publishedAt_idx" ON "JobPosting"("publishedAt");

-- CreateIndex
CREATE INDEX "JobPosting_lastSeenAt_idx" ON "JobPosting"("lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobPosting_portalId_sourceJobId_key" ON "JobPosting"("portalId", "sourceJobId");

-- CreateIndex
CREATE INDEX "JobSearchRun_userId_createdAt_idx" ON "JobSearchRun"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "JobSearchRun_status_createdAt_idx" ON "JobSearchRun"("status", "createdAt");

-- CreateIndex
CREATE INDEX "JobSearchPortalRun_portalId_status_idx" ON "JobSearchPortalRun"("portalId", "status");

-- CreateIndex
CREATE INDEX "JobSearchPortalRun_status_idx" ON "JobSearchPortalRun"("status");

-- CreateIndex
CREATE INDEX "JobSearchResult_jobId_idx" ON "JobSearchResult"("jobId");

-- CreateIndex
CREATE INDEX "JobSearchResult_searchRunId_matchScore_idx" ON "JobSearchResult"("searchRunId", "matchScore");

-- CreateIndex
CREATE INDEX "UserJobMatch_userId_seenAt_idx" ON "UserJobMatch"("userId", "seenAt");

-- CreateIndex
CREATE INDEX "UserJobMatch_userId_matchScore_idx" ON "UserJobMatch"("userId", "matchScore");

-- CreateIndex
CREATE INDEX "UserJobMatch_jobId_idx" ON "UserJobMatch"("jobId");

-- CreateIndex
CREATE INDEX "CareerPortal_provider_status_idx" ON "CareerPortal"("provider", "status");

-- AddForeignKey
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_portalId_fkey" FOREIGN KEY ("portalId") REFERENCES "CareerPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobSearchRun" ADD CONSTRAINT "JobSearchRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobSearchPortalRun" ADD CONSTRAINT "JobSearchPortalRun_searchRunId_fkey" FOREIGN KEY ("searchRunId") REFERENCES "JobSearchRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobSearchPortalRun" ADD CONSTRAINT "JobSearchPortalRun_portalId_fkey" FOREIGN KEY ("portalId") REFERENCES "CareerPortal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobSearchResult" ADD CONSTRAINT "JobSearchResult_searchRunId_fkey" FOREIGN KEY ("searchRunId") REFERENCES "JobSearchRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobSearchResult" ADD CONSTRAINT "JobSearchResult_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserJobMatch" ADD CONSTRAINT "UserJobMatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserJobMatch" ADD CONSTRAINT "UserJobMatch_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
