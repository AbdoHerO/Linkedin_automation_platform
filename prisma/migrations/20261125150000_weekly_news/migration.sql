-- AlterEnum
ALTER TYPE "AIFeature" ADD VALUE 'NEWS_DIGEST';

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "lastWeeklyNewsAt" TIMESTAMP(3),
ADD COLUMN     "weeklyNews" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "weeklyNewsDay" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "weeklyNewsRecentUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "weeklyNewsSources" TEXT[] DEFAULT ARRAY['HACKER_NEWS', 'DEV_TO', 'THE_HACKER_NEWS']::TEXT[],
ADD COLUMN     "weeklyNewsTags" TEXT[] DEFAULT ARRAY['java', 'springboot', 'angular', 'postgres', 'devops', 'ai', 'security', 'kubernetes']::TEXT[],
ADD COLUMN     "weeklyNewsTime" TEXT NOT NULL DEFAULT '10:00';

