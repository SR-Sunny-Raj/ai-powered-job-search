-- AlterTable
ALTER TABLE "JobPreference" DROP COLUMN "countries",
ADD COLUMN     "countryCode" TEXT;
