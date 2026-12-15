CREATE TABLE "UserSavedJob" (
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSavedJob_pkey" PRIMARY KEY ("userId", "jobId")
);

CREATE INDEX "UserSavedJob_userId_savedAt_idx" ON "UserSavedJob"("userId", "savedAt");
CREATE INDEX "UserSavedJob_jobId_idx" ON "UserSavedJob"("jobId");

ALTER TABLE "UserSavedJob"
ADD CONSTRAINT "UserSavedJob_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserSavedJob"
ADD CONSTRAINT "UserSavedJob_jobId_fkey"
FOREIGN KEY ("jobId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
