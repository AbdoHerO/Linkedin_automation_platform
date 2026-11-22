-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('REMOTE', 'HYBRID', 'ONSITE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "JobSource" AS ENUM ('MANUAL', 'JSEARCH');

-- CreateEnum
CREATE TYPE "JobStage" AS ENUM ('NEW', 'SAVED', 'APPLIED', 'INTERVIEW', 'OFFER', 'REJECTED', 'DISMISSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AIFeature" ADD VALUE 'POST_IMAGE';
ALTER TYPE "AIFeature" ADD VALUE 'CV_ANALYSIS';
ALTER TYPE "AIFeature" ADD VALUE 'JOB_MATCH';
ALTER TYPE "AIFeature" ADD VALUE 'CAREER_DOCS';
ALTER TYPE "AIFeature" ADD VALUE 'INTERVIEW_PREP';

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "autoPublish" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "autoPublishEnabledAt" TIMESTAMP(3),
ADD COLUMN     "autoPublishMinHuman" INTEGER NOT NULL DEFAULT 70,
ADD COLUMN     "autoPublishMinQuality" INTEGER NOT NULL DEFAULT 80,
ADD COLUMN     "contentTopics" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "dailyGeneration" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "imageMode" TEXT NOT NULL DEFAULT 'auto',
ADD COLUMN     "lastDailyGenerationAt" TIMESTAMP(3),
ADD COLUMN     "postingDays" INTEGER[] DEFAULT ARRAY[2, 3, 4]::INTEGER[],
ADD COLUMN     "postingTime" TEXT NOT NULL DEFAULT '08:30';

-- CreateTable
CREATE TABLE "CareerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cvFileName" TEXT,
    "cvText" TEXT,
    "analysis" JSONB,
    "analyzedAt" TIMESTAMP(3),
    "targetRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "targetLocations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "workModePreference" TEXT NOT NULL DEFAULT 'ANY',
    "salaryMin" INTEGER,
    "salaryCurrency" TEXT,
    "experienceLevel" TEXT,
    "lastSearchAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobOpportunity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "JobSource" NOT NULL DEFAULT 'MANUAL',
    "externalId" TEXT,
    "url" TEXT,
    "applyUrl" TEXT,
    "title" TEXT NOT NULL,
    "company" TEXT,
    "location" TEXT,
    "workMode" "WorkMode" NOT NULL DEFAULT 'UNKNOWN',
    "employmentType" TEXT,
    "salaryMin" INTEGER,
    "salaryMax" INTEGER,
    "salaryCurrency" TEXT,
    "salaryPeriod" TEXT,
    "description" TEXT NOT NULL,
    "postedAt" TIMESTAMP(3),
    "stage" "JobStage" NOT NULL DEFAULT 'NEW',
    "matchScore" INTEGER,
    "matchAnalysis" JSONB,
    "tailoredCv" TEXT,
    "coverLetter" TEXT,
    "interviewPrep" JSONB,
    "appliedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "JobOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CareerProfile_userId_key" ON "CareerProfile"("userId");

-- CreateIndex
CREATE INDEX "JobOpportunity_userId_stage_idx" ON "JobOpportunity"("userId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "JobOpportunity_userId_source_externalId_key" ON "JobOpportunity"("userId", "source", "externalId");

-- AddForeignKey
ALTER TABLE "CareerProfile" ADD CONSTRAINT "CareerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobOpportunity" ADD CONSTRAINT "JobOpportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

