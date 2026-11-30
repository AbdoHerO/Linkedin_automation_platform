-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "weeklyNewsAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "weeklyNewsRetryAt" TIMESTAMP(3);

