-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERNSHIP', 'FREELANCE');

-- CreateEnum
CREATE TYPE "SeniorityLevel" AS ENUM ('ENTRY_LEVEL', 'ASSOCIATE', 'MID_LEVEL', 'SENIOR_LEVEL', 'LEAD', 'MANAGER', 'DIRECTOR', 'EXECUTIVE');

-- AlterTable
ALTER TABLE "JobPreference" ADD COLUMN     "employmentTypes" "EmploymentType"[] DEFAULT ARRAY[]::"EmploymentType"[],
ADD COLUMN     "maxExperienceYears" INTEGER,
ADD COLUMN     "minExperienceYears" INTEGER,
ADD COLUMN     "seniorityLevels" "SeniorityLevel"[] DEFAULT ARRAY[]::"SeniorityLevel"[];
