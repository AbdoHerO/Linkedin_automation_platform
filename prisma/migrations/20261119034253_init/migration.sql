-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "ContentLanguage" AS ENUM ('EN', 'FR', 'AR', 'DARIJA');

-- CreateEnum
CREATE TYPE "PostStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'FAILED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PostOrigin" AS ENUM ('AI_GENERATED', 'AI_ASSISTED', 'MANUAL', 'REPURPOSED', 'WORKFLOW');

-- CreateEnum
CREATE TYPE "PostFormat" AS ENUM ('TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "ContentCategory" AS ENUM ('EDUCATIONAL', 'STORYTELLING', 'PERSONAL_BRAND', 'PROFESSIONAL_OPINION', 'INDUSTRY_INSIGHT', 'CASE_STUDY', 'QUESTION', 'LEAD_GENERATION', 'PROMOTIONAL', 'PROOF', 'OTHER');

-- CreateEnum
CREATE TYPE "PostLength" AS ENUM ('SHORT', 'MEDIUM', 'LONG');

-- CreateEnum
CREATE TYPE "VersionSource" AS ENUM ('AI_GENERATION', 'AI_REGENERATION', 'HUMANIZER', 'MANUAL_EDIT', 'IMPORT', 'RESTORE', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "ApprovalAction" AS ENUM ('PUBLISH_POST', 'PUBLISH_COMMENT');

-- CreateEnum
CREATE TYPE "PublishProvider" AS ENUM ('LINKEDIN_POSTS_API', 'LINKEDIN_UGC_API', 'PUBLORA');

-- CreateEnum
CREATE TYPE "PublishingAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUCCEEDED', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "TriggerSource" AS ENUM ('USER', 'WORKFLOW', 'SCHEDULE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AssetKind" AS ENUM ('IMAGE', 'VIDEO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "StorageProvider" AS ENUM ('DATABASE', 'LOCAL_FS', 'S3');

-- CreateEnum
CREATE TYPE "IdeaSource" AS ENUM ('MANUAL', 'AI', 'PLAN', 'REPURPOSE', 'HOOK_EXTRACTOR', 'WORKFLOW');

-- CreateEnum
CREATE TYPE "IdeaStatus" AS ENUM ('NEW', 'PLANNED', 'DRAFTED', 'USED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "PlanPeriod" AS ENUM ('WEEK', 'MONTH');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PlanSlotType" AS ENUM ('PROOF', 'OPINION', 'TEACH', 'STORY', 'OFFER', 'ENGAGE');

-- CreateEnum
CREATE TYPE "CalendarItemStatus" AS ENUM ('PLANNED', 'DRAFTED', 'PENDING_APPROVAL', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "CommentType" AS ENUM ('ADD_DATUM', 'ADD_MISSING_CASE', 'RESPECTFUL_DISAGREE', 'EXTEND_ONE_LINE', 'ASK_REAL_QUESTION', 'RECEIPT', 'CORRECTION', 'REFRAME', 'ONE_LINER');

-- CreateEnum
CREATE TYPE "DraftStatus" AS ENUM ('DRAFT', 'APPROVED', 'POSTED_MANUALLY', 'PUBLISHED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "ReplyBucket" AS ENUM ('LEAD', 'SUBSTANCE', 'PEER', 'SUPPORT', 'NOISE');

-- CreateEnum
CREATE TYPE "InboxBucket" AS ENUM ('LEAD', 'RECRUITER', 'PEER', 'ASK', 'SPAM');

-- CreateEnum
CREATE TYPE "ConversationStatus" AS ENUM ('NEW', 'TRIAGED', 'REPLIED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CarouselStatus" AS ENUM ('DRAFT', 'COPY_APPROVED', 'PDF_READY', 'POSTED');

-- CreateEnum
CREATE TYPE "SlideKind" AS ENUM ('COVER', 'STAKE', 'CONTENT', 'RECAP', 'CTA');

-- CreateEnum
CREATE TYPE "TextDirection" AS ENUM ('LTR', 'RTL');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'QUALIFIED', 'CONTACTED', 'REPLIED', 'INTERESTED', 'CONVERTED', 'NOT_INTERESTED');

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('MANUAL', 'CSV_IMPORT', 'REPLY_TRIAGE', 'INBOX_TRIAGE', 'ENGAGEMENT_MONITOR', 'CONTENT_PLAN', 'OTHER');

-- CreateEnum
CREATE TYPE "WorkflowTriggerType" AS ENUM ('MANUAL', 'SCHEDULE', 'APPROVED_DRAFT', 'CALENDAR_EVENT', 'WEEKLY_REPORT', 'EXPIRING_CONNECTION', 'WORKFLOW_COMPLETED');

-- CreateEnum
CREATE TYPE "WorkflowActionType" AS ENUM ('GENERATE_IDEAS', 'GENERATE_PLAN', 'GENERATE_DRAFTS', 'HUMANIZE', 'AUDIT', 'CREATE_DRAFT', 'REQUEST_APPROVAL', 'SCHEDULE_APPROVED', 'PUBLISH', 'GENERATE_REPORT', 'NOTIFY', 'CHECK_CONNECTION');

-- CreateEnum
CREATE TYPE "StepFailurePolicy" AS ENUM ('STOP', 'CONTINUE', 'RETRY');

-- CreateEnum
CREATE TYPE "WorkflowStatus" AS ENUM ('ACTIVE', 'PAUSED');

-- CreateEnum
CREATE TYPE "ExecutionStatus" AS ENUM ('QUEUED', 'RUNNING', 'WAITING_APPROVAL', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LogLevel" AS ENUM ('DEBUG', 'INFO', 'WARN', 'ERROR');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('PUBLISH_POST', 'RUN_WORKFLOW', 'CHECK_CONNECTIONS');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('DRAFTS_READY', 'APPROVAL_REQUIRED', 'PUBLISH_SUCCEEDED', 'PUBLISH_FAILED', 'WORKFLOW_SUCCEEDED', 'WORKFLOW_FAILED', 'CONNECTION_EXPIRING', 'CONNECTION_EXPIRED', 'REPORT_READY', 'SYSTEM');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'ERROR');

-- CreateEnum
CREATE TYPE "AIFeature" AS ENUM ('POST_WRITER', 'HUMANIZER', 'POST_AUDIT', 'CONTENT_PLANNER', 'VOICE_PROFILE', 'COMMENT_WRITER', 'REPLY_HANDLER', 'PROFILE_OPTIMIZER', 'CAROUSEL', 'REPURPOSER', 'DM_ASSISTANT', 'INBOX_ASSISTANT', 'LEAD_SUMMARY', 'ENGAGEMENT_ANALYSIS', 'HOOK_EXTRACTOR', 'CONTENT_AUDIT', 'EMPLOYEE_ADVOCACY', 'STORY_INTERVIEW', 'REPORT', 'WORKFLOW');

-- CreateEnum
CREATE TYPE "AIUsageStatus" AS ENUM ('SUCCESS', 'ERROR', 'REFUSAL', 'INVALID_OUTPUT');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'SYSTEM', 'WORKFLOW');

-- CreateEnum
CREATE TYPE "Provider" AS ENUM ('LINKEDIN');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('PERSONAL', 'ORGANIZATION_PAGE');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('CONNECTED', 'EXPIRED', 'REVOKED', 'ERROR', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "IntegrationType" AS ENUM ('ANTHROPIC', 'LINKEDIN', 'TRIGGER_DEV', 'APIFY', 'PUBLORA', 'S3_STORAGE');

-- CreateEnum
CREATE TYPE "IntegrationStatus" AS ENUM ('NOT_CONFIGURED', 'CREDENTIALS_MISSING', 'AUTHORIZATION_REQUIRED', 'CONNECTED', 'PERMISSION_RESTRICTED', 'TEMPORARILY_UNAVAILABLE', 'OPERATIONAL', 'ERROR');

-- CreateEnum
CREATE TYPE "PolicyAction" AS ENUM ('GENERATE_CONTENT', 'HUMANIZE_CONTENT', 'AUDIT_CONTENT', 'SAVE_DRAFT', 'GENERATE_PLAN', 'REQUEST_APPROVAL', 'PUBLISH_POST', 'PUBLISH_COMMENT', 'SEND_DM', 'SEND_INVITATION', 'LIKE_CONTENT', 'IMPORT_LEAD', 'GENERATE_ANALYTICS');

-- CreateEnum
CREATE TYPE "PolicyMode" AS ENUM ('AUTOMATIC', 'APPROVAL_REQUIRED', 'MANUAL_ONLY', 'DISABLED');

-- CreateEnum
CREATE TYPE "MetricSource" AS ENUM ('MANUAL', 'CSV_IMPORT', 'LINKEDIN_API', 'APIFY');

-- CreateEnum
CREATE TYPE "EngagementImportKind" AS ENUM ('ENGAGERS', 'COMMENT_THREAD', 'MY_COMMENTS');

-- CreateEnum
CREATE TYPE "StoryKind" AS ENUM ('ROLE', 'RECEIPT', 'TURNING_POINT', 'SCAR', 'POSITION');

-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('WEEKLY_PERFORMANCE', 'MONTHLY_PERFORMANCE', 'CONTENT_AUDIT');

-- CreateEnum
CREATE TYPE "SampleKind" AS ENUM ('LINKEDIN_POST', 'WRITING_SAMPLE');

-- CreateEnum
CREATE TYPE "OAuthPurpose" AS ENUM ('CONNECT', 'RECONNECT');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'OWNER',
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "uiLocale" TEXT NOT NULL DEFAULT 'en',
    "defaultLanguage" "ContentLanguage" NOT NULL DEFAULT 'EN',
    "defaultTone" TEXT,
    "linkedinHandle" TEXT,
    "aiModel" TEXT,
    "aiEffort" TEXT NOT NULL DEFAULT 'medium',
    "monthlyAiBudgetUsd" DECIMAL(10,2),
    "maxPublishesPerDay" INTEGER NOT NULL DEFAULT 5,
    "linkedinPublishApi" TEXT NOT NULL DEFAULT 'POSTS',
    "ugcFallbackOnDenied" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "linkedinProfileUrl" TEXT,
    "headline" TEXT,
    "about" TEXT,
    "currentRole" TEXT,
    "experience" TEXT,
    "featured" TEXT,
    "banner" TEXT,
    "photoNotes" TEXT,
    "skills" TEXT,
    "recommendations" TEXT,
    "activityNotes" TEXT,
    "contactInfo" TEXT,
    "positioning" TEXT,
    "targetAudience" TEXT,
    "brandGoals" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationMembership" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "voiceMarkdown" TEXT NOT NULL DEFAULT '',
    "analysis" JSONB,
    "tone" TEXT,
    "sentenceLength" TEXT,
    "preferredVocabulary" TEXT[],
    "wordsToAvoid" TEXT[],
    "languagePreferences" TEXT[],
    "professionalBackground" TEXT,
    "targetAudience" TEXT,
    "brandingObjectives" TEXT,
    "whatISell" TEXT,
    "emojiPolicy" TEXT,
    "swearing" TEXT,
    "contractions" TEXT,
    "positions" TEXT[],
    "offLimits" TEXT,
    "proofPoints" TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "generatedAt" TIMESTAMP(3),
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VoiceProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceSample" (
    "id" TEXT NOT NULL,
    "voiceProfileId" TEXT NOT NULL,
    "kind" "SampleKind" NOT NULL DEFAULT 'LINKEDIN_POST',
    "content" TEXT NOT NULL,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VoiceSample_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoryBankEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "StoryKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "numbers" TEXT,
    "tags" TEXT[],
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "StoryBankEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConnectedAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "Provider" NOT NULL DEFAULT 'LINKEDIN',
    "accountType" "AccountType" NOT NULL DEFAULT 'PERSONAL',
    "providerAccountId" TEXT NOT NULL,
    "memberUrn" TEXT NOT NULL,
    "displayName" TEXT,
    "email" TEXT,
    "pictureUrl" TEXT,
    "scopes" TEXT[],
    "status" "ConnectionStatus" NOT NULL DEFAULT 'CONNECTED',
    "ownershipConfirmedAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "lastHealthCheckAt" TIMESTAMP(3),
    "lastHealthStatus" TEXT,
    "lastError" TEXT,
    "publishingEnabled" BOOLEAN NOT NULL DEFAULT true,
    "disconnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConnectedAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OAuthCredential" (
    "id" TEXT NOT NULL,
    "connectedAccountId" TEXT NOT NULL,
    "accessTokenEnc" TEXT NOT NULL,
    "refreshTokenEnc" TEXT,
    "tokenType" TEXT NOT NULL DEFAULT 'Bearer',
    "scope" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "keyId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OAuthCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OAuthState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "Provider" NOT NULL DEFAULT 'LINKEDIN',
    "stateHash" TEXT NOT NULL,
    "purpose" "OAuthPurpose" NOT NULL DEFAULT 'CONNECT',
    "expectedProviderAccountId" TEXT,
    "redirectPath" TEXT NOT NULL DEFAULT '/integrations',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "OAuthState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Integration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "IntegrationType" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "status" "IntegrationStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "config" JSONB,
    "lastCheckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "complianceReviewedAt" TIMESTAMP(3),
    "complianceNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Integration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationCredential" (
    "id" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "valueEnc" TEXT NOT NULL,
    "keyId" TEXT NOT NULL,
    "hint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntegrationCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Post" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "connectedAccountId" TEXT,
    "title" TEXT NOT NULL,
    "status" "PostStatus" NOT NULL DEFAULT 'DRAFT',
    "origin" "PostOrigin" NOT NULL DEFAULT 'MANUAL',
    "format" "PostFormat" NOT NULL DEFAULT 'TEXT',
    "category" "ContentCategory" NOT NULL DEFAULT 'OTHER',
    "language" "ContentLanguage" NOT NULL DEFAULT 'EN',
    "tone" TEXT,
    "length" "PostLength",
    "targetAudience" TEXT,
    "currentVersionId" TEXT,
    "qualityScore" INTEGER,
    "humanScore" INTEGER,
    "scheduledAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "linkedinPostUrn" TEXT,
    "linkedinPostUrl" TEXT,
    "sourceType" TEXT,
    "sourceRef" TEXT,
    "carouselId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Post_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostVersion" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "hookAlternatives" JSONB,
    "selectedHookIndex" INTEGER,
    "cta" TEXT,
    "hashtags" TEXT[],
    "contentHash" TEXT NOT NULL,
    "source" "VersionSource" NOT NULL DEFAULT 'MANUAL_EDIT',
    "changeNote" TEXT,
    "aiMetadata" JSONB,
    "humanizerReport" JSONB,
    "detectorReport" JSONB,
    "auditReport" JSONB,
    "humanScore" INTEGER,
    "qualityScore" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostAsset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT,
    "carouselId" TEXT,
    "kind" "AssetKind" NOT NULL,
    "storageProvider" "StorageProvider" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "altText" TEXT,
    "title" TEXT,
    "linkedinAssetUrn" TEXT,
    "linkedinUploadedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PostAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetBlob" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "AssetBlob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentIdea" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "angle" TEXT,
    "notes" TEXT,
    "theme" TEXT,
    "category" "ContentCategory",
    "hookFormulaId" INTEGER,
    "source" "IdeaSource" NOT NULL DEFAULT 'MANUAL',
    "status" "IdeaStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ContentIdea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "period" "PlanPeriod" NOT NULL DEFAULT 'WEEK',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "inputs" JSONB,
    "strategy" JSONB,
    "engagementTargets" JSONB,
    "timingSource" TEXT,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ContentPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentCalendarItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "planId" TEXT,
    "postId" TEXT,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "slotType" "PlanSlotType" NOT NULL,
    "category" "ContentCategory",
    "theme" TEXT,
    "angle" TEXT NOT NULL,
    "hookFormulaId" INTEGER,
    "format" "PostFormat" NOT NULL DEFAULT 'TEXT',
    "targetAudience" TEXT,
    "ctaSuggestion" TEXT,
    "status" "CalendarItemStatus" NOT NULL DEFAULT 'PLANNED',
    "timeSource" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentCalendarItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Approval" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" "ApprovalAction" NOT NULL DEFAULT 'PUBLISH_POST',
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "postId" TEXT,
    "postVersionId" TEXT,
    "commentDraftId" TEXT,
    "contentHash" TEXT NOT NULL,
    "requestedBy" "ActorType" NOT NULL DEFAULT 'USER',
    "workflowExecutionId" TEXT,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "invalidatedAt" TIMESTAMP(3),
    "invalidationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublishingAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "postVersionId" TEXT NOT NULL,
    "approvalId" TEXT NOT NULL,
    "connectedAccountId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "provider" "PublishProvider" NOT NULL,
    "status" "PublishingAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "attemptNumber" INTEGER NOT NULL DEFAULT 1,
    "triggeredBy" "TriggerSource" NOT NULL DEFAULT 'USER',
    "workflowExecutionId" TEXT,
    "scheduledJobId" TEXT,
    "requestSummary" JSONB,
    "responseStatus" INTEGER,
    "responseBody" JSONB,
    "linkedinPostUrn" TEXT,
    "linkedinPostUrl" TEXT,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "PublishingAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommentDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourcePostUrl" TEXT,
    "sourcePostUrn" TEXT,
    "sourcePostText" TEXT NOT NULL,
    "sourceAuthorName" TEXT,
    "sourceAuthorRole" TEXT,
    "analysis" JSONB,
    "options" JSONB NOT NULL,
    "selectedIndex" INTEGER,
    "selectedText" TEXT,
    "commentType" "CommentType",
    "status" "DraftStatus" NOT NULL DEFAULT 'DRAFT',
    "isFollowUp" BOOLEAN NOT NULL DEFAULT false,
    "parentId" TEXT,
    "humanScore" INTEGER,
    "publishedCommentUrn" TEXT,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CommentDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReplyDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT,
    "batchId" TEXT NOT NULL,
    "threadUrl" TEXT,
    "commenterName" TEXT NOT NULL,
    "commenterRole" TEXT,
    "commentText" TEXT NOT NULL,
    "bucket" "ReplyBucket" NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "suggestions" JSONB NOT NULL,
    "selectedText" TEXT,
    "followUpSuggestion" TEXT,
    "status" "DraftStatus" NOT NULL DEFAULT 'DRAFT',
    "leadId" TEXT,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReplyDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "leadId" TEXT,
    "recipientName" TEXT NOT NULL,
    "recipientRole" TEXT,
    "recipientCompany" TEXT,
    "reason" TEXT NOT NULL,
    "goal" TEXT,
    "purpose" TEXT NOT NULL DEFAULT 'networking',
    "inviteNote" TEXT NOT NULL,
    "firstMessage" TEXT NOT NULL,
    "followUp1" TEXT NOT NULL,
    "followUp2" TEXT NOT NULL,
    "analysis" JSONB,
    "status" "DraftStatus" NOT NULL DEFAULT 'DRAFT',
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConversationImport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL_PASTE',
    "participantName" TEXT NOT NULL,
    "participantRole" TEXT,
    "rawText" TEXT NOT NULL,
    "bucket" "InboxBucket",
    "summary" TEXT,
    "suggestedReply" TEXT,
    "sequenceTells" TEXT[],
    "priority" INTEGER NOT NULL DEFAULT 0,
    "followUpAt" TIMESTAMP(3),
    "status" "ConversationStatus" NOT NULL DEFAULT 'NEW',
    "leadId" TEXT,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ConversationImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Carousel" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "language" "ContentLanguage" NOT NULL DEFAULT 'EN',
    "direction" "TextDirection" NOT NULL DEFAULT 'LTR',
    "templateId" TEXT NOT NULL DEFAULT 'minimal-light',
    "theme" JSONB,
    "handle" TEXT,
    "postText" TEXT,
    "status" "CarouselStatus" NOT NULL DEFAULT 'DRAFT',
    "pdfAssetId" TEXT,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Carousel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarouselSlide" (
    "id" TEXT NOT NULL,
    "carouselId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "SlideKind" NOT NULL,
    "headline" TEXT NOT NULL,
    "body" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarouselSlide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "linkedinUrl" TEXT,
    "company" TEXT,
    "jobTitle" TEXT,
    "industry" TEXT,
    "location" TEXT,
    "source" "LeadSource" NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "lastInteractionAt" TIMESTAMP(3),
    "followUpAt" TIMESTAMP(3),
    "aiSummary" TEXT,
    "aiSuggestedActions" JSONB,
    "aiUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadTag" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'slate',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationWorkflow" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "templateKey" TEXT,
    "triggerType" "WorkflowTriggerType" NOT NULL DEFAULT 'MANUAL',
    "triggerConfig" JSONB,
    "conditions" JSONB,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'ACTIVE',
    "allowAutoPublish" BOOLEAN NOT NULL DEFAULT false,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "AutomationWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowStep" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "actionType" "WorkflowActionType" NOT NULL,
    "name" TEXT,
    "config" JSONB,
    "onFailure" "StepFailurePolicy" NOT NULL DEFAULT 'STOP',
    "maxRetries" INTEGER NOT NULL DEFAULT 2,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowExecution" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "triggerType" "WorkflowTriggerType" NOT NULL,
    "triggeredBy" "TriggerSource" NOT NULL DEFAULT 'USER',
    "status" "ExecutionStatus" NOT NULL DEFAULT 'QUEUED',
    "idempotencyKey" TEXT NOT NULL,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "parentExecutionId" TEXT,
    "externalRunId" TEXT,
    "context" JSONB,
    "error" TEXT,
    "cancelRequested" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowExecutionLog" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "stepPosition" INTEGER,
    "level" "LogLevel" NOT NULL DEFAULT 'INFO',
    "message" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowExecutionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "runAt" TIMESTAMP(3) NOT NULL,
    "payload" JSONB,
    "idempotencyKey" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "lastError" TEXT,
    "lockedAt" TIMESTAMP(3),
    "lockedBy" TEXT,
    "externalRunId" TEXT,
    "postId" TEXT,
    "workflowId" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduledJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionPolicy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" "PolicyAction" NOT NULL,
    "mode" "PolicyMode" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActionPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "severity" "Severity" NOT NULL DEFAULT 'INFO',
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsage" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "feature" "AIFeature" NOT NULL,
    "model" TEXT NOT NULL,
    "promptKey" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "status" "AIUsageStatus" NOT NULL DEFAULT 'SUCCESS',
    "errorCode" TEXT,
    "requestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "actorType" "ActorType" NOT NULL DEFAULT 'USER',
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key","windowStart")
);

-- CreateTable
CREATE TABLE "ImportedPost" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "externalUrl" TEXT,
    "publishedAt" TIMESTAMP(3),
    "text" TEXT NOT NULL,
    "format" "PostFormat",
    "hookFormulaId" INTEGER,
    "theme" TEXT,
    "source" "MetricSource" NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ImportedPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostMetricSnapshot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT,
    "importedPostId" TEXT,
    "source" "MetricSource" NOT NULL DEFAULT 'MANUAL',
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "impressions" INTEGER,
    "membersReached" INTEGER,
    "reactions" INTEGER,
    "comments" INTEGER,
    "reposts" INTEGER,
    "saves" INTEGER,
    "sends" INTEGER,
    "followerCount" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostMetricSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngagementImport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "EngagementImportKind" NOT NULL,
    "postUrl" TEXT,
    "postText" TEXT,
    "rawText" TEXT NOT NULL,
    "items" JSONB,
    "analysis" JSONB,
    "source" "MetricSource" NOT NULL DEFAULT 'MANUAL',
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EngagementImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HookTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceText" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "formulaRef" TEXT,
    "formulaName" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "analysis" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HookTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfileAnalysis" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "input" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "breakdown" JSONB NOT NULL,
    "rewrites" JSONB NOT NULL,
    "rescore" INTEGER,
    "notes" TEXT,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdvocacyPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "organizationName" TEXT NOT NULL,
    "teamSize" INTEGER NOT NULL,
    "goals" TEXT NOT NULL,
    "plan" JSONB NOT NULL,
    "aiMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvocacyPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ReportType" NOT NULL,
    "title" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "data" JSONB NOT NULL,
    "summary" TEXT,
    "workflowExecutionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_LeadToLeadTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_LeadToLeadTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserSettings_userId_key" ON "UserSettings"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "OrganizationMembership_userId_idx" ON "OrganizationMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationMembership_organizationId_userId_key" ON "OrganizationMembership"("organizationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "VoiceProfile_userId_key" ON "VoiceProfile"("userId");

-- CreateIndex
CREATE INDEX "VoiceSample_voiceProfileId_idx" ON "VoiceSample"("voiceProfileId");

-- CreateIndex
CREATE INDEX "StoryBankEntry_userId_kind_idx" ON "StoryBankEntry"("userId", "kind");

-- CreateIndex
CREATE INDEX "ConnectedAccount_userId_status_idx" ON "ConnectedAccount"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ConnectedAccount_provider_providerAccountId_key" ON "ConnectedAccount"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "OAuthCredential_connectedAccountId_key" ON "OAuthCredential"("connectedAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "OAuthState_stateHash_key" ON "OAuthState"("stateHash");

-- CreateIndex
CREATE INDEX "OAuthState_userId_createdAt_idx" ON "OAuthState"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Integration_userId_type_key" ON "Integration"("userId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationCredential_integrationId_name_key" ON "IntegrationCredential"("integrationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Post_currentVersionId_key" ON "Post"("currentVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "Post_linkedinPostUrn_key" ON "Post"("linkedinPostUrn");

-- CreateIndex
CREATE UNIQUE INDEX "Post_carouselId_key" ON "Post"("carouselId");

-- CreateIndex
CREATE INDEX "Post_userId_status_idx" ON "Post"("userId", "status");

-- CreateIndex
CREATE INDEX "Post_userId_scheduledAt_idx" ON "Post"("userId", "scheduledAt");

-- CreateIndex
CREATE INDEX "Post_userId_createdAt_idx" ON "Post"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Post_userId_publishedAt_idx" ON "Post"("userId", "publishedAt");

-- CreateIndex
CREATE INDEX "PostVersion_postId_createdAt_idx" ON "PostVersion"("postId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PostVersion_postId_versionNumber_key" ON "PostVersion"("postId", "versionNumber");

-- CreateIndex
CREATE INDEX "PostAsset_userId_postId_idx" ON "PostAsset"("userId", "postId");

-- CreateIndex
CREATE UNIQUE INDEX "AssetBlob_assetId_key" ON "AssetBlob"("assetId");

-- CreateIndex
CREATE INDEX "ContentIdea_userId_status_idx" ON "ContentIdea"("userId", "status");

-- CreateIndex
CREATE INDEX "ContentPlan_userId_startDate_idx" ON "ContentPlan"("userId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "ContentCalendarItem_postId_key" ON "ContentCalendarItem"("postId");

-- CreateIndex
CREATE INDEX "ContentCalendarItem_userId_scheduledFor_idx" ON "ContentCalendarItem"("userId", "scheduledFor");

-- CreateIndex
CREATE INDEX "Approval_userId_status_idx" ON "Approval"("userId", "status");

-- CreateIndex
CREATE INDEX "Approval_postId_status_idx" ON "Approval"("postId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PublishingAttempt_idempotencyKey_key" ON "PublishingAttempt"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PublishingAttempt_userId_startedAt_idx" ON "PublishingAttempt"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "PublishingAttempt_postId_idx" ON "PublishingAttempt"("postId");

-- CreateIndex
CREATE INDEX "CommentDraft_userId_createdAt_idx" ON "CommentDraft"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "CommentDraft_userId_sourceAuthorName_idx" ON "CommentDraft"("userId", "sourceAuthorName");

-- CreateIndex
CREATE INDEX "ReplyDraft_userId_batchId_idx" ON "ReplyDraft"("userId", "batchId");

-- CreateIndex
CREATE INDEX "ReplyDraft_userId_bucket_idx" ON "ReplyDraft"("userId", "bucket");

-- CreateIndex
CREATE INDEX "MessageDraft_userId_createdAt_idx" ON "MessageDraft"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ConversationImport_userId_batchId_idx" ON "ConversationImport"("userId", "batchId");

-- CreateIndex
CREATE INDEX "ConversationImport_userId_bucket_idx" ON "ConversationImport"("userId", "bucket");

-- CreateIndex
CREATE INDEX "Carousel_userId_createdAt_idx" ON "Carousel"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CarouselSlide_carouselId_position_key" ON "CarouselSlide"("carouselId", "position");

-- CreateIndex
CREATE INDEX "Lead_userId_status_idx" ON "Lead"("userId", "status");

-- CreateIndex
CREATE INDEX "Lead_userId_followUpAt_idx" ON "Lead"("userId", "followUpAt");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_userId_linkedinUrl_key" ON "Lead"("userId", "linkedinUrl");

-- CreateIndex
CREATE UNIQUE INDEX "LeadTag_userId_name_key" ON "LeadTag"("userId", "name");

-- CreateIndex
CREATE INDEX "AutomationWorkflow_userId_enabled_idx" ON "AutomationWorkflow"("userId", "enabled");

-- CreateIndex
CREATE INDEX "AutomationWorkflow_enabled_nextRunAt_idx" ON "AutomationWorkflow"("enabled", "nextRunAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStep_workflowId_position_key" ON "WorkflowStep"("workflowId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowExecution_idempotencyKey_key" ON "WorkflowExecution"("idempotencyKey");

-- CreateIndex
CREATE INDEX "WorkflowExecution_workflowId_createdAt_idx" ON "WorkflowExecution"("workflowId", "createdAt");

-- CreateIndex
CREATE INDEX "WorkflowExecution_userId_status_idx" ON "WorkflowExecution"("userId", "status");

-- CreateIndex
CREATE INDEX "WorkflowExecutionLog_executionId_createdAt_idx" ON "WorkflowExecutionLog"("executionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledJob_idempotencyKey_key" ON "ScheduledJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ScheduledJob_status_runAt_idx" ON "ScheduledJob"("status", "runAt");

-- CreateIndex
CREATE INDEX "ScheduledJob_userId_runAt_idx" ON "ScheduledJob"("userId", "runAt");

-- CreateIndex
CREATE UNIQUE INDEX "ActionPolicy_userId_action_key" ON "ActionPolicy"("userId", "action");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsage_userId_createdAt_idx" ON "AIUsage"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AIUsage_feature_createdAt_idx" ON "AIUsage"("feature", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "ImportedPost_userId_publishedAt_idx" ON "ImportedPost"("userId", "publishedAt");

-- CreateIndex
CREATE INDEX "PostMetricSnapshot_userId_capturedAt_idx" ON "PostMetricSnapshot"("userId", "capturedAt");

-- CreateIndex
CREATE INDEX "PostMetricSnapshot_postId_idx" ON "PostMetricSnapshot"("postId");

-- CreateIndex
CREATE INDEX "PostMetricSnapshot_importedPostId_idx" ON "PostMetricSnapshot"("importedPostId");

-- CreateIndex
CREATE INDEX "EngagementImport_userId_createdAt_idx" ON "EngagementImport"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "HookTemplate_userId_createdAt_idx" ON "HookTemplate"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ProfileAnalysis_userId_createdAt_idx" ON "ProfileAnalysis"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AdvocacyPlan_userId_createdAt_idx" ON "AdvocacyPlan"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Report_userId_type_createdAt_idx" ON "Report"("userId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "_LeadToLeadTag_B_index" ON "_LeadToLeadTag"("B");

-- AddForeignKey
ALTER TABLE "UserSettings" ADD CONSTRAINT "UserSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserProfile" ADD CONSTRAINT "UserProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMembership" ADD CONSTRAINT "OrganizationMembership_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationMembership" ADD CONSTRAINT "OrganizationMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceProfile" ADD CONSTRAINT "VoiceProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceSample" ADD CONSTRAINT "VoiceSample_voiceProfileId_fkey" FOREIGN KEY ("voiceProfileId") REFERENCES "VoiceProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoryBankEntry" ADD CONSTRAINT "StoryBankEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConnectedAccount" ADD CONSTRAINT "ConnectedAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthCredential" ADD CONSTRAINT "OAuthCredential_connectedAccountId_fkey" FOREIGN KEY ("connectedAccountId") REFERENCES "ConnectedAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthState" ADD CONSTRAINT "OAuthState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Integration" ADD CONSTRAINT "Integration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationCredential" ADD CONSTRAINT "IntegrationCredential_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_connectedAccountId_fkey" FOREIGN KEY ("connectedAccountId") REFERENCES "ConnectedAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "PostVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_carouselId_fkey" FOREIGN KEY ("carouselId") REFERENCES "Carousel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostVersion" ADD CONSTRAINT "PostVersion_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostVersion" ADD CONSTRAINT "PostVersion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostAsset" ADD CONSTRAINT "PostAsset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostAsset" ADD CONSTRAINT "PostAsset_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostAsset" ADD CONSTRAINT "PostAsset_carouselId_fkey" FOREIGN KEY ("carouselId") REFERENCES "Carousel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetBlob" ADD CONSTRAINT "AssetBlob_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "PostAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentIdea" ADD CONSTRAINT "ContentIdea_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentPlan" ADD CONSTRAINT "ContentPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentCalendarItem" ADD CONSTRAINT "ContentCalendarItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentCalendarItem" ADD CONSTRAINT "ContentCalendarItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ContentPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentCalendarItem" ADD CONSTRAINT "ContentCalendarItem_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_postVersionId_fkey" FOREIGN KEY ("postVersionId") REFERENCES "PostVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_commentDraftId_fkey" FOREIGN KEY ("commentDraftId") REFERENCES "CommentDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublishingAttempt" ADD CONSTRAINT "PublishingAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublishingAttempt" ADD CONSTRAINT "PublishingAttempt_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublishingAttempt" ADD CONSTRAINT "PublishingAttempt_postVersionId_fkey" FOREIGN KEY ("postVersionId") REFERENCES "PostVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublishingAttempt" ADD CONSTRAINT "PublishingAttempt_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "Approval"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublishingAttempt" ADD CONSTRAINT "PublishingAttempt_connectedAccountId_fkey" FOREIGN KEY ("connectedAccountId") REFERENCES "ConnectedAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommentDraft" ADD CONSTRAINT "CommentDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommentDraft" ADD CONSTRAINT "CommentDraft_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "CommentDraft"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplyDraft" ADD CONSTRAINT "ReplyDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplyDraft" ADD CONSTRAINT "ReplyDraft_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReplyDraft" ADD CONSTRAINT "ReplyDraft_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageDraft" ADD CONSTRAINT "MessageDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageDraft" ADD CONSTRAINT "MessageDraft_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationImport" ADD CONSTRAINT "ConversationImport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConversationImport" ADD CONSTRAINT "ConversationImport_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Carousel" ADD CONSTRAINT "Carousel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarouselSlide" ADD CONSTRAINT "CarouselSlide_carouselId_fkey" FOREIGN KEY ("carouselId") REFERENCES "Carousel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadTag" ADD CONSTRAINT "LeadTag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationWorkflow" ADD CONSTRAINT "AutomationWorkflow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowStep" ADD CONSTRAINT "WorkflowStep_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "AutomationWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowExecution" ADD CONSTRAINT "WorkflowExecution_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "AutomationWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowExecution" ADD CONSTRAINT "WorkflowExecution_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowExecutionLog" ADD CONSTRAINT "WorkflowExecutionLog_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "WorkflowExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledJob" ADD CONSTRAINT "ScheduledJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledJob" ADD CONSTRAINT "ScheduledJob_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionPolicy" ADD CONSTRAINT "ActionPolicy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIUsage" ADD CONSTRAINT "AIUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportedPost" ADD CONSTRAINT "ImportedPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostMetricSnapshot" ADD CONSTRAINT "PostMetricSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostMetricSnapshot" ADD CONSTRAINT "PostMetricSnapshot_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostMetricSnapshot" ADD CONSTRAINT "PostMetricSnapshot_importedPostId_fkey" FOREIGN KEY ("importedPostId") REFERENCES "ImportedPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngagementImport" ADD CONSTRAINT "EngagementImport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HookTemplate" ADD CONSTRAINT "HookTemplate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileAnalysis" ADD CONSTRAINT "ProfileAnalysis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvocacyPlan" ADD CONSTRAINT "AdvocacyPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LeadToLeadTag" ADD CONSTRAINT "_LeadToLeadTag_A_fkey" FOREIGN KEY ("A") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LeadToLeadTag" ADD CONSTRAINT "_LeadToLeadTag_B_fkey" FOREIGN KEY ("B") REFERENCES "LeadTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Immutable audit trail: the application may only INSERT into "AuditLog".
-- UPDATE and DELETE are rejected at the database level.
-- (User deletion sets "userId" to NULL via ON DELETE SET NULL; that path is allowed
--  only for the userId column so cascading user removal keeps working.)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit_log_block_mutation() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW."id" = OLD."id"
     AND NEW."actorType" = OLD."actorType"
     AND NEW."action" = OLD."action"
     AND NEW."entityType" = OLD."entityType"
     AND NEW."entityId" IS NOT DISTINCT FROM OLD."entityId"
     AND NEW."metadata"::text IS NOT DISTINCT FROM OLD."metadata"::text
     AND NEW."createdAt" = OLD."createdAt"
     AND NEW."userId" IS NULL THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'AuditLog is append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_append_only
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION audit_log_block_mutation();

-- Approval decisions and publishing attempts must never be deleted by the application.
CREATE OR REPLACE FUNCTION block_delete() RETURNS trigger AS $$
BEGIN
  IF current_setting('app.allow_hard_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION '% rows cannot be deleted (immutable record)', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
