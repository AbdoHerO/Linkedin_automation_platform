# Actions and Endpoints Inventory

This document lists every user action (Next.js Server Action) and every HTTP endpoint in the app, plus the read paths behind each page. It is the blueprint for an MCP server, so that AI agents can perform the same actions through tools.

- **Snapshot:** 2026-11-23, based on commit `439a001` (branch `main`).
- **Scope:** the 23 action modules under `src/app`, every `src/app/api/**/route.ts`, the pages that load data, and the services in `src/services/*` and `src/agents/*` that hold the logic.
- **Out of scope:** the MCP server, personal access tokens and multi-user invitations. Another engineer committed them as `b2777c4` while this was written: `src/app/api/mcp/`, `src/lib/mcp/`, `src/services/api-tokens.ts`, `src/services/user-admin.ts`, the `ApiToken` / `UserInvite` models and their migration, plus edits to `src/auth.ts`, `src/lib/auth/session.ts` and `src/proxy.ts`. They are not documented here. In §3.1 the proxy rules quoted are the ones from `439a001`.
- **Counts:** 155 Server Actions in 22 action modules, and 12 route files with 13 method handlers. `src/app/(app)/engagement/[id]/import-actions.tsx` is a `"use client"` component file (`AnalyzeForm`, `DeleteImportButton`), not an action module: it calls two actions from `engagement/people/monitor-actions.ts`.

Paths in tables are relative to `src/app/(app)/` unless they start with `src/`.

---

## 0. Conventions every action shares

### 0.1 The action wrapper

Every action except the three in `src/app/(auth)/actions.ts` is written as `runAction(fn, opts)` (`src/lib/actions.ts`):

- **Session:** `requireUserForAction()` (`src/lib/auth/session.ts`) runs first. Without a session it returns `{ ok: false, error: { code: "UNAUTHORIZED" } }`. The service always receives `user.id`, never a client-supplied user id.
- **Result shape** (`ActionResult<T>` in `src/lib/errors.ts`):
  - success: `{ ok: true, data: T, message?: string }`;
  - failure: `{ ok: false, error: { code, message, fieldErrors? } }`.
- **Errors:** zod errors become `VALIDATION` with `fieldErrors` keyed by path. `AppError` codes pass through. The codes are `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `RATE_LIMITED`, `CONFIG_MISSING`, `PERMISSION_RESTRICTED`, `PROVIDER_ERROR`, `PROVIDER_UNAVAILABLE`, `AI_UNAVAILABLE`, `AI_INVALID_OUTPUT`, `AI_REFUSAL`, `APPROVAL_REQUIRED`, `POLICY_BLOCKED`, `UNSUPPORTED` and `INTERNAL`. Unknown errors become `INTERNAL` with a generic message.
- **Refresh:** `refresh()` from `next/cache` runs after success unless `{ refresh: false }`. This only works inside a Server Action request. An MCP route handler should therefore **call the services directly** and reuse `toActionError()` for error mapping, not call the action functions.
- **Client side:** `useServerAction` (`src/hooks/use-server-action.ts`) only tracks the pending state and shows toasts.

### 0.2 Ownership

Every service loads rows with `where: { id, userId, deletedAt: null }` (or an equivalent `findOwned` / `getX(userId, id)` helper) and throws `NOT_FOUND` for rows owned by someone else. "Ownership: scoped" in the entries below means exactly this. Most deletes are soft deletes (`deletedAt`).

### 0.3 AI calls (Anthropic Claude)

Every Claude call goes through `runPrompt(template, input, { userId, context? })` (`src/lib/ai/prompt-manager.ts`) → `generateStructured()` (`src/lib/ai/anthropic-client.ts`), which:

- runs `enforceBudget(userId)` first. That is the rate limit `ai:{userId}` (60 calls per hour) plus the monthly budget `UserSettings.monthlyAiBudgetUsd`, summed from `AIUsage.costUsd`. Either failure gives `RATE_LIMITED`.
- validates the output against the prompt's zod schema and retries once on schema failure;
- writes one `AIUsage` row per call (feature, model, `promptKey`, `promptVersion`, tokens, cost, status).

Many prompts also receive the owner's voice / story-bank block from `buildVoiceContext()` (`src/lib/ai/voice-context.ts`). The entries below name each call by its **prompt key** (the `key` in `src/prompts/*.ts`).

Post images use the `post-image` prompt (Claude writes the brief). When an OpenAI key is configured and the mode allows it, they also call OpenAI images through `generateOpenAIImage`. That call runs `enforceBudget` again and is recorded as an `AIUsage` row with `promptKey: "post-image-openai"`.

### 0.4 Policies (`src/services/policies.ts`)

`assertPolicyAllows(userId, action, { automated, workflowAllowsAutoPublish? })` reads the owner's `ActionPolicy` row and throws `POLICY_BLOCKED` when the action is not allowed. The rules (`evaluatePolicy`):

- `DISABLED` always blocks.
- `MANUAL_ONLY` blocks only when `automated: true`.
- `PUBLISH_POST` with `automated: true` needs mode `AUTOMATIC` **and** `workflowAllowsAutoPublish`.
- `PUBLISH_COMMENT` with `automated: true` always blocks.

| PolicyAction | Default | Allowed modes | Notes |
|---|---|---|---|
| GENERATE_CONTENT | AUTOMATIC | AUTOMATIC, MANUAL_ONLY, DISABLED | Checked by almost every Claude feature |
| HUMANIZE_CONTENT | AUTOMATIC | AUTOMATIC, MANUAL_ONLY, DISABLED | `proposeHumanization` |
| AUDIT_CONTENT | AUTOMATIC | AUTOMATIC, MANUAL_ONLY, DISABLED | `auditPost` |
| SAVE_DRAFT | AUTOMATIC | AUTOMATIC, MANUAL_ONLY | Defined, not asserted anywhere |
| GENERATE_PLAN | AUTOMATIC | AUTOMATIC, MANUAL_ONLY, DISABLED | `generatePlan` |
| REQUEST_APPROVAL | AUTOMATIC | AUTOMATIC, MANUAL_ONLY | Checked only when the actor is not USER |
| PUBLISH_POST | APPROVAL_REQUIRED | APPROVAL_REQUIRED, AUTOMATIC, DISABLED | External. Publishing and scheduling |
| PUBLISH_COMMENT | APPROVAL_REQUIRED | APPROVAL_REQUIRED, DISABLED | External. Never automated |
| SEND_DM | DISABLED | DISABLED (locked) | No supported API |
| SEND_INVITATION | DISABLED | DISABLED (locked) | Prohibited by design |
| LIKE_CONTENT | DISABLED | DISABLED (locked) | Not implemented by design |
| IMPORT_LEAD | MANUAL_ONLY | MANUAL_ONLY, APPROVAL_REQUIRED, AUTOMATIC | Any lead creation |
| GENERATE_ANALYTICS | AUTOMATIC | AUTOMATIC, MANUAL_ONLY, DISABLED | Lead summary, engagement analysis, content audit, reports |

**Important for MCP:** every Server Action calls its service with `automated` unset (false), because a human clicked. If an MCP tool reuses those calls unchanged, the owner's `MANUAL_ONLY` settings will **not** stop an agent. See §5.

### 0.5 Rate limits

All limits use `enforceRateLimit(key, limit, windowSeconds)` (`src/lib/rate-limit.ts`): a fixed window stored in the `RateLimitBucket` table, failing with `RATE_LIMITED`.

| Key | Limit | Where |
|---|---|---|
| `login:{sha256(email\|ip)}` | 10 / 15 min | `src/auth.ts` (credentials `authorize`) |
| `ai:{userId}` | 60 / hour | `enforceBudget` (every Claude call, OpenAI images) |
| `publish:{userId}` | 10 / 24 h | `publishPost` |
| `oauth:{userId}` | 10 / hour | `beginAuthorization` |
| `upload:{userId}` | 60 / hour | `POST /api/assets` |
| `fetch:{userId}` | 30 / hour | `fetchArticleForRepurpose`, `addJobFromUrl` |
| `jsearch:{userId}` | 30 / hour | `findJobs` |
| `apify:{userId}` | 10 / hour | `fetchEngagementViaApify` |
| `comment-publish:{userId}` | 20 / 24 h | `publishCommentViaApi` |
| `sandbox:{userId}` | 3 / 24 h | `publishSandboxTestPost` |
| `li-health:{userId}` | 20 / hour | `GET /api/integrations/linkedin/status?check=1` only (not the Server Action) |

`publishPost` also enforces `UserSettings.maxPublishesPerDay`: default 5, settable from 1 to 20, counted over `SUCCEEDED` attempts since 00:00 UTC.

### 0.6 Approval and version-hash rules (posts)

- **Content hash:** `computeContentHash({ content, hashtags, format, assetIds })`. Media and format are part of the approved content.
- **New versions** (`createVersion` in `src/services/posts.ts`):
  - Any new `PostVersion` sets `Post.currentVersionId`. This covers manual edits, the humanizer, regenerate, restore, image add/remove, uploads, format changes and asset removal.
  - It resets status to `DRAFT` from `PENDING_APPROVAL`, `APPROVED`, `SCHEDULED`, `REJECTED` and `FAILED`.
  - It **invalidates** every PENDING/APPROVED `Approval` of other versions (audit `approval.invalidated`) and **cancels** every PENDING `PUBLISH_POST` `ScheduledJob` (audit `schedule.cancelled`).
  - A `MANUAL_EDIT` with an unchanged hash is a no-op (`changed: false`).
  - Posts in `PUBLISHING`/`PUBLISHED` cannot change (`CONFLICT`). Duplicate the post instead.
- **Placeholders:** `requestApproval` refuses content that still contains `{{...}}` placeholders (`VALIDATION`: "Fill in the missing facts first").
- **Approve:** `approve(userId, approvalId, { expectedVersionId })`:
  - It locks the approval and post rows.
  - It invalidates the approval when the post's current version or the hash changed.
  - It refuses (`CONFLICT`) when `expectedVersionId` is not the version awaiting approval, so the agent or human must have seen that exact version.
- **Publish:** `publishPreflight` checks connection, the `w_member_social` scope plus ownership confirmation, a valid approval for the current version, hash equality, the policy, and idempotency (no SUCCEEDED/UNKNOWN or fresh IN_PROGRESS attempt for that version). `publishPost` then claims the post (`APPROVED|SCHEDULED|FAILED → PUBLISHING`) atomically, so a version is never published twice.
- **Comments** use the same idea with `commentContentHash({ text, postUrn, parentCommentUrn })` and `Approval.action = PUBLISH_COMMENT` (`src/services/comments.ts`).

### 0.7 Audit and notifications

- `audit()` (`src/lib/audit.ts`) appends an `AuditLog` row with redacted metadata. "Audit" below lists the `action` strings written.
- `notify()` (`src/services/notifications.ts`) writes a `Notification`.

### 0.8 Shared enums used in inputs

- `Lang` = `EN | FR | AR | DARIJA`.
- `Category` = `EDUCATIONAL | STORYTELLING | PERSONAL_BRAND | PROFESSIONAL_OPINION | INDUSTRY_INSIGHT | CASE_STUDY | QUESTION | LEAD_GENERATION | PROMOTIONAL | PROOF | OTHER`.
- `Length` = `SHORT | MEDIUM | LONG`.
- `Format` = `TEXT | IMAGE | VIDEO | DOCUMENT`.
- `id` = string, 1–64 characters (usually trimmed).
- `day` = `""` or `YYYY-MM-DD`. Where a date is converted, it is stored as 12:00 UTC.

### 0.9 Risk levels and tags

Each action gets one of three risk levels:

- **low:** read only.
- **medium:** writes drafts or data.
- **high:** a LinkedIn-visible action, publishing, or anything that costs money.

Because every Claude call is billed, most generation actions are **high** even though nothing reaches LinkedIn. A tag gives the reason:

| Tag | Meaning |
|---|---|
| `LI` | Visible on LinkedIn, or directly enables a publication |
| `$AI` | Claude tokens (budget-gated) |
| `$IMG` | OpenAI image |
| `$API` | Paid third-party API (JSearch via RapidAPI, Apify) |
| `HITL` | Must stay a human decision. See §5 |

The "R/W" column says whether the action writes domain data. Every Claude call also writes `AIUsage`, and most actions write `AuditLog`.

---

## 1. Summary table

UI labels come from the client components. "(unreachable)" means the component is only rendered behind a page that redirects (`/approvals`, `/studio`, `/overview` → `/content`).

### 1.1 Content (posts, editor, approvals, publishing, carousels, repurpose, planner)

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| CNT-01 | generateContentAction | content/actions.ts | /content → "Generate post" | `generateContentPost` | content_generate_post | W | high $AI |
| CNT-02 | generateImageAction | content/actions.ts | /content → post "⋯" → "Add a template image" / "Add an AI image" (also auto after Generate when "With an image" is on) | `generatePostImage` | content_generate_post_image | W | high $AI $IMG |
| CNT-03 | removeImageAction | content/actions.ts | /content → "⋯" → "Remove the image" | `removePostImage` | content_remove_post_image | W | medium |
| CNT-04 | approveNowAction | content/actions.ts | /content post card, /studio/posts/[id] → "Approve" | `approveNow` → `requestApproval` + `approve` | content_approve_now | W | medium HITL |
| CNT-05 | setAutoPublishAction | content/actions.ts | /content header → switch "Auto Publish: ON/OFF" | `setAutoPublish` (content) | content_set_auto_publish | W | high LI HITL |
| CNT-06 | updateDailySettingsAction | content/actions.ts | /content header → "Daily posts" dialog → "Save" | `updateDailySettings` | content_update_daily_settings | W | medium HITL |
| CNT-07 | archiveContentAction | content/actions.ts | /content → "⋯" → "Delete" (confirm) | `archivePost` | content_archive_post | W | medium |
| CNT-08 | generateDraftAction | studio/actions.ts | (unreachable) "Generate draft" | `generatePostDraft` | studio_generate_draft | W | high $AI |
| CNT-09 | generateAnglesAction | studio/actions.ts | (unreachable) "Explore angles" | `generateAngles` | studio_generate_angles | R | high $AI |
| CNT-10 | createManualPostAction | studio/actions.ts | /content → "Write it myself" → "Save draft" | `createPost` | content_create_manual_post | W | medium |
| CNT-11 | extractHookAction | studio/hooks/actions.ts | /studio/hooks → "Extract hook and template" | `extractHook` | hooks_extract | W | high $AI |
| CNT-12 | deleteHookTemplateAction | studio/hooks/actions.ts | /studio/hooks → "Delete" (dialog) | `deleteHookTemplate` | hooks_delete_template | W | medium |
| CNT-13 | updateHookTemplateAction | studio/hooks/actions.ts | /studio/hooks → "Edit" → "Save template" | `updateHookTemplateText` | hooks_update_template | W | medium |
| CNT-14 | saveVersionAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → "Save new version" | `createVersion` | post_save_version | W | medium |
| CNT-15 | updateMetaAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → "Save details" | `updatePostMeta` | post_update_meta | W | medium |
| CNT-16 | proposeHumanizeAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → Humanize → "Run humanizer" | `proposeHumanization` | post_propose_humanization | R | low (high $AI if `aiRewrite`) |
| CNT-17 | applyHumanizeAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → "Apply accepted changes" | `applyHumanized` | post_apply_humanization | W | medium |
| CNT-18 | auditAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → Audit → "Run audit" / "Re-run audit" | `auditPost` | post_audit | W | high $AI |
| CNT-19 | requestApprovalAction | studio/posts/[id]/actions.ts | no caller in the UI | `requestApproval` | post_request_approval | W | medium |
| CNT-20 | duplicateAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → "More" → "Duplicate" | `duplicatePost` | post_duplicate | W | medium |
| CNT-21 | restoreVersionAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → History → "Restore as new version" | `restoreVersion` | post_restore_version | W | medium |
| CNT-22 | archiveAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → "More" → "Archive" | `archivePost` | post_archive | W | medium |
| CNT-23 | setFormatAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → Media → "Post format" select (auto on change) | `setPostFormat` | post_set_format | W | medium |
| CNT-24 | deleteAssetAction | studio/posts/[id]/actions.ts | /studio/posts/[id] → Media → trash "Remove file" (dialog) | `deletePostAsset` | post_delete_asset | W | medium |
| CNT-25 | approveAction | approvals/actions.ts | (unreachable) "Approve" | `approve` + `emitWorkflowEvent` | approval_approve | W | medium HITL |
| CNT-26 | rejectAction | approvals/actions.ts | (unreachable) "Reject" | `reject` | approval_reject | W | medium HITL |
| CNT-27 | withdrawAction | approvals/actions.ts | (unreachable) "Save as draft" | `withdrawApproval` | approval_withdraw | W | medium |
| CNT-28 | regenerateAction | approvals/actions.ts | /content → "⋯" → "Rewrite the text" | `regeneratePost` | post_regenerate | W | high $AI |
| CNT-29 | scheduleAction | approvals/actions.ts | /content, /publishing → "Schedule" → "Schedule this approved version" | `schedulePost` | post_schedule | W | high LI HITL |
| CNT-30 | preflightAction | approvals/actions.ts | /content, /publishing → auto when the "Publish now" dialog opens | `publishPreflight` | post_publish_preflight | R | low |
| CNT-31 | publishNowAction | approvals/actions.ts | /content, /publishing → "Publish now" → "Yes, publish now" | `publishPost` | post_publish_now | W | high LI HITL |
| CNT-32 | cancelScheduleAction | publishing/actions.ts | /content → "Unschedule"; /publishing → "Cancel" | `cancelScheduledPost` | post_cancel_schedule | W | medium |
| CNT-33 | resolveUnknownAction | publishing/actions.ts | /publishing → "It was published" / "It was not published" | `resolveUnknownAttempt` | publishing_resolve_unknown | W | medium HITL |
| CNT-34 | processDueJobsAction | publishing/actions.ts | /publishing → "Process due jobs now" | `dispatchDueJobs` | (do not expose) | W | high LI $AI |
| CNT-35 | createCarouselAction | carousels/actions.ts | /carousels → "Check the idea and draft the slides" / "Build a carousel anyway" | `generateCarousel` | carousel_create | W | high $AI |
| CNT-36 | saveCarouselAction | carousels/actions.ts | /carousels/[id] → "Save" | `saveCarousel` | carousel_save | W | medium |
| CNT-37 | approveCarouselCopyAction | carousels/actions.ts | /carousels/[id] → "Approve copy" | `approveCarouselCopy` | carousel_approve_copy | W | medium HITL |
| CNT-38 | prepareCarouselAction | carousels/actions.ts | /carousels/[id] → "Prepare for publishing" | `prepareCarouselForPublishing` | carousel_prepare_for_publishing | W | medium |
| CNT-39 | deleteCarouselAction | carousels/actions.ts | /carousels → trash "Delete {title}" (dialog) | `deleteCarousel` | carousel_delete | W | medium |
| CNT-40 | fetchArticleAction | repurpose/actions.ts | /repurpose → "Fetch" | `fetchArticleForRepurpose` | repurpose_fetch_article | R | low |
| CNT-41 | analyzeSourceAction | repurpose/actions.ts | /repurpose → "Extract and plan the week" | `analyzeRepurposeSource` | repurpose_analyze_source | W | high $AI |
| CNT-42 | draftIdeaAction | repurpose/actions.ts | /repurpose → "Draft this one" | `draftRepurposedPost` | repurpose_draft_idea | W | high $AI |
| CNT-43 | deleteSessionAction | repurpose/actions.ts | /repurpose → "Delete this session" (dialog) | `deleteRepurposeSession` | repurpose_delete_session | W | medium |
| CNT-44 | generatePlanAction | planner/actions.ts | /planner → "Generate plan" | `generatePlan` | planner_generate_plan | W | high $AI |
| CNT-45 | archivePlanAction | planner/actions.ts | /planner → "Archive" | `archivePlan` | planner_archive_plan | W | medium |
| CNT-46 | draftSlotAction | planner/actions.ts | /planner → "Draft"; /calendar → "Draft post" | `draftCalendarItem` | calendar_draft_slot | W | high $AI |
| CNT-47 | moveSlotAction | planner/actions.ts | /calendar → drag and drop | `updateCalendarItem` | calendar_move_slot | W | medium |
| CNT-48 | updateSlotAction | planner/actions.ts | /calendar → slot → "Edit slot" → "Save" | `updateCalendarItem` | calendar_update_slot | W | medium |
| CNT-49 | createSlotAction | planner/actions.ts | /calendar → "+" (Add slot) → "Save" | `createCalendarItem` | calendar_create_slot | W | medium |
| CNT-50 | deleteSlotAction | planner/actions.ts | /planner → trash "Remove slot"; /calendar → "Delete" | `deleteCalendarItem` | calendar_delete_slot | W | medium |
| CNT-51 | generateIdeasAction | planner/actions.ts | /planner → "Generate ideas" | `generateIdeas` | ideas_generate | W | high $AI |
| CNT-52 | updateIdeaStatusAction | planner/actions.ts | /planner → "Discard" | direct `db.contentIdea.update` | ideas_set_status | W | medium |
| CNT-53 | updateWeeklyNewsAction | content/actions.ts | /content → "Weekly tech news" dialog → "Save" | `updateWeeklyNewsSettings` | update_weekly_news | W | medium HITL |
| CNT-54 | generateWeeklyNewsNowAction | content/actions.ts | /content → "Weekly tech news" dialog → "Write this week's post now" | `generateWeeklyNewsNow` | generate_weekly_news | W | high $AI |

### 1.2 Jobs

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| JOB-01 | analyzeCvAction | jobs/actions.ts | /jobs/cv → "Analyze my CV" | `analyzeCv` | jobs_analyze_cv | W | high $AI |
| JOB-02 | saveTargetsAction | jobs/actions.ts | /jobs/cv → "Save targets" | `saveCareerTargets` | jobs_save_targets | W | medium |
| JOB-03 | findJobsAction | jobs/actions.ts | /jobs → "Find jobs" | `findJobs` (+ `scoreJobs`) | jobs_search | W | high $API $AI |
| JOB-04 | addJobFromTextAction | jobs/actions.ts | /jobs → "Add a job" → "Paste the ad" → "Add this job" | `addJobFromText` | jobs_add_from_text | W | high $AI |
| JOB-05 | addJobFromUrlAction | jobs/actions.ts | /jobs → "Add a job" → "From a link" → "Add this job" | `addJobFromUrl` | jobs_add_from_url | W | high $AI |
| JOB-06 | scoreUnscoredJobsAction | jobs/actions.ts | /jobs → "Score {N} unscored job(s)" | `scoreUnscoredJobs` | jobs_score_unscored | W | high $AI |
| JOB-07 | scoreJobAction | jobs/actions.ts | /jobs/[id] → "Score this job" / "Score again" | `scoreJobs` | jobs_score_job | W | high $AI |
| JOB-08 | setJobStageAction | jobs/actions.ts | /jobs → "Save" / "Dismiss" / stage select; /jobs/[id] → stage buttons | `setJobStage` | jobs_set_stage | W | medium |
| JOB-09 | updateJobTrackingAction | jobs/actions.ts | /jobs/[id] → "Save notes" | `updateJobTracking` | jobs_update_tracking | W | medium |
| JOB-10 | deleteJobAction | jobs/actions.ts | /jobs/[id] → "Delete this job" (dialog) | `deleteJob` | jobs_delete | W | medium |
| JOB-11 | writeTailoredCvAction | jobs/actions.ts | /jobs/[id] → "Tailor my CV" / "Write again" | `writeTailoredCv` | jobs_write_tailored_cv | W | high $AI |
| JOB-12 | writeCoverLetterAction | jobs/actions.ts | /jobs/[id] → "Write cover letter" / "Write again" | `writeCoverLetter` | jobs_write_cover_letter | W | high $AI |
| JOB-13 | prepareInterviewAction | jobs/actions.ts | /jobs/[id] → "Prepare interview" / "Prepare again" | `prepareInterview` | jobs_prepare_interview | W | high $AI |
| JOB-14 | saveJobDocumentAction | jobs/actions.ts | /jobs/[id] → "Save edits" | `saveJobDocument` | jobs_save_document | W | medium |
| JOB-15 | uploadCvPhotoAction | jobs/actions.ts | /jobs/cv → PDF CV card → "Add a photo" / "Replace photo" (JPEG/PNG ≤ 2 MB, magic bytes checked) | `setCvPhoto` | (not exposed) | W | low |
| JOB-16 | removeCvPhotoAction | jobs/actions.ts | /jobs/cv → PDF CV card → "Remove" | `removeCvPhoto` | (not exposed) | W | low |

### 1.3 Engagement (comments, replies, inbox, DMs, people, engagement monitor)

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| ENG-01 | draftCommentAction | engagement/actions.ts | /engagement → "One post" → "Suggest comments" | `draftComment` | comments_draft | W | high $AI |
| ENG-02 | draftCommentBatchAction | engagement/actions.ts | /engagement → "Several posts at once" → "Draft one comment per post" | `draftCommentBatch` | comments_draft_batch | W | high $AI |
| ENG-03 | draftFollowUpAction | engagement/actions.ts | /engagement → "Someone replied? Draft a follow-up" → "Draft follow-up" | `draftFollowUpComment` | comments_draft_follow_up | W | high $AI |
| ENG-04 | selectCommentOptionAction | engagement/actions.ts | /engagement → "Use this" | `selectCommentOption` | comments_select_option | W | medium |
| ENG-05 | editCommentAction | engagement/actions.ts | /engagement → "Save edit" | `editCommentText` → `saveCommentEdit` | comments_edit | W | medium |
| ENG-06 | markCommentPostedAction | engagement/actions.ts | /engagement → "I posted it" | `markCommentPostedManually` | comments_mark_posted | W | medium HITL |
| ENG-07 | discardCommentAction | engagement/actions.ts | /engagement → "Discard" | `discardCommentDraft` | comments_discard | W | medium |
| ENG-08 | requestCommentApprovalAction | engagement/actions.ts | /engagement → "Request approval to publish via API" | `requestCommentApproval` | comments_request_publish_approval | W | medium |
| ENG-09 | approveCommentAction | engagement/actions.ts | /engagement → "Approve this exact text" | `approveCommentPublication` | comments_approve_publication | W | medium HITL |
| ENG-10 | publishCommentAction | engagement/actions.ts | /engagement → "Publish via LinkedIn API" → "Publish" (dialog) | `publishCommentViaApi` | comments_publish | W | high LI HITL |
| ENG-11 | triageRepliesAction | engagement/actions.ts | /engagement/replies → "Sort {N} comment(s) and suggest replies" | `triageReplies` | replies_triage | W | high $AI |
| ENG-12 | selectReplyAction | engagement/actions.ts | /engagement/replies → "Use this" | `selectReplySuggestion` | replies_select | W | medium |
| ENG-13 | editReplyAction | engagement/actions.ts | /engagement/replies → "Save edit" | `saveReplyEdit` | replies_edit | W | medium |
| ENG-14 | markReplyPostedAction | engagement/actions.ts | /engagement/replies → "Mark as replied manually" | `markReplyPostedManually` | replies_mark_replied | W | medium HITL |
| ENG-15 | discardReplyAction | engagement/actions.ts | /engagement/replies → "Skip" / "Dismiss" | `discardReplyDraft` | replies_discard | W | medium |
| ENG-16 | createLeadFromReplyAction | engagement/actions.ts | /engagement/replies → "Save to People" | `createLeadFromReply` | replies_create_lead | W | medium |
| ENG-17 | triageInboxAction | engagement/messages/actions.ts | /engagement/messages → "Sort {N} conversation(s)" | `triageInbox` | inbox_triage | W | high $AI |
| ENG-18 | retryInboxTriageAction | engagement/messages/actions.ts | /engagement/messages → "Retry triage ({n} not triaged)" | `retryInboxTriage` | inbox_retry_triage | W | high $AI |
| ENG-19 | setConversationStatusAction | engagement/messages/actions.ts | /engagement/messages → "Mark replied" / "Archive" / "Reopen" | `setConversationStatus` | inbox_set_conversation_status | W | medium |
| ENG-20 | archiveSpamAction | engagement/messages/actions.ts | /engagement/messages → "Archive all spam ({n})" | `archiveSpam` | inbox_archive_spam | W | medium |
| ENG-21 | saveSuggestedReplyAction | engagement/messages/actions.ts | /engagement/messages → "Save edit" | `saveSuggestedReply` | inbox_save_reply | W | medium |
| ENG-22 | createLeadFromConversationAction | engagement/messages/actions.ts | /engagement/messages → "Save to People" | `createLeadFromConversation` | inbox_create_lead | W | medium |
| ENG-23 | deleteConversationAction | engagement/messages/actions.ts | /engagement/messages → trash "Remove conversation" | `deleteConversation` | inbox_delete_conversation | W | medium |
| ENG-24 | draftDmAction | engagement/messages/actions.ts | /engagement/messages?tab=dm → "Write connection note" | `draftDirectMessage` | dm_draft | W | high $AI |
| ENG-25 | editMessageAction | engagement/messages/actions.ts | /engagement/messages?tab=dm → "Save edit" | `editMessageDraft` → `updateMessageField` | dm_edit | W | medium |
| ENG-26 | markMessageSentAction | engagement/messages/actions.ts | /engagement/messages?tab=dm → "I sent these myself" | `markMessageSent` | dm_mark_sent | W | medium HITL |
| ENG-27 | discardMessageAction | engagement/messages/actions.ts | /engagement/messages?tab=dm → "Discard" | `discardMessageDraft` | dm_discard | W | medium |
| ENG-28 | createLeadAction | engagement/people/actions.ts | /engagement/people → "Add a person" → "Add person" | `createLeadManually` | people_create | W | medium |
| ENG-29 | updateLeadAction | engagement/people/actions.ts | /engagement/people(/[id]) → "Edit" → "Save changes" | `updateLead` | people_update | W | medium |
| ENG-30 | setLeadStatusAction | engagement/people/actions.ts | /engagement/people/[id] → "Status" select (auto) | `setLeadStatus` | people_set_status | W | medium |
| ENG-31 | deleteLeadAction | engagement/people/actions.ts | /engagement/people(/[id]) → trash "Remove {name}" (dialog) | `deleteLead` | people_delete | W | medium |
| ENG-32 | logInteractionAction | engagement/people/actions.ts | /engagement/people/[id] → "Log interaction" | `logLeadInteraction` | people_log_interaction | W | medium |
| ENG-33 | previewLeadImportAction | engagement/people/actions.ts | /engagement/people → "Import CSV" → "Validate" | `previewLeadsImport` | people_preview_csv_import | R | low |
| ENG-34 | importLeadsAction | engagement/people/actions.ts | /engagement/people → "Import {N} people" | `importLeadsCsv` | people_import_csv | W | medium |
| ENG-35 | createTagAction | engagement/people/actions.ts | /engagement/people → "Tags" → "Add tag" | `createLeadTag` | tags_create | W | medium |
| ENG-36 | updateTagAction | engagement/people/actions.ts | /engagement/people → tag rename (blur) / colour (change) | `updateLeadTag` | tags_update | W | medium |
| ENG-37 | deleteTagAction | engagement/people/actions.ts | /engagement/people → trash "Delete {tag}" (confirm) | `deleteLeadTag` | tags_delete | W | medium |
| ENG-38 | summarizeLeadAction | engagement/people/actions.ts | /engagement/people/[id] → "Summarize with AI" / "Refresh summary" | `summarizeLead` | people_summarize | W | high $AI |
| ENG-39 | createEngagementImportAction | engagement/people/monitor-actions.ts | /engagement/people (Who engaged) → "Save and review" | `createEngagementImport` | engagement_import_paste | W | medium |
| ENG-40 | analyzeEngagementAction | engagement/people/monitor-actions.ts | /engagement/[id] → "Group {N} people by fit" / "Group them again" | `analyzeEngagementImport` | engagement_analyze | W | high $AI |
| ENG-41 | addEngagerToCrmAction | engagement/people/monitor-actions.ts | /engagement/[id] → "Save to People" | `addEngagerToCrm` | engagement_add_to_people | W | medium |
| ENG-42 | deleteEngagementImportAction | engagement/people/monitor-actions.ts | /engagement/[id] → "Delete import" (confirm) | `deleteEngagementImport` | engagement_delete_import | W | medium |
| ENG-43 | checkThreadAction | engagement/people/monitor-actions.ts | /engagement/people?tab=threads → "Check thread" | `checkThread` | engagement_check_thread | W | medium (high $AI when a follow-up is drafted) |
| ENG-44 | fetchViaApifyAction | engagement/people/monitor-actions.ts | /engagement/people?tab=apify → "Fetch via Apify" | `fetchEngagementViaApify` | engagement_fetch_apify | W | high $API |

### 1.4 Profile (profile, voice, career facts)

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| PRF-01 | saveProfileAction | profile/actions.ts | /profile → "Save without analyzing" (also auto before scoring) | `saveProfile` | profile_save | W | medium |
| PRF-02 | scoreProfileAction | profile/actions.ts | /profile → "Analyze My Profile" | `optimizeProfile` | profile_score | W | high $AI |
| PRF-03 | readProfilePdfAction | profile/actions.ts | /profile → "Upload LinkedIn PDF" (auto after upload) | `readProfilePdf` | profile_read_pdf | R | high $AI |
| PRF-04 | acceptProfileSectionAction | profile/actions.ts | /profile → "Accept into my stored profile" | `acceptProfileSection` | profile_accept_section | W | medium |
| PRF-05 | generateVoiceAction | settings/actions.ts | /profile/voice → "Write my voice.md from these" / "Regenerate voice.md" | `generateVoiceProfile` | voice_generate | W | high $AI |
| PRF-06 | saveVoiceAction | settings/actions.ts | /profile/voice → "Save voice profile" | `saveVoiceProfile` | voice_save | W | medium |
| PRF-07 | saveStoryAction | settings/actions.ts | /profile/facts → "Save fact" | `saveStory` | facts_save | W | medium |
| PRF-08 | deleteStoryAction | settings/actions.ts | /profile/facts → trash "Delete this fact" | `deleteStory` | facts_delete | W | medium |
| PRF-09 | nextQuestionAction | settings/actions.ts | /profile/facts → "Start interview" / "Next question" | `nextInterviewQuestion` | facts_next_interview_question | R | high $AI |
| PRF-10 | captureAnswerAction | settings/actions.ts | /profile/facts → "Save answer" | `captureInterviewAnswer` | facts_capture_answer | W | high $AI |

### 1.5 Settings and integrations

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| SET-01 | updateSettingsAction | settings/actions.ts | /settings → "Save preferences" | `updateSettings` | settings_update | W | medium HITL |
| SET-02 | changePasswordAction | settings/actions.ts | /settings → "Update password" | `changePassword` | (do not expose) | W | medium HITL |
| SET-03 | setPolicyAction | settings/actions.ts | /settings/policies → per-row mode select (auto) | `setPolicyMode` | (do not expose) | W | high HITL |
| SET-04 | generateAdvocacyAction | settings/actions.ts | /settings/advocacy → "Generate plan" | `generateAdvocacyPlan` | advocacy_generate_plan | W | high $AI |
| SET-05 | confirmOwnershipAction | integrations/actions.ts | /integrations → "Yes, this is my personal profile" | `confirmOwnership` | (do not expose) | W | high LI HITL |
| SET-06 | linkedinHealthCheckAction | integrations/actions.ts | /integrations → "Check connection" | `runHealthCheck` | linkedin_health_check | W | medium |
| SET-07 | disconnectLinkedInAction | integrations/actions.ts | /integrations → "Disconnect" (dialog) | `disconnect` | (do not expose) | W | medium HITL |
| SET-08 | checkAnthropicAction | integrations/actions.ts | /integrations → "Check API key" | `checkAnthropic` | integrations_check_anthropic | W | medium |
| SET-09 | sandboxTestPostAction | integrations/actions.ts | /integrations → "Publish a test post…" → typed "PUBLISH TEST POST" | `publishSandboxTestPost` | (do not expose) | W | high LI HITL |
| SET-10 | deleteSandboxTestPostAction | integrations/actions.ts | /integrations → "Delete the test post" | `deleteSandboxTestPost` | (do not expose) | W | high LI HITL |
| SET-11 | recordApifyReviewAction | engagement/people/apify-actions.ts | /integrations, /engagement/people?tab=apify → "Save compliance review" / "Withdraw review" | `recordApifyComplianceReview` | (do not expose) | W | medium HITL |
| SET-12 | setApifyEnabledAction | engagement/people/apify-actions.ts | same → switch "Enable Apify fetches" (auto) | `setApifyEnabled` | (do not expose) | W | medium HITL |
| SET-13 | markAllReadAction | overview/actions.ts | (unreachable) "Mark all read" | `markNotificationsRead` | notifications_mark_read | W | medium |
| SET-14 | saveCredentialsAction | settings/keys/actions.ts | /settings/keys → "Save for everyone" / "Save for me" | `saveCredential` (workspace scope: owner/admin only) | (never exposed) | W | high HITL |
| SET-15 | removeCredentialAction | settings/keys/actions.ts | /settings/keys → "Remove" (dialog) | `removeCredential` | (never exposed) | W | high HITL |
| SET-16 | testCredentialAction | settings/keys/actions.ts | /settings/keys → "Check the key" (Claude, OpenAI, Apify; free read-only call) | `testProviderKey` | (never exposed) | R | low |
| SET-17 | makePrivateAction | settings/keys/actions.ts | /settings/keys → "For everyone" view → "Make it private (only me)" (dialog) | `makeProviderPrivate` (owner/admin only) | (never exposed) | W | high HITL |

### 1.6 Analytics

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| ANA-01 | recordMetricsAction | analytics/actions.ts | /analytics/metrics → "Enter metrics" → "Save snapshot" | `recordMetricSnapshot` | metrics_record_snapshot | W | medium |
| ANA-02 | deleteSnapshotAction | analytics/actions.ts | no caller in the UI | `deleteMetricSnapshot` | metrics_delete_snapshot | W | medium |
| ANA-03 | createImportedPostAction | analytics/actions.ts | /analytics/metrics → "Add a past post" → "Add post" | `createImportedPost` | imported_posts_create | W | medium |
| ANA-04 | updateImportedPostAction | analytics/actions.ts | /analytics/metrics → "Edit" → "Save" | `updateImportedPost` | imported_posts_update | W | medium |
| ANA-05 | deleteImportedPostAction | analytics/actions.ts | /analytics/metrics → trash "Remove this past post" (confirm) | `deleteImportedPost` | imported_posts_delete | W | medium |
| ANA-06 | previewMetricsCsvAction | analytics/actions.ts | /analytics/metrics → "Validate" | `parsePostAnalyticsCsv` | metrics_preview_csv | R | low |
| ANA-07 | importMetricsCsvAction | analytics/actions.ts | /analytics/metrics → "Import {N} posts" | `importPostAnalyticsCsv` | metrics_import_csv | W | medium |
| ANA-08 | runContentAuditAction | analytics/actions.ts | /analytics/audit → "Run content audit" / "Run a new audit" | `runContentAudit` | analytics_run_content_audit | W | high $AI |
| ANA-09 | generateReportAction | analytics/actions.ts | /analytics/reports → "Weekly report now" / "Monthly report now" | `generateReportNow` | analytics_generate_report | W | medium |

### 1.7 Automations

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| AUT-01 | createFromTemplateAction | automations/actions.ts | /automations → "Use template" | `createFromTemplate` | workflows_create_from_template | W | medium |
| AUT-02 | createBlankAction | automations/actions.ts | /automations → "Blank workflow" | `createWorkflow` | workflows_create_blank | W | medium |
| AUT-03 | saveWorkflowAction | automations/actions.ts | /automations/[id] → "Save" | `updateWorkflow` | workflows_save | W | medium HITL |
| AUT-04 | setEnabledAction | automations/actions.ts | /automations/[id] → switch "Enabled" (auto) | `setWorkflowEnabled` | workflows_set_enabled | W | medium HITL |
| AUT-05 | setPausedAction | automations/actions.ts | /automations/[id] → "Pause" / "Resume" | `setWorkflowPaused` | workflows_set_paused | W | medium |
| AUT-06 | setAutoPublishAction | automations/actions.ts | /automations/[id] → "Enable automatic publishing…" + typed "ENABLE AUTO-PUBLISH" / "Disable automatic publishing" | `setAutoPublish` (workflows) | (do not expose) | W | high LI HITL |
| AUT-07 | deleteWorkflowAction | automations/actions.ts | /automations/[id] → trash "Delete workflow" | `deleteWorkflow` | workflows_delete | W | medium |
| AUT-08 | runNowAction | automations/actions.ts | /automations/[id] → "Run now" | `startExecution` + `processExecution` | workflows_run_now | W | high $AI (LI if the workflow publishes) |
| AUT-09 | cancelExecutionAction | automations/actions.ts | /automations/[id] → "Cancel" | `cancelExecution` | workflows_cancel_execution | W | medium |
| AUT-10 | retryExecutionAction | automations/actions.ts | /automations/[id] → "Retry" | `retryExecution` + `processExecution` | workflows_retry_execution | W | high $AI (LI if the workflow publishes) |

### 1.8 Auth

| ID | Action | File | UI: route → label | Main service(s) | MCP tool | R/W | Risk |
|---|---|---|---|---|---|---|---|
| AUTH-01 | loginAction | src/app/(auth)/actions.ts | /login → "Sign in" | Auth.js `signIn("credentials")` | (do not expose) | W | medium HITL |
| AUTH-02 | signOutAction | src/app/(auth)/actions.ts | every app page → account menu → "Sign out" | Auth.js `signOut` | (do not expose) | W | low |
| AUTH-03 | setupOwnerAction | src/app/(auth)/actions.ts | /setup → "Create owner account" | `createOwnerAccount` + `signIn` | (do not expose) | W | high HITL |

**Totals:** 52 Content, 14 Jobs, 44 Engagement, 10 Profile, 13 Settings/Integrations, 9 Analytics, 10 Automations and 3 Auth, for **155** in all.

---

## 2. Detailed entries

Every entry uses the same layout:

- **UI:** route → label (component).
- **Action:** export name and file.
- **Service:** the function(s) called, with their files.
- **Input:** fields, with zod limits.
- **Returns:** the `data` of a successful `ActionResult`.
- **Side effects:** DB models written, audit entries, notifications, external calls.
- **Gates:** policies, approval or hash rules, rate limits, budget, ownership.
- **MCP:** suggested tool name · read/write · risk.

"Ownership: scoped" is explained in §0.2, and "AI gate" in §0.3: it means `enforceBudget` (60/h plus the monthly budget) and one `AIUsage` row per call.

### 2.1 Content

#### CNT-01 · `generateContentAction`
- **UI:** `/content` → "Generate post" (`content/generate-box.tsx`). The page then pushes to `/content?filter=review#post-{id}`. When the "With an image" switch is on, CNT-02 runs right after.
- **Action:** `src/app/(app)/content/actions.ts`.
- **Service:** `generateContentPost` (`src/services/content.ts`) → `generatePostDraft` (`src/agents/content-agent.ts`) → `createPost` (`src/services/posts.ts`).
- **Input:** all optional:
  - `idea` string, trimmed, ≤ 4000;
  - `language` Lang (default `UserSettings.defaultLanguage`);
  - `length` Length (default MEDIUM);
  - `category` string ≤ 40;
  - `tone` string, trimmed, ≤ 80;
  - `hookFormulaId` int 1–21 | null.
- **Returns:** `{ postId, title, source, needsInput }`.
  - `source` = "your idea", "calendar", "idea bank" or "your topics" (also "your positions").
  - `needsInput` = number of `{{placeholders}}` Claude could not fill.
- **Side effects:**
  - Claude `post-writer`, then the deterministic humanizer.
  - `Post` (origin `AI_GENERATED`) and `PostVersion` (source `AI_GENERATION`, humanizer/detector reports, `aiMetadata.brief`).
  - Audit `post.created`.
  - When the topic was auto-picked: links the `ContentCalendarItem` (→ `DRAFTED`) or marks the `ContentIdea` `DRAFTED`.
- **Gates:**
  - Policy `GENERATE_CONTENT`; AI gate; voice context.
  - An idea shorter than 5 characters triggers `pickTopic()`: a planned slot within −12 h…+3 days, else the oldest NEW idea (not from repurpose), else `contentTopics`, else a voice position. If none exists, `VALIDATION`.
  - Content ≤ 3000 characters.
- **MCP:** `content_generate_post` · write · high `$AI`.

#### CNT-02 · `generateImageAction`
- **UI:** `/content` → post "⋯" → "Add a template image" / "New template image", or "Add an AI image" / "New AI image" (`content/post-card.tsx`). It also runs automatically from `generate-box.tsx`.
- **Action:** `content/actions.ts`.
- **Service:** `generatePostImage(ctx, postId, mode)` (`src/services/post-images.ts`).
- **Input:**
  - `postId` id;
  - `mode` `auto | template | ai`.
- **Returns:** `{ assetId, kind: "template" | "ai", template, note }`. `note` explains a fallback.
- **Side effects:**
  - Claude `post-image` writes the image brief.
  - If `features.openaiImages()` is true and (`mode = ai`, or `auto` with an "ai" brief): OpenAI image generation, recorded as `AIUsage` (`promptKey: "post-image-openai"`). Otherwise, or when OpenAI fails, a template PNG is rendered locally (`renderTemplateImage`).
  - Earlier IMAGE `PostAsset`s are soft-deleted; a new `PostAsset` is saved (storage).
  - `Post.format` becomes `IMAGE`.
  - `recordMediaChange` creates a **new version**, which invalidates approvals and cancels schedules.
  - Audit `post.image_generated`.
- **Gates:**
  - Ownership scoped; AI gate (and a second `enforceBudget` before OpenAI).
  - `CONFLICT` if the post is PUBLISHING/PUBLISHED or has format VIDEO/DOCUMENT.
- **MCP:** `content_generate_post_image` · write · high `$AI $IMG`.

#### CNT-03 · `removeImageAction`
- **UI:** `/content` → "⋯" → "Remove the image".
- **Action:** `content/actions.ts`.
- **Service:** `removePostImage(userId, postId)` (`src/services/post-images.ts`).
- **Input:** `postId` id.
- **Returns:** the number of image assets removed. The toast says "Image removed."
- **Side effects:** IMAGE `PostAsset`s are soft-deleted; an IMAGE post becomes format `TEXT`; a new version via `recordMediaChange` (approvals invalidated).
- **Gates:** ownership scoped; `CONFLICT` if PUBLISHING/PUBLISHED.
- **MCP:** `content_remove_post_image` · write · medium.

#### CNT-04 · `approveNowAction`
- **UI:** "Approve" on the `/content` post card (status DRAFT, PENDING_APPROVAL or REJECTED; disabled while facts are missing) and in the `/studio/posts/[id]` header (disabled with unsaved edits or missing facts).
- **Action:** `content/actions.ts`.
- **Service:** `approveNow(userId, postId, expectedVersionId)` (`src/services/content.ts`) → `requestApproval` + `approve` (`src/services/approvals.ts`).
- **Input:**
  - `postId` id;
  - `versionId` id: the version the human is looking at.
- **Returns:** `{ ok: true }`. Message: "Approved. Publish it now or schedule it."
- **Side effects:**
  - An `Approval` (PENDING, bound to `postVersionId` and `contentHash`) becomes APPROVED.
  - `Post.status` → `APPROVED`; calendar item → `APPROVED`.
  - Audit `approval.requested` and `approval.approved`.
  - It does **not** emit the `APPROVED_DRAFT` workflow event (only CNT-25 does).
- **Gates:**
  - `CONFLICT` if `post.currentVersionId !== versionId`.
  - Placeholder check (`{{…}}`); the hash/version rules of §0.6.
  - No policy check for USER-requested approvals.
- **MCP:** `content_approve_now` · write · medium · **HITL**. It is a self-approval, so do not give it to agents (§5).

#### CNT-05 · `setAutoPublishAction` (content)
- **UI:** `/content` header → switch "Auto Publish: ON/OFF" (`content/auto-publish.tsx`). Turning it on opens the dialog "Turn Auto Publish on?" → "Turn on".
- **Action:** `content/actions.ts`.
- **Service:** `setAutoPublish(userId, on)` (`src/services/content.ts`).
- **Input:** `on` boolean.
- **Returns:** `{ cancelled }`: always 0 when turning on; when turning off, the number of auto-scheduled publications cancelled.
- **Side effects:**
  - **Turning on also calls `setPolicyMode(userId, "PUBLISH_POST", "AUTOMATIC")`** (audit `policy.updated`). It then sets `UserSettings.autoPublish = true` and `autoPublishEnabledAt`.
  - Turning off sets `autoPublish = false` and cancels the PENDING `PUBLISH_POST` jobs created by Auto Publish (through `cancelScheduledPost`). The policy is left as it is.
  - Audit `content.auto_publish_on` / `content.auto_publish_off`.
- **Gates:** turning on requires `getConnectionStatus().canPublish`, otherwise `PERMISSION_RESTRICTED`. Daily posts that pass `autoPublishMinQuality` / `autoPublishMinHuman` are then auto-approved (actor SYSTEM, audit `approval.auto_approved`). They are scheduled with `scheduledBy: "AUTO_PUBLISH"`, which needs the policy on AUTOMATIC plus the switch.
- **MCP:** `content_set_auto_publish` · write · high `LI` · **HITL**. Do not expose.

#### CNT-06 · `updateDailySettingsAction`
- **UI:** `/content` header → "Daily posts: N/week" or "Daily posts: off" → dialog "Daily posts" → "Save".
- **Action:** `content/actions.ts`.
- **Service:** `updateDailySettings(userId, input)` (`src/services/content.ts`).
- **Input:** all optional:
  - `dailyGeneration` boolean;
  - `postingDays` int[] 0–6, ≤ 7 items;
  - `postingTime` `HH:MM` (24 h);
  - `contentTopics` string[] ≤ 20 items, each ≤ 160;
  - `imageMode` `auto | template | ai | none`;
  - `autoPublishMinQuality` int 0–100;
  - `autoPublishMinHuman` int 0–100.
- **Returns:** nothing. Message: "Daily posts settings saved."
- **Side effects:** `UserSettings` upsert; audit `settings.daily_content_updated`. With `dailyGeneration` on, the dispatcher (`runDueDailyContent`) generates one post per posting day, about 2 h before `postingTime`. Those calls are billed to Claude, and OpenAI too when `imageMode` allows.
- **Gates:** turning daily generation on with no topic source available → `VALIDATION` ("Add at least one topic…").
- **MCP:** `content_update_daily_settings` · write · medium · **HITL**: it schedules unattended AI spend and, with Auto Publish, publications.

#### CNT-07 · `archiveContentAction`
- **UI:** `/content` → "⋯" → "Delete". Confirm: "Delete this post? It is archived and leaves the feed. Nothing on LinkedIn changes."
- **Action:** `content/actions.ts`.
- **Service:** `archivePost(userId, postId)` (`src/services/posts.ts`).
- **Input:** `postId` id.
- **Returns:** nothing.
- **Side effects:** `Post.status = ARCHIVED` with `deletedAt`; linked calendar items are unlinked (`postId: null`, status `PLANNED`); audit `post.archived`.
- **Gates:** ownership scoped; `CONFLICT` while PUBLISHING.
- **MCP:** `content_archive_post` · write · medium (destructive; ask for confirmation).

#### CNT-08 · `generateDraftAction`
- **UI:** none live. "Generate draft" in `studio/generate-form.tsx` is behind `/studio`, which redirects to `/content`.
- **Action:** `src/app/(app)/studio/actions.ts`.
- **Service:** `generatePostDraft(ctx, { ...input, save: true })` (`src/agents/content-agent.ts`) → `createPost`.
- **Input:**
  - required: `idea` string, trimmed, 5–4000; `language` Lang; `length` Length;
  - optional: `category` Category; `tone` ≤ 80; `targetAudience` ≤ 200; `cta` ≤ 200; `angle` ≤ 600; `hookFormulaId` int 1–21 | null.
- **Returns:** `{ postId, title, needsInput }` (number of placeholders). No route refresh.
- **Side effects:** Claude `post-writer` plus the humanizer; `Post` (origin AI_GENERATED) and `PostVersion`; audit `post.created`; `PostVersion.changeNote` lists missing facts.
- **Gates:** policy `GENERATE_CONTENT`; AI gate; `assertMaxLength`.
- **MCP:** `studio_generate_draft` · write · high `$AI`. This is the richer brief, the best entry point for agents.

#### CNT-09 · `generateAnglesAction`
- **UI:** none live ("Explore angles" in the unreachable `studio/generate-form.tsx`).
- **Action:** `studio/actions.ts`.
- **Service:** `generateAngles(ctx, input)` (`src/agents/content-agent.ts`).
- **Input:**
  - `idea` string, trimmed, 5–4000;
  - `language` Lang;
  - `targetAudience?` ≤ 200.
- **Returns:** the `angles` array from the `post-angles` prompt output. Nothing is stored.
- **Side effects:** Claude `post-angles`; `AIUsage` only.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `studio_generate_angles` · read · high `$AI`.

#### CNT-10 · `createManualPostAction`
- **UI:** `/content` → "Write it myself" → dialog "Write a post yourself" → "Save draft" (`content/generate-box.tsx`). Then pushes to `/studio/posts/{id}`.
- **Action:** `studio/actions.ts`.
- **Service:** `createPost(userId, { origin: "MANUAL", source: "MANUAL_EDIT", ... })` (`src/services/posts.ts`).
- **Input:**
  - `title` trimmed, 1–200;
  - `content` trimmed, 1–3000;
  - `language` Lang;
  - `category` Category.
- **Returns:** `{ postId }`.
- **Side effects:** `Post` and `PostVersion`; audit `post.created`.
- **Gates:** content ≤ 3000 (`validateContent`). No AI.
- **MCP:** `content_create_manual_post` · write · medium.

#### CNT-11 · `extractHookAction`
- **UI:** `/studio/hooks` → "Extract hook and template" (`studio/hooks/hook-extract-form.tsx`).
- **Action:** `src/app/(app)/studio/hooks/actions.ts`.
- **Service:** `extractHook(ctx, input)` (`src/agents/engagement-agent.ts`) → `saveHookTemplate` (`src/services/hook-templates.ts`).
- **Input:**
  - `postText` trimmed, 40–6000;
  - `postUrl?` ≤ 2000 (empty becomes null);
  - `language` Lang.
- **Returns:** `{ id, formulaRef, formulaName }`.
- **Side effects:** Claude `hook-extractor`; a `HookTemplate` row; audit `hook_template.saved`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `hooks_extract` · write · high `$AI`.

#### CNT-12 · `deleteHookTemplateAction`
- **UI:** `/studio/hooks` → "Delete" → dialog "Delete this template?" → "Delete".
- **Action:** `studio/hooks/actions.ts`.
- **Service:** `deleteHookTemplate(userId, id)` (`src/services/hook-templates.ts`).
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** a **hard delete** of the `HookTemplate` (`deleteMany`); audit `hook_template.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `hooks_delete_template` · write · medium.

#### CNT-13 · `updateHookTemplateAction`
- **UI:** `/studio/hooks` → "Edit" → "Save template".
- **Action:** `studio/hooks/actions.ts`.
- **Service:** `updateHookTemplateText(userId, id, template)`.
- **Input:**
  - `id` id;
  - `template` trimmed, 1–6000.
- **Returns:** nothing.
- **Side effects:** `HookTemplate.template`; audit `hook_template.edited`.
- **Gates:** ownership scoped.
- **MCP:** `hooks_update_template` · write · medium.

#### CNT-14 · `saveVersionAction`
- **UI:** `/studio/posts/[id]` → "Save new version" (`studio/posts/[id]/post-editor.tsx`).
- **Action:** `src/app/(app)/studio/posts/[id]/actions.ts`.
- **Service:** `createVersion(userId, postId, { source: "MANUAL_EDIT", ... })` (`src/services/posts.ts`).
- **Input:**
  - `postId` id;
  - `content` ≤ 3000 (must be non-empty in the service);
  - `hashtags` string[] ≤ 10 items, each ≤ 80;
  - `cta?` ≤ 300 | null;
  - `selectedHookIndex?` int 0–2 | null.
- **Returns:** `{ changed, invalidated, versionNumber }`.
  - `changed` is false when the hash is unchanged.
  - `invalidated` = the number of approvals invalidated.
- **Side effects:** `PostVersion`; `Post.currentVersionId`, with status reset to DRAFT from review, approved, scheduled, rejected or failed; approvals invalidated and PENDING publish jobs cancelled. Audit `post.version_created`, `approval.invalidated` and `schedule.cancelled`.
- **Gates:** ownership scoped; `CONFLICT` if PUBLISHING/PUBLISHED; row lock `FOR UPDATE`.
- **MCP:** `post_save_version` · write · medium.

#### CNT-15 · `updateMetaAction`
- **UI:** `/studio/posts/[id]` → "Save details".
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `updatePostMeta(userId, postId, data)` (`src/services/posts.ts`).
- **Input:**
  - `postId` id;
  - `title` trimmed, 1–200;
  - `category` Category;
  - `language` Lang;
  - `tone` ≤ 80 (empty becomes null);
  - `targetAudience` ≤ 200 (empty becomes null).
- **Returns:** nothing.
- **Side effects:** updates `Post`, but not the version (so approvals are not affected); audit `post.meta_updated`.
- **Gates:** ownership scoped. No status check.
- **MCP:** `post_update_meta` · write · medium.

#### CNT-16 · `proposeHumanizeAction`
- **UI:** `/studio/posts/[id]` → Humanize tab → "Run humanizer".
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `proposeHumanization(ctx, postId, { aiRewrite })` (`src/agents/content-agent.ts`).
- **Input:**
  - `postId` id;
  - `aiRewrite` boolean.
- **Returns:** `HumanizeProposal`: `{ original, proposed, segments (diff), deterministic: { report, artefactsRemoved }, aiChanges[], before, after, versionId }`. **Nothing is saved.** Keep `versionId` for CNT-17.
- **Side effects:** the deterministic humanizer always runs. Claude `humanizer-rewrite` runs only when `aiRewrite` is true **and** the text still has flagged structures or fails the detector.
- **Gates:** policy `HUMANIZE_CONTENT`; AI gate when Claude is called; ownership scoped.
- **MCP:** `post_propose_humanization` · read · low (high `$AI` with `aiRewrite: true`).

#### CNT-17 · `applyHumanizeAction`
- **UI:** `/studio/posts/[id]` → "Apply accepted changes" (`src/components/app/diff-review.tsx`).
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `applyHumanized(ctx, postId, { text, basedOnVersionId, acceptedChanges, totalChanges })` (`src/agents/content-agent.ts`) → `createVersion` (source `HUMANIZER`).
- **Input:**
  - `postId` id;
  - `text` 1–3000;
  - `basedOnVersionId` id (from CNT-16);
  - `accepted` int ≥ 0;
  - `total` int ≥ 0.
- **Returns:** `{ versionNumber, invalidated }`.
- **Side effects:** a new `PostVersion` with humanizer/detector reports and `humanScore`; the invalidations of CNT-14.
- **Gates:** `CONFLICT` if the current version is no longer `basedOnVersionId`. No policy check (the proposal already passed it).
- **MCP:** `post_apply_humanization` · write · medium.

#### CNT-18 · `auditAction`
- **UI:** `/studio/posts/[id]` → Audit tab → "Run audit" / "Re-run audit".
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `auditPost(ctx, postId)` (`src/agents/content-agent.ts`) → `attachVersionAnalysis` (`src/services/posts.ts`).
- **Input:** `postId` id.
- **Returns:** `{ overallScore }`. The full report is stored on the version.
- **Side effects:** Claude `post-audit`. `PostVersion.auditReport`, `qualityScore` and `humanScore` are written (and mirrored on `Post`). No new version, so approvals stay valid.
- **Gates:** policy `AUDIT_CONTENT`; AI gate; ownership scoped.
- **MCP:** `post_audit` · write · high `$AI`.

#### CNT-19 · `requestApprovalAction`
- **UI:** **no caller.** The editor uses CNT-04 instead.
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `requestApproval(userId, postId)` (`src/services/approvals.ts`).
- **Input:** `postId` id.
- **Returns:** `{ approvalId }`. An existing PENDING/APPROVED approval for the current version is returned as is.
- **Side effects:** `Approval` (PENDING, `postVersionId`, `contentHash`, `requestedBy`); `Post.status = PENDING_APPROVAL`; calendar item → `PENDING_APPROVAL`; audit `approval.requested`. With a non-USER actor (and not `silent`), a notification `APPROVAL_REQUIRED` "Draft ready for your approval".
- **Gates:**
  - `CONFLICT` if there is no content, or the post is PUBLISHING/PUBLISHED/ARCHIVED.
  - `VALIDATION` if `{{placeholders}}` remain.
  - Policy `REQUEST_APPROVAL` only when the actor is not USER.
- **MCP:** `post_request_approval` · write · medium. **The recommended way for an agent to hand a draft to the human.** Call the service with `actor: "WORKFLOW"` (or a new actor) so the policy and the notification apply.

#### CNT-20 · `duplicateAction`
- **UI:** `/studio/posts/[id]` → "More" → "Duplicate".
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `duplicatePost(userId, postId)` (`src/services/posts.ts`).
- **Input:** `postId` id.
- **Returns:** `{ postId }` (the new post). No route refresh.
- **Side effects:** a new `Post` titled "(copy)", origin `MANUAL` or `AI_ASSISTED`, format `TEXT`, plus a `PostVersion` with source `DUPLICATE`. Audit `post.created`. Media is not copied.
- **Gates:** ownership scoped; `CONFLICT` if the post has no content.
- **MCP:** `post_duplicate` · write · medium.

#### CNT-21 · `restoreVersionAction`
- **UI:** `/studio/posts/[id]` → History tab → "Restore as new version".
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `restoreVersion(userId, postId, versionId)` → `createVersion` (source `RESTORE`).
- **Input:**
  - `postId` id;
  - `versionId` id.
- **Returns:** `{ versionNumber }`.
- **Side effects:** the same as CNT-14 (a new version; approvals invalidated).
- **Gates:** the version must belong to the post and the user (`NOT_FOUND`); `CONFLICT` if PUBLISHING/PUBLISHED.
- **MCP:** `post_restore_version` · write · medium.

#### CNT-22 · `archiveAction`
- **UI:** `/studio/posts/[id]` → "More" → "Archive" (no confirmation). Then `router.push("/studio")`, which lands on `/content`.
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `archivePost(userId, postId)`, the same as CNT-07.
- **Input:** `postId` id.
- **Returns:** nothing. No route refresh.
- **Side effects and gates:** see CNT-07.
- **MCP:** `post_archive` (merge with `content_archive_post`) · write · medium.

#### CNT-23 · `setFormatAction`
- **UI:** `/studio/posts/[id]` → Media tab → "Post format" select. It runs automatically on change.
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `setPostFormat(userId, postId, format)` (`src/services/posts.ts`).
- **Input:**
  - `postId` id;
  - `format` Format.
- **Returns:** nothing.
- **Side effects:** `Post.format`; `recordMediaChange` creates a new version, which invalidates approvals. Nothing happens when the format is unchanged.
- **Gates:** ownership scoped; `CONFLICT` if PUBLISHING/PUBLISHED.
- **MCP:** `post_set_format` · write · medium.

#### CNT-24 · `deleteAssetAction`
- **UI:** `/studio/posts/[id]` → Media tab → trash "Remove file" → dialog "Remove this file?" → "Remove".
- **Action:** `studio/posts/[id]/actions.ts`.
- **Service:** `deletePostAsset(userId, assetId)` (`src/services/posts.ts`).
- **Input:** `assetId` id.
- **Returns:** nothing.
- **Side effects:** `PostAsset.deletedAt`; audit `asset.removed`; a new version if the asset was attached to a post.
- **Gates:** ownership scoped; `CONFLICT` if the post is PUBLISHING/PUBLISHED.
- **MCP:** `post_delete_asset` · write · medium.

#### CNT-25 · `approveAction`
- **UI:** none live. "Approve" in `approvals/approval-card.tsx` is behind `/approvals`, which redirects to `/content?filter=review`.
- **Action:** `src/app/(app)/approvals/actions.ts`.
- **Service:** `approve(userId, approvalId, { expectedVersionId, note })` (`src/services/approvals.ts`), then `emitWorkflowEvent(userId, "APPROVED_DRAFT", { postId, approvalId })` (`src/services/workflows/engine.ts`).
- **Input:**
  - `approvalId` id;
  - `expectedVersionId` id;
  - `note?` ≤ 500.
- **Returns:** `{ approvalId }`.
- **Side effects:**
  - `Approval` → APPROVED (`decidedAt`, `decidedById`, `decisionNote`); `Post` → APPROVED; calendar → APPROVED.
  - Audit `approval.approved`. A stale approval becomes INVALIDATED (audit `approval.invalidated`) and the action throws `CONFLICT`.
  - The event can start "APPROVED_DRAFT" workflows (for example the "Schedule approved drafts" template), which schedule only when policy and auto-publish allow it.
- **Gates:** approval rules of §0.6 (row locks, hash, `expectedVersionId`).
- **MCP:** `approval_approve` · write · medium · **HITL**. Never give it to agents.

#### CNT-26 · `rejectAction`
- **UI:** none live ("Reject" in the unreachable approval card).
- **Action:** `approvals/actions.ts`.
- **Service:** `reject(userId, approvalId, { expectedVersionId, note })`.
- **Input:**
  - `approvalId` id;
  - `expectedVersionId` id (required by zod, but `reject()` does not compare it);
  - `note?` ≤ 500.
- **Returns:** nothing.
- **Side effects:** `Approval` → REJECTED; `Post` → REJECTED with `scheduledAt` cleared; PENDING `PUBLISH_POST` jobs cancelled; calendar → DRAFTED; audit `approval.rejected`.
- **Gates:** the approval must be PENDING or APPROVED (`CONFLICT`); ownership scoped.
- **MCP:** `approval_reject` · write · medium · **HITL**.

#### CNT-27 · `withdrawAction`
- **UI:** none live ("Save as draft" in the unreachable approval card).
- **Action:** `approvals/actions.ts`.
- **Service:** `withdrawApproval(userId, approvalId)`.
- **Input:** `approvalId` id.
- **Returns:** nothing.
- **Side effects:** `Approval` → INVALIDATED ("Moved back to drafts by the owner."); `Post` → DRAFT; jobs cancelled; calendar → DRAFTED; audit `approval.withdrawn`.
- **Gates:** PENDING or APPROVED only.
- **MCP:** `approval_withdraw` · write · medium. Safe for agents: it can only remove an approval.

#### CNT-28 · `regenerateAction`
- **UI:** `/content` → "⋯" → "Rewrite the text" (`content/post-card.tsx`). Also "Regenerate" in the unreachable approval card.
- **Action:** `approvals/actions.ts`.
- **Service:** `regeneratePost(ctx, postId)` (`src/agents/content-agent.ts`) → `generatePostDraft({ save: false })` → `createVersion` (source `AI_REGENERATION`).
- **Input:** `postId` id.
- **Returns:** `{ versionNumber }`.
- **Side effects:** Claude `post-writer`, run from the original brief stored in v1 `aiMetadata.brief` (or a "stronger hook" rewrite). A new version; approvals invalidated.
- **Gates:** policy `GENERATE_CONTENT`; AI gate; `CONFLICT` if PUBLISHING/PUBLISHED.
- **MCP:** `post_regenerate` · write · high `$AI`.

#### CNT-29 · `scheduleAction`
- **UI:** `/content` (APPROVED or FAILED cards) and `/publishing` → "Schedule" popover → "Schedule this approved version" (`src/components/app/publish-controls.tsx`).
- **Action:** `approvals/actions.ts`.
- **Service:** `schedulePost(userId, postId, runAt, { scheduledBy: "USER" })` (`src/services/jobs.ts`).
- **Input:**
  - `postId` id;
  - `runAt` ISO datetime with offset.
- **Returns:** `{ runAt }` (ISO string).
- **Side effects:**
  - A `ScheduledJob` (type `PUBLISH_POST`, `idempotencyKey publish-job:{postId}:{versionId}:{approvalId}`, `maxAttempts` 3).
  - Optionally a Trigger.dev delayed run (`externalRunId`).
  - `Post.status = SCHEDULED` with `scheduledAt`; calendar → SCHEDULED; audit `schedule.created`.
  - At `runAt` the dispatcher calls `publishPost`, a LinkedIn write.
- **Gates:**
  - `runAt` must be in the future (60 s tolerance).
  - Policy `PUBLISH_POST` with `automated: false` (fails only when DISABLED).
  - A valid approval for the current version (`APPROVAL_REQUIRED`).
  - `canPublish` (`PERMISSION_RESTRICTED`).
- **MCP:** `post_schedule` · write · high `LI` · **HITL**.

#### CNT-30 · `preflightAction`
- **UI:** runs automatically when the "Publish now" dialog opens (`publish-controls.tsx`).
- **Action:** `approvals/actions.ts`.
- **Service:** `publishPreflight(userId, postId, { trigger: "USER", confirmed: true })` (`src/services/publishing.ts`).
- **Input:** `postId` id.
- **Returns:** `{ ok, checks: [{ name, ok, detail }] }`. The checks are "Account connection", "Provider permission", "Current approval", "Content version", "Workflow configuration" and "Idempotency". No route refresh.
- **Side effects:** none (reads only).
- **Gates:** ownership scoped.
- **MCP:** `post_publish_preflight` · read · low.

#### CNT-31 · `publishNowAction`
- **UI:** `/content`, `/publishing` → "Publish now" → dialog "Publish to your LinkedIn profile now?" → "Yes, publish now". The button stays disabled until every preflight check passes.
- **Action:** `approvals/actions.ts`.
- **Service:** `publishPost(userId, postId, { trigger: "USER", confirmed: true })` (`src/services/publishing.ts`) → `publishToLinkedIn` (`src/lib/linkedin/publisher.ts`).
- **Input:**
  - `postId` id;
  - `confirm` **literal `true`**.
- **Returns:** `{ url, alreadyPublished }`. `url` is the LinkedIn post URL or null.
- **Side effects:**
  - **LinkedIn API:** Posts API, or UGC API when `linkedinPublishApi = UGC` or when `ugcFallbackOnDenied` kicks in after a permission denial. Media is uploaded first for IMAGE/VIDEO/DOCUMENT posts.
  - A `PublishingAttempt` (idempotency key, request summary).
  - On success: `Post` → PUBLISHED (`linkedinPostUrn`, `linkedinPostUrl`); the carousel → POSTED; the asset gets its `linkedinAssetUrn`; calendar → PUBLISHED; other pending jobs cancelled. Audit `publishing.attempt_started` / `publishing.succeeded`; notification `PUBLISH_SUCCEEDED`.
  - On failure: the attempt is FAILED, or UNKNOWN when the outcome is ambiguous; `Post` → FAILED; the account may go REVOKED; a failure notification.
- **Gates:**
  - Explicit confirmation; the full `publishPreflight` (policy `PUBLISH_POST`, approval, hash, connection, idempotency).
  - Rate limit `publish:{userId}` 10/24 h; `maxPublishesPerDay`; an atomic claim of the post.
  - Re-publishing an already published version returns `alreadyPublished: true`.
- **MCP:** `post_publish_now` · write · high `LI` · **HITL**. Do not expose to autonomous agents (§5).

#### CNT-32 · `cancelScheduleAction`
- **UI:** "Unschedule" on SCHEDULED cards at `/content`; "Cancel" in the Scheduled table at `/publishing` (`publishing/publishing-client.tsx`).
- **Action:** `src/app/(app)/publishing/actions.ts`.
- **Service:** `cancelScheduledPost(userId, postId)` (`src/services/jobs.ts`).
- **Input:** `postId` id.
- **Returns:** `{ cancelled }` (the job count).
- **Side effects:** PENDING `PUBLISH_POST` jobs → CANCELLED; a SCHEDULED post goes back to APPROVED (`scheduledAt` null); calendar → APPROVED; audit `schedule.cancelled`.
- **Gates:** ownership scoped.
- **MCP:** `post_cancel_schedule` · write · medium. Safe for agents: it only stops a publication.

#### CNT-33 · `resolveUnknownAction`
- **UI:** `/publishing` → "Needs attention" → "It was published" (needs a URL) / "It was not published".
- **Action:** `publishing/actions.ts`.
- **Service:** `resolveUnknownAttempt(userId, attemptId, resolution)` (`src/services/publishing.ts`).
- **Input:**
  - `attemptId` id;
  - `published` boolean;
  - `url?` URL, required when `published` (otherwise a plain `Error` is thrown, which maps to `INTERNAL`).
- **Returns:** nothing.
- **Side effects:**
  - Published: the attempt → SUCCEEDED with the URL and URN; `Post` → PUBLISHED; carousel → POSTED.
  - Not published: the attempt → FAILED; `Post` → FAILED.
  - Audit `publishing.unknown_resolved`.
- **Gates:** only attempts that are UNKNOWN, or IN_PROGRESS for more than 10 minutes (`CONFLICT`). The URL must be `https://(www.)linkedin.com/…`.
- **MCP:** `publishing_resolve_unknown` · write · medium · **HITL** (a human attests what is on LinkedIn).

#### CNT-34 · `processDueJobsAction`
- **UI:** `/publishing` → "Process due jobs now".
- **Action:** `publishing/actions.ts`.
- **Service:** `dispatchDueJobs({ workerId: "manual", limit: 10 })` (`src/services/dispatcher.ts`).
- **Input:** none.
- **Returns:** `DispatchSummary`: `{ recovered, scheduledWorkflowsStarted, calendarEventsFired, dailyPostsGenerated, jobsRun, failures }`.
- **Side effects:**
  - Recovers stale jobs; starts due scheduled workflows; fires calendar events; runs `runDueDailyContent` (Claude, maybe OpenAI).
  - Enqueues hourly `CHECK_CONNECTIONS` jobs; claims and runs up to 10 due `ScheduledJob`s, which **includes LinkedIn publications**.
  - Occasionally prunes rate-limit buckets.
- **Gates:** session only. **The dispatch is global, not scoped to the caller:** `claimDueJobs` selects due jobs of every user.
- **MCP:** do not expose. It is an operator tool; the `/api/cron/dispatch` endpoint already covers it.

#### CNT-35 · `createCarouselAction`
- **UI:** `/carousels` → "Check the idea and draft the slides". When the idea reads as a single claim, the UI offers "Build a carousel anyway", which sends `force: true` (`carousels/new-carousel-form.tsx`).
- **Action:** `src/app/(app)/carousels/actions.ts`.
- **Service:** `generateCarousel(ctx, input)` (`src/services/carousels.ts`).
- **Input:**
  - required: `topic` trimmed, 3–2000; `language` Lang; `slideTarget` int 8–12 (`MIN_SLIDES`–`MAX_SLIDES`); `templateId` `minimal-light | bold-dark | linkedin-blue | warm-paper`;
  - optional: `audience` ≤ 300; `handle` ≤ 80; `sourceMaterial` ≤ 20 000; `force` boolean.
- **Returns:** either `{ status: "SINGLE_CLAIM", reason, topic }` (nothing saved) or `{ status: "CREATED", carouselId, validation, needsInput, notes }`. No route refresh.
- **Side effects:** Claude `carousel-generator`; slides and post text are humanized; `Carousel` (status DRAFT) and `CarouselSlide`s; audit `carousel.created`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `carousel_create` · write · high `$AI`.

#### CNT-36 · `saveCarouselAction`
- **UI:** `/carousels/[id]` → "Save" (`carousels/[id]/carousel-editor.tsx`).
- **Action:** `carousels/actions.ts`.
- **Service:** `saveCarousel(userId, id, data)` (`src/services/carousels.ts`).
- **Input:**
  - `id` id;
  - `title` trimmed, 1–200;
  - `postText` ≤ 3000;
  - `handle` ≤ 80 | null;
  - `templateId` (as in CNT-35);
  - `theme` = `{ accent: "#RRGGBB", logoAssetId: id | null, backgroundAssetId: id | null, backgroundVeil: 0–0.85 }`;
  - `slides` = `[{ headline ≤ 140, body ≤ 600 }]`, 1–12 items.
- **Returns:** `{ status, copyChanged, validation }`.
- **Side effects:** `Carousel` and its slides are rewritten. A copy change resets the status to `DRAFT`; a design-only change moves `PDF_READY` back to `COPY_APPROVED`. Audit `carousel.updated`.
- **Gates:** ownership scoped; `CONFLICT` if the linked post is PUBLISHING/PUBLISHED; theme assets must be owned.
- **MCP:** `carousel_save` · write · medium.

#### CNT-37 · `approveCarouselCopyAction`
- **UI:** `/carousels/[id]` → "Approve copy" (shows "Copy approved" once done).
- **Action:** `carousels/actions.ts`.
- **Service:** `approveCarouselCopy(userId, id)`.
- **Input:** `id` (the carousel id, a plain string argument).
- **Returns:** `{ status }`.
- **Side effects:** DRAFT → `COPY_APPROVED`; audit `carousel.copy_approved`.
- **Gates:** `validateCarousel` must pass (`VALIDATION`).
- **MCP:** `carousel_approve_copy` · write · medium · **HITL**: a human approves the copy before the PDF is built.

#### CNT-38 · `prepareCarouselAction`
- **UI:** `/carousels/[id]` → "Prepare for publishing". The browser renders the PDF and uploads it with `POST /api/assets` (kind DOCUMENT plus `carouselId`), then calls this action.
- **Action:** `carousels/actions.ts`.
- **Service:** `prepareCarouselForPublishing(userId, id, assetId)` (`src/services/carousels.ts`) → `createPost` / `createVersion` → `requestApproval`.
- **Input:**
  - `id` id;
  - `assetId` id (the uploaded PDF).
- **Returns:** `{ postId, approvalId }`.
- **Side effects:**
  - First time: a DOCUMENT `Post` (origin AI_ASSISTED, `carouselId`) with the PDF attached.
  - Afterwards: a new version, so earlier approvals are invalidated.
  - Old PDFs retired; `Carousel` → `PDF_READY` (`pdfAssetId`).
  - An `Approval` PENDING request (audit `approval.requested`); audit `carousel.prepared_for_publishing`.
- **Gates:**
  - The carousel must be `COPY_APPROVED` or `PDF_READY` (`CONFLICT`) and pass validation.
  - The asset must be an owned DOCUMENT PDF linked to this carousel.
  - `CONFLICT` if already published.
- **MCP:** `carousel_prepare_for_publishing` · write · medium. An agent cannot render the PDF; the PDF is built client-side (see §5).

#### CNT-39 · `deleteCarouselAction`
- **UI:** `/carousels` → trash "Delete {title}" → dialog "Delete this carousel?" → "Delete" (`carousels/carousel-list.tsx`).
- **Action:** `carousels/actions.ts`.
- **Service:** `deleteCarousel(userId, id)`.
- **Input:** `id` (string argument).
- **Returns:** `{ id }`.
- **Side effects:** `Carousel.deletedAt`; audit `carousel.deleted`.
- **Gates:** `CONFLICT` while the linked post is publishing.
- **MCP:** `carousel_delete` · write · medium.

#### CNT-40 · `fetchArticleAction`
- **UI:** `/repurpose` → "Fetch" (`repurpose/source-input.tsx`).
- **Action:** `src/app/(app)/repurpose/actions.ts`.
- **Service:** `fetchArticleForRepurpose(ctx, url)` (`src/agents/repurposing-agent.ts`) → `fetchArticle` (`src/services/repurpose.ts`).
- **Input:** `url` string, trimmed, 8–2000 (a plain string argument).
- **Returns:** `FetchedArticle` (title, text, `finalUrl`, bytes, chars, truncated, …). Nothing is stored. No route refresh.
- **Side effects:** an outbound HTTP GET of a public page. SSRF guard (`assertPublicHost`): http(s) only, ports 80/443, no credentials, public IPs only; 15 s timeout; limited redirects. Audit `repurpose.url_fetched`.
- **Gates:** YouTube links → `UNSUPPORTED`; rate limit `fetch:{userId}` 30/h.
- **MCP:** `repurpose_fetch_article` · read · low.

#### CNT-41 · `analyzeSourceAction`
- **UI:** `/repurpose` → "Extract and plan the week" (`repurpose/source-input.tsx` → `repurpose-workspace.tsx`).
- **Action:** `repurpose/actions.ts`.
- **Service:** `analyzeRepurposeSource(ctx, input)` (`src/agents/repurposing-agent.ts`) → `saveRepurposeSession` (`src/services/repurpose.ts`).
- **Input:**
  - required: `sourceType` `TEXT | TRANSCRIPT | NEWSLETTER | ARTICLE | ARTICLE_URL | YOUTUBE_TRANSCRIPT | FILE | SUBTITLES | PDF`; `ownership` `OWN | THIRD_PARTY`; `language` Lang;
  - optional: `text` ≤ 200 000; `title` ≤ 200; `sourceRef` ≤ 2000; `fileName` ≤ 255; `assetId` id; `author` ≤ 200; `audience` ≤ 300; `postsTarget` int 4–6.
- **Returns:** `{ saved, sessionId, session }`. `session` is a `RepurposeSessionView` with the ideas and their ids.
- **Side effects:** Claude `repurposer` (PDF sources are sent as a document attachment). A set of `ContentIdea` rows (source `REPURPOSE`, the session id in `notes`); audit `repurpose.session_saved`.
- **Gates:**
  - Policy `GENERATE_CONTENT`; AI gate.
  - Text sources need ≥ 200 characters after preparation (`SOURCE_MIN_CHARS`) and ≤ 60 000 (`SOURCE_MAX_CHARS`).
  - `ARTICLE_URL` and `YOUTUBE_TRANSCRIPT` need a public http(s) `sourceRef`; YouTube links are rejected for `ARTICLE_URL`.
  - A PDF must be an owned asset ≤ 24 MB.
- **MCP:** `repurpose_analyze_source` · write · high `$AI`.

#### CNT-42 · `draftIdeaAction`
- **UI:** `/repurpose` → "Draft this one" (`repurpose/session-view.tsx`).
- **Action:** `repurpose/actions.ts`.
- **Service:** `draftRepurposedPost(ctx, ideaId)` (`src/agents/repurposing-agent.ts`) → `generatePostDraft` (origin `REPURPOSED`) → `markIdeaDrafted`.
- **Input:** `ideaId` (string argument), trimmed, 1–64.
- **Returns:** `{ postId, title, needsInput }`.
- **Side effects:** Claude `post-writer`; `Post` and `PostVersion` with `sourceType`/`sourceRef`; `ContentIdea` → DRAFTED with the `postId`. The idea is claimed atomically and its status restored on failure.
- **Gates:** `CONFLICT` if already drafted or drafting; policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `repurpose_draft_idea` · write · high `$AI`.

#### CNT-43 · `deleteSessionAction`
- **UI:** `/repurpose` → "Delete this session" → dialog "Delete this repurposing session?" → "Delete".
- **Action:** `repurpose/actions.ts`.
- **Service:** `deleteRepurposeSession(userId, sessionId)` (`src/services/repurpose.ts`).
- **Input:** `sessionId` UUID (string argument).
- **Returns:** `{ deleted }` (the idea count).
- **Side effects:** soft-deletes the session's `ContentIdea` rows; audit `repurpose.session_deleted`.
- **Gates:** `NOT_FOUND` if no ideas match.
- **MCP:** `repurpose_delete_session` · write · medium.

#### CNT-44 · `generatePlanAction`
- **UI:** `/planner` → "Generate plan" (`planner/planner-client.tsx`).
- **Action:** `src/app/(app)/planner/actions.ts`.
- **Service:** `generatePlan(userId, { ...input, timezone })` (`src/services/planner.ts`). The timezone comes from `UserSettings.timezone`, default UTC.
- **Input:** all required:
  - `period` `WEEK | MONTH`;
  - `startDate` `YYYY-MM-DD`;
  - `postsPerWeek` int 1–7;
  - `whatISell` ≤ 1000;
  - `themes` string[] ≤ 10 items, each ≤ 100;
  - `whatHappened` ≤ 8000;
  - `peopleToEngage` string[] ≤ 30 items, each ≤ 200;
  - `language` Lang;
  - `preferredTime` `HH:MM` | null.
- **Returns:** `{ planId, slots }`.
- **Side effects:** Claude `content-planner`; `ContentPlan` and its `ContentCalendarItem`s (time source noted per slot); audit `plan.generated`.
- **Gates:** policy `GENERATE_PLAN`; AI gate; valid timezone.
- **MCP:** `planner_generate_plan` · write · high `$AI`.

#### CNT-45 · `archivePlanAction`
- **UI:** `/planner` → "Archive" (no confirmation).
- **Action:** `planner/actions.ts`.
- **Service:** `archivePlan(userId, planId)`.
- **Input:** `planId` id.
- **Returns:** nothing. Message: "Plan archived."
- **Side effects:** `ContentPlan` → ARCHIVED with `deletedAt`; audit `plan.archived`.
- **Gates:** ownership scoped.
- **MCP:** `planner_archive_plan` · write · medium.

#### CNT-46 · `draftSlotAction`
- **UI:** `/planner` → "Draft" (plan table); `/calendar` → slot sheet → "Draft post" (`calendar/calendar-board.tsx`).
- **Action:** `planner/actions.ts`.
- **Service:** `draftCalendarItem(userId, itemId)` (`src/services/planner.ts`) → `generatePostDraft` (with `calendarItemId`).
- **Input:** `itemId` id.
- **Returns:** `{ postId, created }`. `created` is false when the slot already has a post (no AI call then).
- **Side effects:** Claude `post-writer`; `Post` and `PostVersion`; slot → DRAFTED and linked.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `calendar_draft_slot` · write · high `$AI`.

#### CNT-47 · `moveSlotAction`
- **UI:** `/calendar` → drag and drop a slot to another day.
- **Action:** `planner/actions.ts`.
- **Service:** `updateCalendarItem(userId, itemId, { scheduledFor })`.
- **Input:**
  - `itemId` id;
  - `scheduledFor` ISO datetime with offset.
- **Returns:** nothing.
- **Side effects:** `ContentCalendarItem.scheduledFor` and `timeSource`; audit `calendar.item_moved`.
- **Gates:** `CONFLICT` if the linked post is SCHEDULED, PUBLISHING or PUBLISHED.
- **MCP:** `calendar_move_slot` · write · medium.

#### CNT-48 · `updateSlotAction`
- **UI:** `/calendar` → click a slot → sheet "Edit slot" → "Save".
- **Action:** `planner/actions.ts`.
- **Service:** `updateCalendarItem(userId, itemId, data)`.
- **Input:**
  - required: `itemId` id; `scheduledFor` ISO datetime with offset; `slotType` `PROOF | OPINION | TEACH | STORY | OFFER | ENGAGE`; `angle` trimmed, 1–600; `theme` ≤ 200 | null; `category` Category | null; `hookFormulaId` 1–21 | null; `format` Format; `targetAudience` ≤ 200 | null; `ctaSuggestion` ≤ 300 | null;
  - optional: `status` `PLANNED | DRAFTED | PENDING_APPROVAL | APPROVED | SCHEDULED | PUBLISHED | SKIPPED`.
- **Returns:** nothing. Message: "Slot updated."
- **Side effects:** `ContentCalendarItem`; audit `calendar.item_updated` / `calendar.item_moved`.
- **Gates:** the move rule of CNT-47. The status is free-form: it does **not** change the linked post.
- **MCP:** `calendar_update_slot` · write · medium. Do not let agents set post-like statuses (APPROVED, PUBLISHED…): they would mislead the human.

#### CNT-49 · `createSlotAction`
- **UI:** `/calendar` → "+" on a day (aria "Add slot on {date}") → sheet "New slot" → "Save".
- **Action:** `planner/actions.ts`.
- **Service:** `createCalendarItem(userId, input)`.
- **Input:**
  - `scheduledFor` ISO datetime with offset;
  - `slotType` (as in CNT-48);
  - `angle` 1–600;
  - `theme` ≤ 200 | null;
  - `category` | null;
  - `hookFormulaId` 1–21 | null;
  - `planId` string | null.
- **Returns:** nothing. Message: "Slot added."
- **Side effects:** a `ContentCalendarItem` (format TEXT, "Owner-chosen time."); audit `calendar.item_created`.
- **Gates:** the plan, when given, must be owned.
- **MCP:** `calendar_create_slot` · write · medium.

#### CNT-50 · `deleteSlotAction`
- **UI:** `/planner` → trash "Remove slot"; `/calendar` → "Delete". No confirmation.
- **Action:** `planner/actions.ts`.
- **Service:** `deleteCalendarItem(userId, itemId)`.
- **Input:** `itemId` id.
- **Returns:** nothing. Message: "Slot removed."
- **Side effects:** a **hard delete** of the `ContentCalendarItem`; audit `calendar.item_deleted`. A linked post is kept.
- **Gates:** ownership scoped.
- **MCP:** `calendar_delete_slot` · write · medium.

#### CNT-51 · `generateIdeasAction`
- **UI:** `/planner` → "Generate ideas".
- **Action:** `planner/actions.ts`.
- **Service:** `generateIdeas(ctx, { ..., save: true })` (`src/agents/content-agent.ts`).
- **Input:**
  - `count` int 1–20;
  - `themes` string[] ≤ 10 items, each ≤ 100;
  - `recentEvents` ≤ 4000 (empty becomes undefined);
  - `language` Lang.
- **Returns:** `{ saved }` (the number of ideas).
- **Side effects:** Claude `content-ideas` (it avoids themes used in the last 14 days); `ContentIdea` rows (source `AI`, or `WORKFLOW` when automated).
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `ideas_generate` · write · high `$AI`.

#### CNT-52 · `updateIdeaStatusAction`
- **UI:** `/planner` → "Discard". The UI only ever sends DISCARDED.
- **Action:** `planner/actions.ts`. It contains the logic itself, with no service: `db.contentIdea.findFirst` + `update`.
- **Input:**
  - `ideaId` id;
  - `status` `NEW | PLANNED | DRAFTED | USED | DISCARDED`.
- **Returns:** nothing.
- **Side effects:** `ContentIdea.status`. **No audit entry.**
- **Gates:** ownership scoped (`NOT_FOUND`).
- **MCP:** `ideas_set_status` · write · medium.

#### CNT-53 · `updateWeeklyNewsAction`
- **UI:** `/content` → "Up next" card → "Weekly tech news: {Day} {time}" or "Weekly tech news: off" → dialog "Weekly tech news" → "Save".
- **Action:** `content/actions.ts`.
- **Service:** `updateWeeklyNewsSettings(userId, input)` (`src/services/weekly-news.ts`).
- **Input:** all optional:
  - `enabled` boolean;
  - `day` int 0–6 (0 = Sunday);
  - `time` `HH:MM` (24 h);
  - `sources` subset of `HACKER_NEWS | DEV_TO | THE_HACKER_NEWS`, at least one;
  - `tags` string[] ≤ 12 (normalized to DEV tags: lowercase letters and digits).
- **Returns:** nothing. Message: "Weekly tech news settings saved."
- **Side effects:** `UserSettings` (`weeklyNews`, `weeklyNewsDay`, `weeklyNewsTime`, `weeklyNewsSources`, `weeklyNewsTags`); audit `settings.weekly_news_updated`. When enabled, the dispatcher (`runDueWeeklyNews`) writes one post on that day, about 2 h before the time (2 Claude calls plus the audit).
- **Gates:** `VALIDATION` for a bad day or time, no source, or no tag.
- **MCP:** `update_weekly_news` · write · medium · **HITL**: it schedules unattended AI spend and, with Auto Publish, publications.

#### CNT-54 · `generateWeeklyNewsNowAction`
- **UI:** `/content` → dialog "Weekly tech news" → "Write this week's post now" (label "Reading the news…" while it runs). On success the toast says "Draft ready: {n} stories." plus the failed checks, and the page opens `/content?filter=review`.
- **Action:** `content/actions.ts`.
- **Service:** `generateWeeklyNewsNow(userId)` → `generateWeeklyNewsPost` (`src/services/weekly-news.ts`).
- **Returns:** `{ postId, stories, issues, sourceErrors }`.
- **Side effects:** reads Hacker News (Algolia API), DEV (Forem API) and The Hacker News (RSS); Claude `news-select` then `news-digest` (feature `NEWS_DIGEST`); the chosen articles are read through the SSRF-guarded `fetchArticle`; a DRAFT post (origin `WORKFLOW`, category `INDUSTRY_INSIGHT`, `sourceType` `WEEKLY_NEWS`) with a PNG card (`renderNewsCard`); `UserSettings.weeklyNewsRecentUrls` updated; audit `weekly_news.generated`. Never approves or schedules, and does not use up the automatic weekly run.
- **Gates:** policy `GENERATE_CONTENT`; AI rate limit and budget; `PROVIDER_ERROR` "Not enough news could be read this week…" when fewer than 3 stories could be read.
- **MCP:** `generate_weekly_news` · write · high `$AI`.

### 2.2 Jobs

All actions are in `src/app/(app)/jobs/actions.ts`. The services are in `src/services/career.ts` and `src/services/job-search.ts`, and the enums in `src/lib/jobs/shared.ts`:

- `WorkMode` = `ANY | REMOTE | HYBRID | ONSITE`;
- `ExperienceLevel` = `entry | junior | mid | senior | lead`;
- `EmploymentType` = `FULLTIME | PARTTIME | CONTRACTOR | INTERN`;
- `DatePosted` = `all | month | week | 3days | today`;
- `JobStage` = `NEW | SAVED | APPLIED | INTERVIEW | OFFER | REJECTED | DISMISSED`.

#### JOB-01 · `analyzeCvAction`
- **UI:** `/jobs/cv` → "Analyze my CV" (`jobs/cv/cv-workspace.tsx`).
- **Service:** `analyzeCv(ctx, { pdf } | { text })` (`src/services/career.ts`).
- **Input:** **`FormData`**, with either:
  - `file`: a PDF ≤ 3.5 MB (`CV_PDF_MAX_BYTES`), checked by its `%PDF-` magic bytes; the file name is capped at 255; or
  - `text`: a string ≤ 60 000 (`CV_MAX_CHARS × 2`). The service then needs 200–30 000 characters.
- **Returns:** `{ seniority, skills, prefilledTargets }`. `skills` is a count; `prefilledTargets` is a boolean.
- **Side effects:** Claude `cv-analysis` (a PDF is attached as a document; **the PDF itself is never stored**). `CareerProfile` upsert (`cvText`, analysis; empty targets may be prefilled); audit `career.cv_analyzed`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate. `VALIDATION` if the text does not look like a CV, or too little text was read from the PDF.
- **MCP:** `jobs_analyze_cv` · write · high `$AI`. MCP needs a file or text transport, since FormData is not available over MCP.

#### JOB-02 · `saveTargetsAction`
- **UI:** `/jobs/cv` → "Save targets".
- **Service:** `saveCareerTargets(userId, input)`.
- **Input:**
  - `targetRoles` string[] ≤ 30 items, each ≤ 200;
  - `targetLocations` the same;
  - `workModePreference` WorkMode;
  - `salaryMin` int 0–100 000 000 | null;
  - `salaryCurrency` ≤ 8 | null (the service requires a 3-letter code);
  - `experienceLevel` ExperienceLevel | null.
- **Returns:** `{ updatedAt }`.
- **Side effects:** `CareerProfile` upsert; audit `career.targets_saved`.
- **Gates:** none beyond validation.
- **MCP:** `jobs_save_targets` · write · medium.

#### JOB-03 · `findJobsAction`
- **UI:** `/jobs` → "Find jobs" (`jobs/find-jobs-panel.tsx`).
- **Service:** `findJobs(ctx, filters)` (`src/services/job-search.ts`) → `searchJSearch` → `saveSearchResults` → `scoreJobs`.
- **Input:**
  - required: `query` trimmed, 2–200; `workMode` WorkMode; `datePosted` DatePosted;
  - optional: `location` ≤ 200 | null; `country` 2-letter lowercase | null; `minSalary` int 0–100 000 000 | null; `salaryCurrency` ≤ 8 | null; `experienceLevel` | null; `employmentType` | null.
- **Returns:** `{ received, kept, added, updated, scored, scoringNote }`.
- **Side effects:**
  - **JSearch (RapidAPI) HTTP call.**
  - `JobOpportunity` upserts keyed by (userId, JSEARCH, externalId); `CareerProfile.lastSearchAt`.
  - With a CV saved and Claude configured: Claude `job-match` on up to 10 new jobs (`MATCH_CAP_PER_RUN`), 5 per call.
  - Audit `career.jobs_searched` (and `career.jobs_scored`).
- **Gates:** `CONFIG_MISSING` without the JSearch key; rate limit `jsearch:{userId}` 30/h; scoring checks policy `GENERATE_CONTENT` and the AI gate. A scoring error does not fail the search: it goes into `scoringNote`.
- **MCP:** `jobs_search` · write · high `$API $AI`.

#### JOB-04 · `addJobFromTextAction`
- **UI:** `/jobs` → "Add a job" → tab "Paste the ad" → "Add this job" (`jobs/add-job-dialog.tsx`).
- **Service:** `addJobFromText(ctx, { text })`.
- **Input:** `text` string (a plain argument) ≤ 60 000 (`AD_MAX_CHARS × 2`). The service needs ≥ 80 characters.
- **Returns:** `{ jobId, title, duplicate, scored, scoringNote }`.
- **Side effects:** Claude `job-extract`; a `JobOpportunity` (source `MANUAL`); audit `career.job_added`; then Claude `job-match` when a CV exists.
- **Gates:** policy `GENERATE_CONTENT`; AI gate. `VALIDATION` when the text is not a single job ad or has no title.
- **MCP:** `jobs_add_from_text` · write · high `$AI`.

#### JOB-05 · `addJobFromUrlAction`
- **UI:** `/jobs` → "Add a job" → tab "From a link" → "Add this job".
- **Service:** `addJobFromUrl(ctx, url)` → `fetchArticle` (SSRF-guarded) → `addJobFromText`.
- **Input:** `url` string (a plain argument), trimmed, 8–2000.
- **Returns:** the same as JOB-04.
- **Side effects:** an outbound fetch of the public page, then the effects of JOB-04.
- **Gates:** login-walled hosts (including LinkedIn) → `UNSUPPORTED`; rate limit `fetch:{userId}` 30/h; plus the gates of JOB-04.
- **MCP:** `jobs_add_from_url` · write · high `$AI`.

#### JOB-06 · `scoreUnscoredJobsAction`
- **UI:** `/jobs` → "Score {N} unscored job(s)" / "Score {cap} of {N} unscored jobs" (`jobs/job-list.tsx`).
- **Service:** `scoreUnscoredJobs(ctx)`.
- **Input:** none.
- **Returns:** `ScoreResult { scored, requested, error }`.
- **Side effects:** Claude `job-match` on the newest unscored open jobs (capped at 10); `JobOpportunity.matchScore` / `matchAnalysis`; audit `career.jobs_scored`.
- **Gates:** `VALIDATION` if everything is already scored or there is no CV; policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `jobs_score_unscored` · write · high `$AI`.

#### JOB-07 · `scoreJobAction`
- **UI:** `/jobs/[id]` → "Score this job" / "Score again" (`jobs/[id]/job-detail.tsx`).
- **Service:** `scoreJobs(ctx, [jobId])`.
- **Input:** `jobId` id (a plain argument).
- **Returns:** `ScoreResult`. `NOT_FOUND` if `requested = 0`; `AI_INVALID_OUTPUT` if `scored = 0`.
- **Side effects and gates:** as in JOB-06.
- **MCP:** `jobs_score_job` · write · high `$AI`.

#### JOB-08 · `setJobStageAction`
- **UI:**
  - `/jobs`: "Save" / "Dismiss" on NEW jobs, otherwise a stage select (runs automatically on change);
  - `/jobs/[id]`: stage buttons and "Dismiss this job".
- **Service:** `setJobStage(userId, jobId, stage)`.
- **Input:**
  - `jobId` id;
  - `stage` JobStage (plain arguments).
- **Returns:** `{ stage, appliedAt }`.
- **Side effects:** `JobOpportunity.stage`. `appliedAt` is auto-set the first time the stage becomes APPLIED, INTERVIEW or OFFER. Audit `career.job_stage_changed`.
- **Gates:** ownership scoped.
- **MCP:** `jobs_set_stage` · write · medium.

#### JOB-09 · `updateJobTrackingAction`
- **UI:** `/jobs/[id]` → "Save notes".
- **Service:** `updateJobTracking(userId, jobId, { notes, appliedAt })`.
- **Input:**
  - `jobId` id (argument);
  - `notes?` ≤ 10 000 | null;
  - `appliedAt?` `YYYY-MM-DD` | null (not more than 36 h in the future).
- **Returns:** `{ updatedAt }`.
- **Side effects:** `JobOpportunity.notes` / `appliedAt`. **No audit entry.**
- **Gates:** ownership scoped.
- **MCP:** `jobs_update_tracking` · write · medium.

#### JOB-10 · `deleteJobAction`
- **UI:** `/jobs/[id]` → "Delete this job" → dialog "Delete this job?" → "Delete".
- **Service:** `deleteJob(userId, jobId)`.
- **Input:** `jobId` id.
- **Returns:** `{ deleted: true }`. No route refresh.
- **Side effects:** `JobOpportunity.deletedAt`; audit `career.job_deleted`.
- **Gates:** ownership scoped.
- **MCP:** `jobs_delete` · write · medium.

#### JOB-11 · `writeTailoredCvAction`
- **UI:** `/jobs/[id]` → tab "Tailored CV" → "Tailor my CV" / "Write again" (`jobs/[id]/job-documents.tsx`). "Write again" asks for confirmation only when there are unsaved edits.
- **Service:** `writeTailoredCv(ctx, jobId, { language })` (`src/services/career.ts`, through `prepareDoc`).
- **Input:**
  - `jobId` id;
  - `language?` Lang (plain arguments).
- **Returns:** `DocResult { placeholders, notes }`.
- **Side effects:** Claude `tailored-cv`; `JobOpportunity.tailoredCv` (markdown); audit `career.cv_tailored`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate; a CV is required (`VALIDATION`). It only uses facts from the CV.
- **MCP:** `jobs_write_tailored_cv` · write · high `$AI`.

#### JOB-12 · `writeCoverLetterAction`
- **UI:** `/jobs/[id]` → tab "Cover letter" → "Write cover letter" / "Write again".
- **Service:** `writeCoverLetter(ctx, jobId, { language })`.
- **Input:** as in JOB-11.
- **Returns:** `DocResult`.
- **Side effects:** Claude `cover-letter`; `JobOpportunity.coverLetter`; audit `career.cover_letter_written`.
- **Gates:** as in JOB-11.
- **MCP:** `jobs_write_cover_letter` · write · high `$AI`.

#### JOB-13 · `prepareInterviewAction`
- **UI:** `/jobs/[id]` → tab "Interview" → "Prepare interview" / "Prepare again".
- **Service:** `prepareInterview(ctx, jobId, { language })`.
- **Input:** as in JOB-11.
- **Returns:** `DocResult`.
- **Side effects:** Claude `interview-prep`; `JobOpportunity.interviewPrep` (JSON); audit `career.interview_prepared`.
- **Gates:** as in JOB-11. `AI_INVALID_OUTPUT` if no questions come back.
- **MCP:** `jobs_prepare_interview` · write · high `$AI`.

#### JOB-14 · `saveJobDocumentAction`
- **UI:** `/jobs/[id]` → "Save edits".
- **Service:** `saveJobDocument(userId, jobId, field, text)`.
- **Input:**
  - `jobId` id;
  - `field` `tailoredCv | coverLetter`;
  - `text` ≤ 40 000 (plain arguments; empty clears the field).
- **Returns:** `{ updatedAt }`.
- **Side effects:** `JobOpportunity.tailoredCv` / `coverLetter`. **No audit entry.**
- **Gates:** ownership scoped.
- **MCP:** `jobs_save_document` · write · medium.

### 2.3 Engagement

Comment and reply actions are in `src/app/(app)/engagement/actions.ts`; inbox and DM actions in `engagement/messages/actions.ts`; people actions in `engagement/people/actions.ts`; engagement-monitor actions in `engagement/people/monitor-actions.ts`.

`optionalText(n)` means a trimmed string ≤ n, where empty becomes `null`. **Nothing in this section posts to LinkedIn**, except ENG-10, which is gated behind a permission the app does not hold.

#### ENG-01 · `draftCommentAction`
- **UI:** `/engagement` → toggle "One post" → "Suggest comments" (`engagement/comment-composer.tsx`).
- **Service:** `draftComment(ctx, input)` (`src/agents/engagement-agent.ts`) → `createCommentDrafts` (`src/services/comments.ts`).
- **Input:**
  - `postText` trimmed, 20–6000;
  - `postUrl` optionalText(2000) (parsed into a post URN when it is a LinkedIn URL);
  - `authorName` optionalText(120);
  - `authorRole` optionalText(200);
  - `angle` optionalText(2000);
  - `language` Lang;
  - `optionCount` 2 | 3 (default 2).
- **Returns:** `{ id, options }` (the draft id and the option count). No route refresh.
- **Side effects:** Claude `comment-writer`, then a humanizer/detector score per option; a `CommentDraft` (status DRAFT, options JSON, analysis); audit `comment.drafted`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate. `AI_INVALID_OUTPUT` with fewer than 2 distinct comment types.
- **MCP:** `comments_draft` · write · high `$AI`.

#### ENG-02 · `draftCommentBatchAction`
- **UI:** `/engagement` → "Several posts at once" → "Draft one comment per post".
- **Service:** `parseBatchPosts(raw)` (`src/lib/engagement/formats.ts`) → `draftCommentBatch(ctx, { posts, angle, language })`.
- **Input:**
  - `raw` ≤ 80 000 (pasted posts in the batch format);
  - `angle` optionalText(2000);
  - `language` Lang.
- **Returns:** `{ batchId, ids, warnings, missing }`.
- **Side effects:** Claude `comment-batch` (one call); `CommentDraft` rows sharing a `batchId`; audit `comment.batch_drafted`.
- **Gates:** 2–10 posts (`MAX_POSTS_PER_COMMENT_BATCH`); policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `comments_draft_batch` · write · high `$AI`. The tool should take a structured `posts[]` instead of `raw`.

#### ENG-03 · `draftFollowUpAction`
- **UI:** `/engagement` → posted draft → "Someone replied? Draft a follow-up" → "Draft follow-up" (`engagement/comment-draft-card.tsx`).
- **Service:** `draftFollowUpComment(ctx, input)`.
- **Input:**
  - `parentId` id (the comment draft that was posted);
  - `reply` trimmed, 2–3000;
  - `replierName` optionalText(120).
- **Returns:** `{ id, shouldFollowUp }`.
- **Side effects:** Claude `comment-follow-up`; a follow-up `CommentDraft` (`isFollowUp`, `parentId`); audit `comment.follow_up_drafted`.
- **Gates:** the parent must not be DISCARDED and must have a chosen text; at most 2 follow-ups per thread (`MAX_FOLLOW_UPS_PER_THREAD`); policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `comments_draft_follow_up` · write · high `$AI`.

#### ENG-04 · `selectCommentOptionAction`
- **UI:** `/engagement` → "Use this".
- **Service:** `selectCommentOption(userId, id, index)` (`src/services/comments.ts`).
- **Input:**
  - `id` id;
  - `index` int 0–5.
- **Returns:** nothing.
- **Side effects:** `CommentDraft.selectedIndex`, `selectedText` and `commentType`; publish approvals for the draft are invalidated; audit `comment.option_selected`.
- **Gates:** the draft must be editable (not posted, published or discarded); the option must exist.
- **MCP:** `comments_select_option` · write · medium.

#### ENG-05 · `editCommentAction`
- **UI:** `/engagement` → "Save edit".
- **Service:** `editCommentText(ctx, id, text)` (`src/agents/engagement-agent.ts`, a deterministic re-score with no AI) → `saveCommentEdit`.
- **Input:**
  - `id` id;
  - `text` trimmed, 1–1250.
- **Returns:** nothing.
- **Side effects:** `CommentDraft.selectedText` and `humanScore`; publish approvals invalidated; audit `comment.edited`.
- **Gates:** the draft must be editable.
- **MCP:** `comments_edit` · write · medium.

#### ENG-06 · `markCommentPostedAction`
- **UI:** `/engagement` → "I posted it".
- **Service:** `markCommentPostedManually(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** `CommentDraft.status = POSTED_MANUALLY`; audit `comment.posted_manually`.
- **Gates:** the draft must be editable and have a selected text.
- **MCP:** `comments_mark_posted` · write · medium · **HITL**: only the human knows the comment was posted.

#### ENG-07 · `discardCommentAction`
- **UI:** `/engagement` → "Discard".
- **Service:** `discardCommentDraft(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** status `DISCARDED`; audit `comment.discarded`.
- **Gates:** editable drafts only.
- **MCP:** `comments_discard` · write · medium.

#### ENG-08 · `requestCommentApprovalAction`
- **UI:** `/engagement` → "Request approval to publish via API". It is only shown when comment publishing is available, which is not the case today.
- **Service:** `requestCommentApproval(userId, id)`.
- **Input:** `id` id.
- **Returns:** `{ approvalId }`. An existing PENDING/APPROVED approval with the same hash is reused.
- **Side effects:** `Approval` (action `PUBLISH_COMMENT`, `commentDraftId`, `contentHash`); audit `approval.requested`.
- **Gates:**
  - `PERMISSION_RESTRICTED` unless the connection has the `w_member_social_feed` scope (`canPublishComments`).
  - A selected text and a `sourcePostUrn` are required.
- **MCP:** `comments_request_publish_approval` · write · medium. It fails today.

#### ENG-09 · `approveCommentAction`
- **UI:** `/engagement` → "Approve this exact text" (while the approval is PENDING).
- **Service:** `approveCommentPublication(userId, approvalId, expectedText)`.
- **Input:**
  - `approvalId` id;
  - `expectedText` ≤ 1250: the text the human saw.
- **Returns:** nothing.
- **Side effects:** `Approval` → APPROVED; `CommentDraft.status = APPROVED`; audit `approval.approved`. A stale hash → INVALIDATED and `CONFLICT`; a different `expectedText` → `CONFLICT`.
- **Gates:** row lock; hash check; PENDING only.
- **MCP:** `comments_approve_publication` · write · medium · **HITL**. Never give it to agents.

#### ENG-10 · `publishCommentAction`
- **UI:** `/engagement` → "Publish via LinkedIn API" → dialog "Publish this comment on LinkedIn?" → "Publish".
- **Service:** `publishCommentViaApi(userId, id, { confirmed })` → `createComment` (`src/lib/linkedin/comments-api.ts`).
- **Input:**
  - `id` id;
  - `confirmed` **literal `true`** (otherwise "Confirm before publishing.").
- **Returns:** `{ urn }`.
- **Side effects:**
  - **LinkedIn Comments API write.**
  - `CommentDraft` → PUBLISHED with `publishedCommentUrn`; audit `comment.publish_started` / `comment.published`.
  - On an ambiguous failure: the draft goes back to DRAFT, the approval is INVALIDATED, and audit `comment.publish_outcome_unknown`.
- **Gates:** `evaluateCommentPublish`:
  - `canPublishComments`; the `PUBLISH_COMMENT` policy (never automated);
  - connected and ownership confirmed;
  - a selected text and a `sourcePostUrn`;
  - a follow-up needs its parent published through the API;
  - an APPROVED approval with the same hash.
  - Then the rate limit `comment-publish:{userId}` 20/24 h and an atomic claim.
- **MCP:** `comments_publish` · write · high `LI` · **HITL**. **Impossible today** (no `w_member_social_feed`). Do not expose.

#### ENG-11 · `triageRepliesAction`
- **UI:** `/engagement/replies` → "Sort {N} comment(s) and suggest replies" (`engagement/replies/reply-composer.tsx`).
- **Service:** `parsePastedComments` (`src/lib/engagement/formats.ts`) or `rows` → `triageReplies(ctx, input)` → `createReplyBatch` (`src/services/replies.ts`).
- **Input:**
  - `postId` optionalText(64): one of the owner's posts;
  - `postText` optionalText(6000);
  - `threadUrl` optionalText(2000);
  - `mode` `paste | rows`;
  - `pasted?` ≤ 200 000;
  - `rows?` ≤ 60 items of `{ name 1–120, role optionalText(200), text 1–3000 }`;
  - `language` Lang.
- **Returns:** `{ batchId, counts, total }`. No route refresh.
- **Side effects:** Claude `reply-triage`; `ReplyDraft` rows (bucket, suggestions, injection flag); audit `reply.batch_triaged`.
- **Gates:** at least 1 and at most 60 comments; a post text or post is required; policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `replies_triage` · write · high `$AI`.

#### ENG-12 · `selectReplyAction`
- **UI:** `/engagement/replies` → "Use this" (`engagement/replies/reply-card.tsx`).
- **Service:** `selectReplySuggestion(userId, id, index)`.
- **Input:**
  - `id` id;
  - `index` int 0–3.
- **Returns:** nothing.
- **Side effects:** `ReplyDraft` selection; audit `reply.selected`.
- **Gates:** the reply must still be editable.
- **MCP:** `replies_select` · write · medium.

#### ENG-13 · `editReplyAction`
- **UI:** `/engagement/replies` → "Save edit".
- **Service:** `saveReplyEdit(userId, id, text)`.
- **Input:**
  - `id` id;
  - `text` trimmed, 1–1250.
- **Returns:** nothing.
- **Side effects:** `ReplyDraft` text; audit `reply.edited`.
- **Gates:** editable only.
- **MCP:** `replies_edit` · write · medium.

#### ENG-14 · `markReplyPostedAction`
- **UI:** `/engagement/replies` → "Mark as replied manually".
- **Service:** `markReplyPostedManually(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** `ReplyDraft` status; audit `reply.replied_manually`.
- **Gates:** editable only.
- **MCP:** `replies_mark_replied` · write · medium · **HITL** (an attestation).

#### ENG-15 · `discardReplyAction`
- **UI:** `/engagement/replies` → "Skip" ("Dismiss" for noise).
- **Service:** `discardReplyDraft(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** `ReplyDraft` status; audit `reply.discarded`.
- **Gates:** editable only.
- **MCP:** `replies_discard` · write · medium.

#### ENG-16 · `createLeadFromReplyAction`
- **UI:** `/engagement/replies` → "Save to People" (LEAD bucket only).
- **Service:** `createLeadFromReply(userId, id)` (`src/services/replies.ts`) → `createLead` (`src/services/leads.ts`).
- **Input:** `id` id.
- **Returns:** `{ leadId, fullName }`. An existing linked lead is returned as is.
- **Side effects:** a `Lead` (source `REPLY_TRIAGE`, notes quoting the comment); `ReplyDraft.leadId`; audit `lead.created` and `reply.lead_created`.
- **Gates:** policy `IMPORT_LEAD` (`automated: false`); ownership scoped.
- **MCP:** `replies_create_lead` · write · medium.

#### ENG-17 · `triageInboxAction`
- **UI:** `/engagement/messages` (tab "Sort my messages") → "Sort {N} conversation(s)" (`engagement/messages/inbox-import-form.tsx`).
- **Service:**
  - mode `form`: `conversationFromMessages`;
  - mode `paste`: `parseConversations` (`src/lib/engagement/formats.ts`);
  - then `triageInbox(ctx, { conversations, source, language })` (`src/agents/engagement-agent.ts`) → `importConversations` + `applyInboxTriage` (`src/services/inbox.ts`).
- **Input:**
  - `mode` `paste | form`;
  - `source` `MANUAL_PASTE | TXT_UPLOAD` (default MANUAL_PASTE; form mode forces `MANUAL_FORM`);
  - `pasted?` ≤ 400 000;
  - `form?` = `{ participantName 1–120, participantRole optionalText(200), messages: [{ fromMe: boolean, text ≤ 4000, at optionalText(40) }] (1–80 items) }`;
  - `language` Lang.
- **Returns:** `{ batchId, counts, triaged, missing, triageError }`. When the AI fails, the import is kept (status NEW) and `triageError` is set. No route refresh.
- **Side effects:** `ConversationImport` rows; Claude `inbox-triage`; bucket, summary, suggested reply and follow-up date per conversation. Audit `inbox.imported` and `inbox.triaged`.
- **Gates:** at most 40 conversations (`MAX_CONVERSATIONS_PER_IMPORT`); policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `inbox_triage` · write · high `$AI`.

#### ENG-18 · `retryInboxTriageAction`
- **UI:** `/engagement/messages` → "Retry triage ({n} not triaged)" (`engagement/messages/conversation-card.tsx`).
- **Service:** `retryInboxTriage(ctx, batchId, language)`.
- **Input:**
  - `batchId` id;
  - `language` Lang.
- **Returns:** `{ counts, triaged, missing }`.
- **Side effects:** Claude `inbox-triage` on the import's conversations that are still NEW; audit `inbox.triaged`.
- **Gates:** `CONFLICT` if everything is already triaged; policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `inbox_retry_triage` · write · high `$AI`.

#### ENG-19 · `setConversationStatusAction`
- **UI:** `/engagement/messages` → "Mark replied" (REPLIED) / "Archive" (ARCHIVED) / "Reopen" (TRIAGED).
- **Service:** `setConversationStatus(userId, id, status)`.
- **Input:**
  - `id` id;
  - `status` `REPLIED | ARCHIVED | TRIAGED`.
- **Returns:** `{ status }`.
- **Side effects:** `ConversationImport.status`; audit `inbox.replied` / `inbox.archived` / `inbox.reopened`.
- **Gates:** REPLIED on a SPAM conversation → `VALIDATION`.
- **MCP:** `inbox_set_conversation_status` · write · medium. REPLIED is a human attestation.

#### ENG-20 · `archiveSpamAction`
- **UI:** `/engagement/messages` → "Archive all spam ({n})" (no confirmation).
- **Service:** `archiveSpam(userId, batchId)`.
- **Input:** `batchId` id.
- **Returns:** `{ archived }`.
- **Side effects:** the SPAM conversations (NEW or TRIAGED) of the import → ARCHIVED; audit `inbox.spam_archived`.
- **Gates:** scoped by `userId`.
- **MCP:** `inbox_archive_spam` · write · medium.

#### ENG-21 · `saveSuggestedReplyAction`
- **UI:** `/engagement/messages` → "Save edit".
- **Service:** `saveSuggestedReply(userId, id, text)`.
- **Input:**
  - `id` id;
  - `text` trimmed, 1–8000.
- **Returns:** nothing.
- **Side effects:** `ConversationImport.suggestedReply`; audit `inbox.reply_edited`.
- **Gates:** ownership scoped.
- **MCP:** `inbox_save_reply` · write · medium.

#### ENG-22 · `createLeadFromConversationAction`
- **UI:** `/engagement/messages` → "Save to People".
- **Service:** `createLeadFromConversation(userId, id)` → `createLead`.
- **Input:** `id` id.
- **Returns:** `{ leadId, fullName }`.
- **Side effects:** a `Lead` (source `INBOX_TRIAGE`, `followUpAt` from the triage); `ConversationImport.leadId`; audit `lead.created` and `inbox.lead_created`.
- **Gates:** policy `IMPORT_LEAD`; ownership scoped.
- **MCP:** `inbox_create_lead` · write · medium.

#### ENG-23 · `deleteConversationAction`
- **UI:** `/engagement/messages` → trash "Remove conversation" (no confirmation).
- **Service:** `deleteConversation(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** `ConversationImport.deletedAt`; audit `inbox.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `inbox_delete_conversation` · write · medium.

#### ENG-24 · `draftDmAction`
- **UI:** `/engagement/messages?tab=dm` → "Write connection note" (`engagement/messages/dm-form.tsx`).
- **Service:** `draftDirectMessage(ctx, input)` (`src/agents/engagement-agent.ts`) → `createMessageDraft` (`src/services/messages.ts`).
- **Input:**
  - `recipientName` trimmed, 1–120;
  - `recipientRole` optionalText(200);
  - `recipientCompany` optionalText(200);
  - `reason` optionalText(1500);
  - `goal` optionalText(1500);
  - `purpose` `networking | sales | job | referral | other`;
  - `leadId` optionalText(64);
  - `language` Lang.
- **Returns:** `{ id, inviteChars, reasonWarning }`. No route refresh.
- **Side effects:** Claude `dm-writer`, plus `dm-invite-shorten` when the invite note is too long. A `MessageDraft` (invite note ≤ 200, first message, two follow-ups); audit `message.drafted`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate; `leadId` must be owned. **Drafts only. The `SEND_DM` and `SEND_INVITATION` policies are locked DISABLED.**
- **MCP:** `dm_draft` · write · high `$AI`.

#### ENG-25 · `editMessageAction`
- **UI:** `/engagement/messages?tab=dm` → "Save edit" (`engagement/messages/message-draft-card.tsx`).
- **Service:** `editMessageDraft(ctx, id, field, text)` → `updateMessageField(userId, id, field, text)`.
- **Input:**
  - `id` id;
  - `field` `inviteNote | firstMessage | followUp1 | followUp2`;
  - `text` trimmed, 1–8000 (`inviteNote` ≤ 200 in the service).
- **Returns:** nothing.
- **Side effects:** `MessageDraft` field; audit `message.edited`.
- **Gates:** editable drafts only.
- **MCP:** `dm_edit` · write · medium.

#### ENG-26 · `markMessageSentAction`
- **UI:** `/engagement/messages?tab=dm` → "I sent these myself".
- **Service:** `markMessageSent(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** `MessageDraft` status; audit `message.marked_sent`.
- **Gates:** editable only.
- **MCP:** `dm_mark_sent` · write · medium · **HITL** (an attestation).

#### ENG-27 · `discardMessageAction`
- **UI:** `/engagement/messages?tab=dm` → "Discard".
- **Service:** `discardMessageDraft(userId, id)`.
- **Input:** `id` id.
- **Returns:** nothing.
- **Side effects:** status DISCARDED; audit `message.discarded`.
- **Gates:** editable only.
- **MCP:** `dm_discard` · write · medium.

#### ENG-28 · `createLeadAction`
- **UI:** `/engagement/people` → "Add a person" → "Add person" (`src/components/leads/lead-form-dialog.tsx`).
- **Service:** `createLeadManually(userId, toLeadInput(input))` (`src/services/leads.ts`).
- **Input:** `LeadForm`:
  - `fullName` trimmed, 1–200;
  - `linkedinUrl?` ≤ 500 (must be on linkedin.com);
  - `company?` ≤ 200;
  - `jobTitle?` ≤ 200;
  - `industry?` ≤ 120;
  - `location?` ≤ 120;
  - `source?` `MANUAL | CSV_IMPORT | REPLY_TRIAGE | INBOX_TRIAGE | ENGAGEMENT_MONITOR | CONTENT_PLAN | OTHER`;
  - `status?` `NEW | QUALIFIED | CONTACTED | REPLIED | INTERESTED | CONVERTED | NOT_INTERESTED`;
  - `notes?` ≤ 10 000;
  - `tags?` string[] ≤ 20 items, each ≤ 40;
  - `followUpAt?` day;
  - `lastInteractionAt?` day.
- **Returns:** `{ id }`. Message: "Person saved".
- **Side effects:** a `Lead` with tags. A previously deleted lead with the same URL is restored and updated instead (audit `lead.restored`, `lead.updated`). Audit `lead.created`.
- **Gates:** policy `IMPORT_LEAD`; `CONFLICT` if an active lead has the same LinkedIn URL.
- **MCP:** `people_create` · write · medium.

#### ENG-29 · `updateLeadAction`
- **UI:** `/engagement/people` and `/engagement/people/[id]` → pencil "Edit {name}" / "Edit" → "Save changes".
- **Service:** `updateLead(userId, leadId, input)`.
- **Input:**
  - `leadId` id (the first argument);
  - `LeadForm` (as in ENG-28).
- **Returns:** `{ id }`. Message: "Person updated".
- **Side effects:** `Lead` and tags; audit `lead.updated`.
- **Gates:** ownership scoped; URL clash → `CONFLICT`.
- **MCP:** `people_update` · write · medium.

#### ENG-30 · `setLeadStatusAction`
- **UI:** `/engagement/people/[id]` → "Status" select (runs automatically) (`src/components/leads/lead-detail-actions.tsx`).
- **Service:** `setLeadStatus(userId, leadId, status)`.
- **Input:**
  - `leadId` id;
  - `status` LeadStatus.
- **Returns:** `null`.
- **Side effects:** `Lead.status`; audit `lead.status_changed`.
- **Gates:** ownership scoped.
- **MCP:** `people_set_status` · write · medium.

#### ENG-31 · `deleteLeadAction`
- **UI:** `/engagement/people(/[id])` → trash "Remove {name}" → dialog "Remove {name} from People?" → "Remove".
- **Service:** `deleteLead(userId, leadId)`.
- **Input:** `leadId` id.
- **Returns:** `null`. Message: "Removed from People".
- **Side effects:** `Lead.deletedAt`; audit `lead.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `people_delete` · write · medium.

#### ENG-32 · `logInteractionAction`
- **UI:** `/engagement/people/[id]` → "Log interaction".
- **Service:** `logLeadInteraction(userId, leadId, { note, at })`.
- **Input:**
  - `leadId` id;
  - `note` trimmed, 1–2000;
  - `at?` day.
- **Returns:** `null`. Message: "Interaction logged".
- **Side effects:** a dated line is appended to `Lead.notes`; `lastInteractionAt` is updated; audit `lead.interaction_logged`.
- **Gates:** the date may not be in the future (+1 day tolerance); the total notes must stay ≤ 10 000.
- **MCP:** `people_log_interaction` · write · medium.

#### ENG-33 · `previewLeadImportAction`
- **UI:** `/engagement/people` → "Import CSV" → "Validate" (`src/components/leads/lead-import-dialog.tsx`).
- **Service:** `previewLeadsImport(userId, csv, { dateOrder })`.
- **Input:**
  - `csv` 1 char to 2 MB;
  - `dateOrder` `MDY | DMY` (default MDY).
- **Returns:** a preview: mapped columns, candidates, errors and skips. Nothing is saved. No route refresh.
- **Side effects:** none.
- **Gates:** policy `IMPORT_LEAD`; ≤ 2000 rows; a Name column is required.
- **MCP:** `people_preview_csv_import` · read · low.

#### ENG-34 · `importLeadsAction`
- **UI:** `/engagement/people` → "Import {N} people".
- **Service:** `importLeadsCsv(userId, csv, { dateOrder })`.
- **Input:** as in ENG-33.
- **Returns:** `LeadImportReport { totalRows, toCreate, toRestore, created, restored, errors, skipped, mappedColumns, … }`.
- **Side effects:** `Lead` creates and restores (source CSV_IMPORT) and tags; audit `lead.csv_imported`.
- **Gates:** policy `IMPORT_LEAD`; ≤ 2000 rows; 2 MB.
- **MCP:** `people_import_csv` · write · medium.

#### ENG-35 · `createTagAction`
- **UI:** `/engagement/people` → "Tags" → "Add tag" (`src/components/leads/tag-manager-dialog.tsx`).
- **Service:** `createLeadTag(userId, { name, color })`.
- **Input:**
  - `name` trimmed, 1–40;
  - `color?` ≤ 20 (must be one of `TAG_COLORS`).
- **Returns:** `{ id }`. Message: "Tag created".
- **Side effects:** a `LeadTag`; audit `lead_tag.created`.
- **Gates:** unique name (`CONFLICT`); ≤ 200 tags.
- **MCP:** `tags_create` · write · medium.

#### ENG-36 · `updateTagAction`
- **UI:** `/engagement/people` → Tags → the rename input (on blur) / the colour select (on change).
- **Service:** `updateLeadTag(userId, tagId, data)`.
- **Input:**
  - `tagId` id;
  - partial `{ name?, color? }` (as in ENG-35).
- **Returns:** `null`.
- **Side effects:** `LeadTag`; audit `lead_tag.updated`.
- **Gates:** unique name.
- **MCP:** `tags_update` · write · medium.

#### ENG-37 · `deleteTagAction`
- **UI:** `/engagement/people` → Tags → trash "Delete {tag}". Confirm: "Delete the tag … It is removed from N person/people…"
- **Service:** `deleteLeadTag(userId, tagId)`.
- **Input:** `tagId` id.
- **Returns:** `null`. Message: "Tag deleted".
- **Side effects:** the `LeadTag` is deleted (people are kept); audit `lead_tag.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `tags_delete` · write · medium.

#### ENG-38 · `summarizeLeadAction`
- **UI:** `/engagement/people/[id]` → "Summarize with AI" / "Refresh summary".
- **Service:** `summarizeLead(ctx, leadId)` (`src/agents/insights-agent.ts`) → `saveLeadAiSummary` (`src/services/leads.ts`).
- **Input:** `leadId` id.
- **Returns:** `null`. Message: "AI summary updated".
- **Side effects:** Claude `lead-summary`; the `Lead` AI summary fields; audit `lead.ai_summary_generated`.
- **Gates:** policy `GENERATE_ANALYTICS`; AI gate.
- **MCP:** `people_summarize` · write · high `$AI`.

#### ENG-39 · `createEngagementImportAction`
- **UI:** `/engagement/people` (tab "Who engaged") → "Save and review" (`engagement/people/engagement-import-form.tsx`). Then the page goes to `/engagement/{id}`.
- **Service:** `createEngagementImport(userId, input)` (`src/services/engagement-monitor.ts`).
- **Input:**
  - `kind` `ENGAGERS | COMMENT_THREAD`;
  - `postUrl?` ≤ 500;
  - `postText?` ≤ 10 000;
  - `rawText` 1–100 000 (pasted "Name — Headline" lines or comment blocks);
  - `ownerName?` ≤ 120;
  - `defaultType?` `liker | commenter | reposter | unknown`.
- **Returns:** `{ id }` (the import id). Message: "Engagement saved".
- **Side effects:** an `EngagementImport` (source manual); audit `engagement.imported`.
- **Gates:** at least one person or comment must parse. Only the first 500 engagers are kept (`MAX_ENGAGERS`).
- **MCP:** `engagement_import_paste` · write · medium.

#### ENG-40 · `analyzeEngagementAction`
- **UI:** `/engagement/[id]` → "Group {N} people by fit" / "Group them again" (`engagement/[id]/import-actions.tsx`, `AnalyzeForm`).
- **Service:** `analyzeEngagementImport(ctx, importId, { icp })` (`src/agents/insights-agent.ts`) → `saveEngagementAnalysis`.
- **Input:**
  - `importId` id (the first argument);
  - `{ icp?: string ≤ 3000 }`.
- **Returns:** `{ tiers }`. Message: "Grouped by who you want to reach".
- **Side effects:** Claude `engagement-analysis`, in batches of 75, for up to 300 engagers; the `EngagementImport` analysis; audit `engagement.analysed`.
- **Gates:** policy `GENERATE_ANALYTICS`; AI gate. The ICP comes from the argument, else from the voice profile's `targetAudience`, else `VALIDATION`. `MY_COMMENTS` imports are rejected.
- **MCP:** `engagement_analyze` · write · high `$AI`.

#### ENG-41 · `addEngagerToCrmAction`
- **UI:** `/engagement/[id]` → "Save to People" (`engagement/[id]/engager-roster.tsx`).
- **Service:** `addEngagerToCrm(userId, importId, index)` → `createLead`.
- **Input:**
  - `importId` id;
  - `index` int 1–10 000 (the engager's index in the import).
- **Returns:** `{ leadId, alreadyAdded }`.
- **Side effects:** a `Lead` (source `ENGAGEMENT_MONITOR`, a note noting third-party data when the import came from Apify); audit `lead.created` and `engagement.added_to_crm`.
- **Gates:** policy `IMPORT_LEAD`; ownership scoped.
- **MCP:** `engagement_add_to_people` · write · medium.

#### ENG-42 · `deleteEngagementImportAction`
- **UI:** `/engagement/[id]` → "Delete import". Confirm: "Delete this import and its analysis? People you already saved are kept."
- **Service:** `deleteEngagementImport(userId, importId)`.
- **Input:** `importId` id.
- **Returns:** `null`. Message: "Import deleted".
- **Side effects:** a **hard delete** of the `EngagementImport`; audit `engagement.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `engagement_delete_import` · write · medium.

#### ENG-43 · `checkThreadAction`
- **UI:** `/engagement/people?tab=threads` ("Threads you joined") → "Check thread" (`engagement/people/thread-check-form.tsx`).
- **Service:** `checkThread(ctx, input)` (`src/agents/insights-agent.ts`) → `classifyThreadStage` + `saveThreadCheck` (`src/services/engagement-monitor.ts`).
- **Input:**
  - `postUrl?` ≤ 500;
  - `postAuthor` trimmed, 1–120;
  - `postAuthorHeadline?` ≤ 300;
  - `postText?` ≤ 10 000;
  - `myComment` trimmed, 1–3000;
  - `commentedAt` a parseable date;
  - `authorReply?` ≤ 3000;
  - `authorRepliedAt?` `""` | a date (required when there is a reply, and not before `commentedAt`);
  - `myRepliesInThread` int 0–20 (default 0);
  - `authorDeletedReply` boolean (default false);
  - `language` Lang (default EN).
- **Returns:** `{ id, stage, draft }`. `draft` is null unless a follow-up was written.
- **Side effects:** an `EngagementImport` (kind `MY_COMMENTS`); audit `engagement.thread_checked`. Only when the author replied and the thread is still in its reply window: Claude `thread-follow-up`.
- **Gates:** times may not be in the future. Policy `GENERATE_CONTENT` and the AI gate apply only when a follow-up is drafted.
- **MCP:** `engagement_check_thread` · write · medium (high `$AI` when it drafts).

#### ENG-44 · `fetchViaApifyAction`
- **UI:** `/engagement/people?tab=apify` → "Fetch via Apify". The checkbox "This is my own post…" must be ticked (`engagement/people/apify-fetch-form.tsx`).
- **Service:** `fetchEngagementViaApify(userId, input)` (`src/services/engagement-monitor.ts`) → `fetchPostEngagers` / `fetchPostComments` (`src/lib/integrations/apify.ts`) → `createFetchedEngagementImport`.
- **Input:**
  - `kind` `ENGAGERS | COMMENT_THREAD`;
  - `postUrl` trimmed, 1–500 (an `https://www.linkedin.com/` URL);
  - `ownPostConfirmed` boolean (must be true);
  - `maxItems` int 1–200 (default 50);
  - `ownerName?` ≤ 120.
- **Returns:** `{ id }`. Message: "Fetched via Apify (third-party data)".
- **Side effects:** **paid Apify actor run(s)**, never retried automatically. An `EngagementImport` (source APIFY, with the estimated cost); audit `engagement.fetched_third_party`.
- **Gates:**
  - `ownPostConfirmed`.
  - `assertApifyUsable`: `APIFY_TOKEN` configured, a compliance review recorded, and the integration enabled. Otherwise `PERMISSION_RESTRICTED` / `CONFIG_MISSING`.
  - Rate limit `apify:{userId}` 10/h.
- **MCP:** `engagement_fetch_apify` · write · high `$API`. Keep it human-triggered (§5).

### 2.4 Profile

`saveProfileAction`, `scoreProfileAction`, `readProfilePdfAction` and `acceptProfileSectionAction` are in `src/app/(app)/profile/actions.ts`. The voice and career-facts actions live in `src/app/(app)/settings/actions.ts`, but their UI is under `/profile`.

#### PRF-01 · `saveProfileAction`
- **UI:** `/profile` → "Save without analyzing". It also runs automatically before scoring when there are unsaved edits (`profile/profile-workspace.tsx`).
- **Service:** `saveProfile(userId, input)` (`src/services/profile.ts`).
- **Input:** any of the `PROFILE_FIELDS`, each a string ≤ 20 000 | null | undefined:
  - `linkedinProfileUrl`, `headline`, `about`, `currentRole`, `experience`;
  - `featured`, `banner`, `photoNotes`, `skills`, `recommendations`;
  - `activityNotes`, `contactInfo`, `positioning`, `targetAudience`, `brandGoals`.
  - The service applies per-field caps (`PROFILE_FIELD_LIMITS`), and the URL must start with `https://`.
- **Returns:** `{ updatedAt }`.
- **Side effects:** `UserProfile` upsert (the app's stored copy, **not LinkedIn**); audit `profile.saved`.
- **Gates:** ownership by `userId`.
- **MCP:** `profile_save` · write · medium.

#### PRF-02 · `scoreProfileAction`
- **UI:** `/profile` → "Analyze My Profile".
- **Service:** `optimizeProfile(ctx, { language })` (`src/agents/profile-agent.ts`) → `createProfileAnalysis` (`src/services/profile.ts`).
- **Input:** `language?` Lang.
- **Returns:** `{ analysisId, score, rescore, missingKeywords }` (a count).
- **Side effects:** Claude `profile-optimizer`; a `ProfileAnalysis` row (rubric, rewrites, keywords); audit `profile.analyzed`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate. The headline and about must be saved first (`VALIDATION`).
- **MCP:** `profile_score` · write · high `$AI`.

#### PRF-03 · `readProfilePdfAction`
- **UI:** `/profile` → "Upload LinkedIn PDF" (`src/components/profile/pdf-import.tsx`). It runs automatically after the `POST /api/assets` upload.
- **Service:** `readProfilePdf(ctx, assetId)` (`src/agents/profile-agent.ts`) → `loadPdfSource` (`src/services/repurpose.ts`).
- **Input:** `assetId` trimmed, 1–64 (an owned PDF asset ≤ 24 MB).
- **Returns:** `{ sections, fields, truncated, notes }`. **Nothing is saved**: the form is prefilled for review. No route refresh.
- **Side effects:** Claude `profile-pdf-reader` with the PDF attached; audit `profile.pdf_read`. The uploaded asset is always discarded (`discardProfilePdf`, in `finally`).
- **Gates:** policy `GENERATE_CONTENT`; AI gate. `VALIDATION` if the PDF is not LinkedIn's "Save to PDF" export.
- **MCP:** `profile_read_pdf` · read · high `$AI`.

#### PRF-04 · `acceptProfileSectionAction`
- **UI:** `/profile` → rewrites panel → "Accept into my stored profile" (`src/components/profile/rewrites-panel.tsx`).
- **Service:** `acceptProfileSection(userId, { analysisId, section, text })`.
- **Input:**
  - `analysisId` id;
  - `section` `headline | about | currentRole | experience | featured | banner | skills | positioning | targetAudience`;
  - `text` ≤ 20 000 (headline ≤ 220, about ≤ 2600 in the service).
- **Returns:** `{ section }`.
- **Side effects:** updates **only the stored copy**, `UserProfile[section]`. **LinkedIn is never changed.** Audit `profile.section_accepted`.
- **Gates:** the analysis must be owned; the text must be non-empty.
- **MCP:** `profile_accept_section` · write · medium.

#### PRF-05 · `generateVoiceAction`
- **UI:** `/profile/voice` → "Write my voice.md from these" / "Regenerate voice.md" (`profile/voice/voice-editor.tsx`).
- **Service:** `generateVoiceProfile(userId, { samples, answers })` (`src/services/settings.ts`).
- **Input:**
  - `samples` string[] 3–8 items, each ≤ 6000 (the owner's own posts);
  - `answers` record<string, string ≤ 1000>.
- **Returns:** `{ version, gaps }`.
- **Side effects:** Claude `voice-profile`; `VoiceProfile` upsert (with a version bump); the `VoiceSample` rows are replaced; audit `voice.generated`.
- **Gates:** policy `GENERATE_CONTENT` (`automated: false`); AI gate; ≥ 3 samples.
- **MCP:** `voice_generate` · write · high `$AI`.

#### PRF-06 · `saveVoiceAction`
- **UI:** `/profile/voice` → "Save voice profile".
- **Service:** `saveVoiceProfile(userId, input)`.
- **Input:**
  - `voiceMarkdown` ≤ 20 000;
  - `tone` ≤ 200 | null;
  - `sentenceLength` ≤ 100 | null;
  - `preferredVocabulary`, `wordsToAvoid`, `languagePreferences`, `positions`, `proofPoints`: string[] ≤ 50 items, each ≤ 200;
  - `professionalBackground` ≤ 2000 | null;
  - `targetAudience` ≤ 500 | null;
  - `brandingObjectives` ≤ 1000 | null;
  - `whatISell` ≤ 500 | null;
  - `emojiPolicy` ≤ 100 | null;
  - `contractions` ≤ 100 | null;
  - `offLimits` ≤ 2000 | null.
- **Returns:** `{ version }`. Message: "Voice profile saved."
- **Side effects:** `VoiceProfile`; audit `voice.updated`. This context feeds most prompts.
- **Gates:** ownership by `userId`.
- **MCP:** `voice_save` · write · medium.

#### PRF-07 · `saveStoryAction`
- **UI:** `/profile/facts` → "Save fact" (`profile/facts/career-facts.tsx`).
- **Service:** `saveStory(userId, story, id?)`.
- **Input:**
  - `id?` (present = update);
  - `kind` `ROLE | RECEIPT | TURNING_POINT | SCAR | POSITION`;
  - `title` trimmed, 1–200;
  - `body` trimmed, 1–4000;
  - `numbers?` ≤ 500 | null;
  - `tags?` string[] ≤ 10 items, each ≤ 40.
- **Returns:** nothing. Message: "Story saved."
- **Side effects:** `StoryBankEntry` create or update. Audit `story.created` on create only.
- **Gates:** an update must target an owned, non-deleted entry. The `id` field is not validated by zod; it is used for lookup only.
- **MCP:** `facts_save` · write · medium.

#### PRF-08 · `deleteStoryAction`
- **UI:** `/profile/facts` → trash "Delete this fact" (no confirmation).
- **Service:** `deleteStory(userId, id)`.
- **Input:** `id` string ≥ 1.
- **Returns:** nothing. Message: "Story removed."
- **Side effects:** `StoryBankEntry.deletedAt`. **No audit entry.**
- **Gates:** ownership scoped.
- **MCP:** `facts_delete` · write · medium.

#### PRF-09 · `nextQuestionAction`
- **UI:** `/profile/facts` → "Start interview" / "Next question".
- **Service:** `nextInterviewQuestion(userId, transcript)`.
- **Input:** `transcript` = `[{ q ≤ 1000, a ≤ 6000 }]`, ≤ 40 items (the last 12 are used).
- **Returns:** the `story-interview-question` prompt output (the next question). Nothing is stored. No route refresh.
- **Side effects:** Claude `story-interview-question`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `facts_next_interview_question` · read · high `$AI`.

#### PRF-10 · `captureAnswerAction`
- **UI:** `/profile/facts` → "Save answer".
- **Service:** `captureInterviewAnswer(userId, { question, answer, alreadyPressed })`.
- **Input:**
  - `question` ≤ 1000;
  - `answer` 1–6000;
  - `alreadyPressed` boolean.
- **Returns:** `{ saved, isSoft, followUp }`. `followUp` is null when `alreadyPressed`.
- **Side effects:** Claude `story-interview-capture`; one `StoryBankEntry` per extracted fact (audit `story.created`); off-limits topics may be appended to `VoiceProfile.offLimits`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `facts_capture_answer` · write · high `$AI`.

### 2.5 Settings and integrations

#### SET-01 · `updateSettingsAction`
- **UI:** `/settings` → "Save preferences" (`settings/general-forms.tsx`).
- **Action:** `src/app/(app)/settings/actions.ts`.
- **Service:** `updateSettings(userId, input)` (`src/services/settings.ts`).
- **Input:** all required; nullable where noted:
  - `timezone` 1–64 (a valid IANA zone);
  - `defaultLanguage` Lang;
  - `defaultTone` ≤ 80 | null;
  - `linkedinHandle` ≤ 80 | null;
  - `aiModel` ≤ 64 | null (must match `^claude-[a-z0-9-]+$`);
  - `aiEffort` `low | medium | high | xhigh | max`;
  - `monthlyAiBudgetUsd` 0–100 000 | null;
  - `maxPublishesPerDay` int 1–20;
  - `linkedinPublishApi` `POSTS | UGC`;
  - `ugcFallbackOnDenied` boolean.
- **Returns:** nothing. Message: "Settings saved."
- **Side effects:** `UserSettings` update; audit `settings.updated` with the list of changed keys.
- **Gates:** validation only.
- **MCP:** `settings_update` · write · medium · **HITL**. It contains the cost and publishing safety limits (budget, daily cap, publish API). Expose at most a read (`getSettings`).

#### SET-02 · `changePasswordAction`
- **UI:** `/settings` → "Update password".
- **Service:** `changePassword(userId, current, next)`.
- **Input:**
  - `current` ≥ 1;
  - `next` ≥ 12;
  - `confirm` (must equal `next`).
- **Returns:** nothing. Message: "Password changed." No route refresh.
- **Side effects:** `User.passwordHash`; audit `auth.password_changed`.
- **Gates:** the current password is verified; `validatePasswordStrength`.
- **MCP:** do not expose.

#### SET-03 · `setPolicyAction`
- **UI:** `/settings/policies` → per-row mode select, which runs automatically on change (`settings/policies/policy-table.tsx`).
- **Service:** `setPolicyMode(userId, action, mode)` (`src/services/policies.ts`).
- **Input:**
  - `action`: one of the 13 `PolicyAction` values (§0.4);
  - `mode` `AUTOMATIC | APPROVAL_REQUIRED | MANUAL_ONLY | DISABLED`.
- **Returns:** nothing. Message: "Policy updated."
- **Side effects:** `ActionPolicy` upsert; audit `policy.updated` `{ from, to, external }`.
- **Gates:** the mode must be in the action's `allowedModes` (`VALIDATION` with the locked reason).
- **MCP:** do not expose. Agents must never raise their own permissions. Expose `listPolicies` read-only.

#### SET-04 · `generateAdvocacyAction`
- **UI:** `/settings/advocacy` → "Generate plan" (`settings/advocacy/advocacy-planner.tsx`).
- **Service:** `generateAdvocacyPlan(userId, input)`.
- **Input:**
  - `organizationName` trimmed, 1–200;
  - `teamSize` int 1–1000;
  - `goal` trimmed, 1–1000;
  - `currentState` trimmed, 1–1000;
  - `brandConstraints` ≤ 2000.
- **Returns:** `{ id }`.
- **Side effects:** Claude `employee-advocacy`; an `AdvocacyPlan` row (planning only); audit `advocacy.plan_generated`.
- **Gates:** policy `GENERATE_CONTENT`; AI gate.
- **MCP:** `advocacy_generate_plan` · write · high `$AI`.

#### SET-05 · `confirmOwnershipAction`
- **UI:** `/integrations` → "Yes, this is my personal profile" (`integrations/integrations-client.tsx`).
- **Action:** `src/app/(app)/integrations/actions.ts`.
- **Service:** `confirmOwnership(userId, accountId)` (`src/services/linkedin-connection.ts`).
- **Input:** `accountId` 1–64 (the `ConnectedAccount` id, from `getConnectionStatus().accountId`).
- **Returns:** nothing.
- **Side effects:** `ConnectedAccount.ownershipConfirmedAt`; audit `linkedin.ownership_confirmed`. **This is one of the conditions of `canPublish`.**
- **Gates:** the account must be owned and not DISCONNECTED.
- **MCP:** do not expose. Only the human can attest that the profile is theirs.

#### SET-06 · `linkedinHealthCheckAction`
- **UI:** `/integrations` → "Check connection".
- **Service:** `runHealthCheck(userId)`.
- **Input:** none.
- **Returns:** `{ status, detail }`.
- **Side effects:** a **LinkedIn OAuth token introspection call** (no post, no profile change); `ConnectedAccount` status, `expiresAt` and last-check fields; `Integration` (LINKEDIN) status; audit `linkedin.health_checked`.
- **Gates:** `NOT_FOUND` when not connected. **This action has no rate limit**; the HTTP status route limits checks to 20/h.
- **MCP:** `linkedin_health_check` · write · medium. Prefer the read-only `getConnectionStatus` for agents.

#### SET-07 · `disconnectLinkedInAction`
- **UI:** `/integrations` → "Disconnect" → dialog "Disconnect LinkedIn?" → "Disconnect".
- **Service:** `disconnect(userId)`.
- **Input:** none.
- **Returns:** `{ disconnected }`.
- **Side effects:** in one transaction:
  - the encrypted tokens (`OAuthCredential`) are deleted;
  - `ConnectedAccount` → DISCONNECTED (ownership cleared);
  - every PENDING `PUBLISH_POST` job is cancelled;
  - SCHEDULED posts go back to APPROVED;
  - `Integration` LINKEDIN → AUTHORIZATION_REQUIRED and disabled;
  - an audit row `linkedin.disconnected`.
- **Gates:** session only.
- **MCP:** do not expose (destructive; reconnecting needs the browser OAuth flow).

#### SET-08 · `checkAnthropicAction`
- **UI:** `/integrations` → "Check API key".
- **Service:** `checkAnthropic(userId)` (`src/services/integrations.ts`).
- **Input:** none.
- **Returns:** `{ ok: true, model }`.
- **Side effects:** Anthropic `models.retrieve` (no tokens are generated); `Integration` (ANTHROPIC) status through `recordCheck`; audit `integration.checked`.
- **Gates:** `CONFIG_MISSING` without a key; `PROVIDER_ERROR` on failure.
- **MCP:** `integrations_check_anthropic` · write · medium.

#### SET-09 · `sandboxTestPostAction`
- **UI:** `/integrations` → "Publish a test post…" → dialog "Publish a connections-only test post?" with the typed phrase **"PUBLISH TEST POST"** → "Publish test post" (`integrations/sandbox-test-card.tsx`).
- **Service:** `publishSandboxTestPost(userId, confirmation)` (`src/services/sandbox-test.ts`).
- **Input:** `confirmation` ≤ 40. It must equal `TEST_CONFIRMATION` = `"PUBLISH TEST POST"`.
- **Returns:** `{ url, api }`.
- **Side effects:**
  - **A real LinkedIn post** with fixed text and **CONNECTIONS** visibility, sent through the Posts API (or UGC, or the UGC fallback after a permission denial when `ugcFallbackOnDenied`).
  - `Integration` LINKEDIN `config.lastTestPost`.
  - Audit `sandbox.test_post_published` / `sandbox.test_post_failed`.
- **Gates:** the typed confirmation; rate limit `sandbox:{userId}` 3/24 h; `canPublish`.
- **MCP:** do not expose.

#### SET-10 · `deleteSandboxTestPostAction`
- **UI:** `/integrations` → "Delete the test post" (no confirmation).
- **Service:** `deleteSandboxTestPost(userId)`.
- **Input:** none.
- **Returns:** nothing. Message: "Test post deleted on LinkedIn."
- **Side effects:** a **LinkedIn API `DELETE /rest/posts/{urn}`** for the stored test post; `lastTestPost` is cleared; audit `sandbox.test_post_deleted`.
- **Gates:** `NOT_FOUND` when there is no test post; `PERMISSION_RESTRICTED` when not connected.
- **MCP:** do not expose.

#### SET-11 · `recordApifyReviewAction`
- **UI:** `/integrations` and `/engagement/people?tab=apify` → the checkbox "I reviewed the data access, cost, privacy…" → "Save compliance review" / "Withdraw review" (`src/components/integrations/apify-card.tsx`).
- **Action:** `src/app/(app)/engagement/people/apify-actions.ts`.
- **Service:** `recordApifyComplianceReview(userId, { reviewed, notes })` (`src/lib/integrations/apify.ts`).
- **Input:**
  - `reviewed` boolean;
  - `notes` ≤ 4000 (≥ 20 characters when `reviewed`).
- **Returns:** `{ reviewed }`. Message: "Compliance review saved".
- **Side effects:** `Integration` (APIFY) upsert with `complianceReviewedAt` and `complianceNotes`. Withdrawing also disables the integration. Audit `integration.apify.compliance_reviewed` / `integration.apify.compliance_withdrawn`.
- **Gates:** validation only.
- **MCP:** do not expose. The owner's compliance attestation.

#### SET-12 · `setApifyEnabledAction`
- **UI:** the same card → switch "Enable Apify fetches", which runs automatically on toggle.
- **Action:** `engagement/people/apify-actions.ts`.
- **Service:** `setApifyEnabled(userId, enabled)` (`src/lib/integrations/apify.ts`).
- **Input:** `enabled` boolean (a plain argument).
- **Returns:** `{ enabled }`.
- **Side effects:** `Integration` (APIFY) `enabled` and `status`; audit `integration.apify.enabled` / `integration.apify.disabled`.
- **Gates:** enabling requires `APIFY_TOKEN` **and** a recorded review (`PERMISSION_RESTRICTED`).
- **MCP:** do not expose. It turns on a paid third-party scraper.

#### SET-13 · `markAllReadAction`
- **UI:** none live. "Mark all read" in `overview/dashboard-client.tsx` is behind `/overview`, which redirects.
- **Action:** `src/app/(app)/overview/actions.ts`.
- **Service:** `markNotificationsRead(userId)` (`src/services/notifications.ts`).
- **Input:** none. The service also accepts optional `ids`, which the action does not pass.
- **Returns:** nothing.
- **Side effects:** `Notification.readAt` on every unread notification. **No audit entry.**
- **Gates:** scoped by `userId`.
- **MCP:** `notifications_mark_read` · write · medium.

### 2.6 Analytics

All actions are in `src/app/(app)/analytics/actions.ts`. The services are in `src/services/metrics-import.ts`, `src/services/analytics.ts`, `src/services/reports.ts`, `src/services/content-audit.ts` and `src/agents/insights-agent.ts`.

The metric fields (`METRIC_FIELDS`) are `impressions`, `membersReached`, `reactions`, `comments`, `reposts`, `saves`, `sends` and `followerCount`. A blank value is stored as null ("not available"), never as zero.

#### ANA-01 · `recordMetricsAction`
- **UI:** `/analytics/metrics` → "Enter metrics" → "Save snapshot" (`src/components/analytics/metrics-entry-dialog.tsx`).
- **Service:** `parseMetricNumber` (per field) → `recordMetricSnapshot(userId, input)`.
- **Input:**
  - `target` = `{ kind: "post" | "imported", id }`;
  - `values` record<string, string ≤ 30>: whole non-negative numbers as text, keyed by the metric fields;
  - `capturedAt?` day;
  - `notes?` ≤ 1000.
- **Returns:** `{ id }` (the snapshot id). Message: "Metrics saved".
- **Side effects:** a `PostMetricSnapshot` (source MANUAL); audit `metrics.recorded`.
- **Gates:**
  - At least one metric.
  - `capturedAt` not more than 1 day in the future.
  - An app post must be PUBLISHED or have a `publishedAt` (`CONFLICT`). An imported post must be owned.
- **MCP:** `metrics_record_snapshot` · write · medium.

#### ANA-02 · `deleteSnapshotAction`
- **UI:** **no caller.**
- **Service:** `deleteMetricSnapshot(userId, snapshotId)`.
- **Input:** `snapshotId` id.
- **Returns:** `null`. Message: "Snapshot deleted".
- **Side effects:** a **hard delete** of the `PostMetricSnapshot`; audit `metrics.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `metrics_delete_snapshot` · write · medium.

#### ANA-03 · `createImportedPostAction`
- **UI:** `/analytics/metrics` → "Add a past post" → "Add post" (`src/components/analytics/imported-post-dialog.tsx`).
- **Service:** `createImportedPost(userId, input)`.
- **Input:**
  - `text` ≤ 10 000 (default "");
  - `externalUrl?` ≤ 500;
  - `publishedAt?` day;
  - `format?` `"" | TEXT | IMAGE | VIDEO | DOCUMENT`;
  - `theme?` ≤ 120;
  - `hookFormulaId?` `""` | int 1–50 (coerced; the service rejects unknown formulas).
- **Returns:** `{ id }`. Message: "Past post added".
- **Side effects:** an `ImportedPost` (source MANUAL); audit `imported_post.created`.
- **Gates:** a text or a URL is required; the URL is validated; a duplicate URL → `CONFLICT`.
- **MCP:** `imported_posts_create` · write · medium.

#### ANA-04 · `updateImportedPostAction`
- **UI:** `/analytics/metrics` → "Edit" → "Save".
- **Service:** `updateImportedPost(userId, id, input)`.
- **Input:**
  - `postId` id (argument);
  - the same fields as ANA-03.
- **Returns:** `null`. Message: "Post updated".
- **Side effects:** `ImportedPost`; audit `imported_post.updated`.
- **Gates:** ownership scoped; a URL clash → `CONFLICT`.
- **MCP:** `imported_posts_update` · write · medium.

#### ANA-05 · `deleteImportedPostAction`
- **UI:** `/analytics/metrics` → trash "Remove this past post". Confirm: "Remove this past post and keep it out of analytics and audits?"
- **Service:** `deleteImportedPost(userId, id)`.
- **Input:** `postId` id.
- **Returns:** `null`. Message: "Post removed".
- **Side effects:** `ImportedPost.deletedAt`; audit `imported_post.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `imported_posts_delete` · write · medium.

#### ANA-06 · `previewMetricsCsvAction`
- **UI:** `/analytics/metrics` → CSV import → "Validate" (`src/components/analytics/metrics-csv-import.tsx`).
- **Service:** `parsePostAnalyticsCsv(csv, { dateOrder })`. This is a pure parse that never touches the user's data.
- **Input:**
  - `csv` 1 char to 2 MB;
  - `dateOrder` `MDY | DMY` (default MDY);
  - `capturedAt?` day;
  - `fileName?` ≤ 200.
- **Returns:** `{ totalRows, posts, withMetrics, errors, warnings, mappedColumns, unmappedColumns, sample }` (up to 8 rows: row, url, text[0..80], publishedAt, metrics). No route refresh.
- **Side effects:** none.
- **Gates:** session only. ≤ 2000 rows; a post URL or text column and at least one metric column are required.
- **MCP:** `metrics_preview_csv` · read · low.

#### ANA-07 · `importMetricsCsvAction`
- **UI:** `/analytics/metrics` → "Import {N} posts".
- **Service:** `importPostAnalyticsCsv(userId, csv, { dateOrder, capturedAt, fileName })`.
- **Input:** as in ANA-06.
- **Returns:** `AnalyticsImportResult`: the preview fields plus `postsInFile`, `createdImportedPosts`, `updatedImportedPosts`, `matchedAppPosts`, `snapshotsCreated` and `postsWithoutMetrics`.
- **Side effects:** `ImportedPost` creates and updates. Rows whose URL or URN matches an app post attach to that `Post`. One `PostMetricSnapshot` per post (source CSV_IMPORT). Audit `metrics.csv_imported`.
- **Gates:** as in ANA-06. No policy check.
- **MCP:** `metrics_import_csv` · write · medium.

#### ANA-08 · `runContentAuditAction`
- **UI:** `/analytics/audit` → "Run content audit" / "Run a new audit" (`src/components/analytics/run-audit-button.tsx`).
- **Service:** `runContentAudit(ctx, { from, to })` (`src/agents/insights-agent.ts`) → `buildAuditDataset` / `computeAudit` / `saveContentAuditReport` (`src/services/content-audit.ts`).
- **Input:**
  - `from?` day;
  - `to?` day (inclusive).
- **Returns:** `{ id }` (the `Report` id). Message: "Content audit saved as a report".
- **Side effects:** Claude `content-audit` runs **unless** the data is too thin (`confidence = INSUFFICIENT`). In that case the report is saved with `aiSkippedReason` and no AI call. A `Report` row; audit `report.content_audit_generated`.
- **Gates:** policy `GENERATE_ANALYTICS`; AI gate; at least one published or imported post is required (`VALIDATION`).
- **MCP:** `analytics_run_content_audit` · write · high `$AI`.

#### ANA-09 · `generateReportAction`
- **UI:** `/analytics/reports` → "Weekly report now" / "Monthly report now".
- **Service:** `generateReportNow(userId, periodDays)` (`src/services/analytics.ts`) → `generatePerformanceReport` (`src/services/reports.ts`).
- **Input:** `periodDays` `7 | 30` (a plain argument).
- **Returns:** `{ id }`. Message: "Report generated".
- **Side effects:** computed statistics only (posts, publishing success rate, AI spend, imported metrics), **no AI call**. A `Report` row; audit `report.generated`.
- **Gates:** policy `GENERATE_ANALYTICS`.
- **MCP:** `analytics_generate_report` · write · medium.

### 2.7 Automations

All actions are in `src/app/(app)/automations/actions.ts`. The services are in `src/services/workflows/crud.ts` and `engine.ts`, with step execution in `src/agents/workflow-agent.ts`.

- **Trigger types:** `MANUAL | SCHEDULE | APPROVED_DRAFT | CALENDAR_EVENT | WEEKLY_REPORT | EXPIRING_CONNECTION | WORKFLOW_COMPLETED`.
- **Step action types:** `GENERATE_IDEAS | GENERATE_PLAN | GENERATE_DRAFTS | HUMANIZE | AUDIT | CREATE_DRAFT | REQUEST_APPROVAL | SCHEDULE_APPROVED | PUBLISH | GENERATE_REPORT | NOTIFY | CHECK_CONNECTION`.
- **How steps run:** with `automated: true`, so `MANUAL_ONLY` policies block them. `REQUEST_APPROVAL` uses actor `WORKFLOW` and sends a notification. `SCHEDULE_APPROVED` → `schedulePost({ scheduledBy: "WORKFLOW" })`. `PUBLISH` → `publishPost({ trigger: "WORKFLOW" })`, and is skipped unless `allowAutoPublish` is on and `PUBLISH_POST` is AUTOMATIC.

#### AUT-01 · `createFromTemplateAction`
- **UI:** `/automations` → "Use template" on a template card (`automations/automations-client.tsx`).
- **Service:** `createFromTemplate(userId, key, timezone)` → `createWorkflow`.
- **Input:** `key` 1–60. The keys in `WORKFLOW_TEMPLATES` (`src/services/workflows/templates.ts`) are `weekly-content-engine`, `schedule-approved`, `daily-calendar-drafts`, `weekly-report` and `connection-expiry`.
- **Returns:** `{ id }` (the workflow id). No route refresh.
- **Side effects:** an `AutomationWorkflow` (**`enabled: false`, `allowAutoPublish: false`**) with its `WorkflowStep`s; a cron trigger gets the owner's timezone; audit `workflow.created`.
- **Gates:** unknown key → `NOT_FOUND`.
- **MCP:** `workflows_create_from_template` · write · medium.

#### AUT-02 · `createBlankAction`
- **UI:** `/automations` → "Blank workflow".
- **Service:** `createWorkflow(userId, { name: "New workflow", triggerType: "MANUAL", steps: [NOTIFY] })`.
- **Input:** none.
- **Returns:** `{ id }`. No route refresh.
- **Side effects:** the same as AUT-01.
- **Gates:** none.
- **MCP:** `workflows_create_blank` · write · medium.

#### AUT-03 · `saveWorkflowAction`
- **UI:** `/automations/[id]` → "Save" (`automations/[id]/workflow-builder.tsx`).
- **Service:** `updateWorkflow(userId, workflowId, input)`.
- **Input:**
  - `workflowId` id;
  - `workflow` =
    - `name` trimmed, 1–120;
    - `description` ≤ 1000 | null;
    - `triggerType`;
    - `triggerConfig` record;
    - `conditions` record;
    - `steps`: 1–20 items of `{ actionType, name? ≤ 120 | null, config record, onFailure STOP | CONTINUE | RETRY, maxRetries int 0–5 }`.
- **Returns:** nothing. Message: "Workflow saved."
- **Side effects:** the steps are replaced, the workflow updated, and an audit row `workflow.updated` written in the same transaction.
- **Gates:**
  - Per-step config and trigger config are validated (`validateSteps`, `validateTrigger`): SCHEDULE needs a cron; WORKFLOW_COMPLETED needs `sourceWorkflowId`.
  - `CONFLICT` while an execution is running.
- **MCP:** `workflows_save` · write · medium · **HITL** when the steps include `SCHEDULE_APPROVED` or `PUBLISH`.

#### AUT-04 · `setEnabledAction`
- **UI:** `/automations/[id]` → switch "Enabled", which runs automatically on toggle.
- **Service:** `setWorkflowEnabled(userId, workflowId, enabled)`.
- **Input:**
  - `workflowId` id;
  - `enabled` boolean.
- **Returns:** nothing. Message: "Workflow enabled." / "Workflow disabled."
- **Side effects:** `AutomationWorkflow.enabled` and `nextRunAt`; audit `workflow.enabled` / `workflow.disabled`.
- **Gates:** ownership scoped.
- **MCP:** `workflows_set_enabled` · write · medium · **HITL**: enabling starts unattended runs that spend money.

#### AUT-05 · `setPausedAction`
- **UI:** `/automations/[id]` → "Pause" / "Resume" (only when enabled).
- **Service:** `setWorkflowPaused(userId, workflowId, paused)`.
- **Input:**
  - `workflowId` id;
  - `paused` boolean.
- **Returns:** nothing. Message: "Workflow paused." / "Workflow resumed."
- **Side effects:** status `PAUSED` / `ACTIVE` and `nextRunAt`; audit `workflow.paused` / `workflow.resumed`.
- **Gates:** ownership scoped.
- **MCP:** `workflows_set_paused` · write · medium. Pausing is always safe.

#### AUT-06 · `setAutoPublishAction` (automations)
- **UI:** `/automations/[id]` → "Enable automatic publishing…" → dialog with the typed phrase **"ENABLE AUTO-PUBLISH"** → "Enable"; or "Disable automatic publishing" (no confirmation).
- **Service:** `setAutoPublish(userId, workflowId, allow, confirmation)` (`src/services/workflows/crud.ts`).
- **Input:**
  - `workflowId` id;
  - `allow` boolean;
  - `confirmation?` string. Not validated by zod; when `allow` is true it must equal `"ENABLE AUTO-PUBLISH"`.
- **Returns:** nothing.
- **Side effects:** `AutomationWorkflow.allowAutoPublish`; audit `workflow.auto_publish_enabled` / `workflow.auto_publish_disabled`.
- **Gates:** the typed confirmation. Publishing still needs `PUBLISH_POST = AUTOMATIC` and an approved current version.
- **MCP:** do not expose enabling. Disabling may be exposed as a safety tool.

#### AUT-07 · `deleteWorkflowAction`
- **UI:** `/automations/[id]` → trash "Delete workflow" (no confirmation).
- **Service:** `deleteWorkflow(userId, workflowId)`.
- **Input:** `workflowId` id.
- **Returns:** nothing. Message: "Workflow deleted." No route refresh.
- **Side effects:** soft delete (`deletedAt`), `enabled: false`, `nextRunAt: null`; audit `workflow.deleted`.
- **Gates:** ownership scoped.
- **MCP:** `workflows_delete` · write · medium.

#### AUT-08 · `runNowAction`
- **UI:** `/automations/[id]` → "Run now".
- **Service:** `startExecution(userId, workflowId, { triggerType: "MANUAL", triggeredBy: "USER" })` (`src/services/workflows/engine.ts`). Then:
  - with Trigger.dev configured (`triggerEnabled()`), the run is queued in the background;
  - otherwise `processExecution(executionId, { budgetMs: 200_000 })` runs inline, and leftover steps continue through the dispatcher.
- **Input:** `workflowId` id.
- **Returns:** `{ executionId, status }`. `status` is "QUEUED", or the inline result status.
- **Side effects:**
  - A `WorkflowExecution` and its `WorkflowExecutionLog`s; audit `workflow.execution_queued`.
  - Then **every step's effects**: Claude calls, drafts, approval requests (with notifications), scheduling, and possibly LinkedIn publishing.
  - Audit `workflow.execution_succeeded` / `workflow.execution_failed`, plus a failure notification.
- **Gates:**
  - A USER trigger **runs even when the workflow is disabled or paused**.
  - `CONFLICT` when an execution is already QUEUED or RUNNING; `VALIDATION` without steps.
  - Each step applies its own policy (`automated: true`) and the AI gate.
- **MCP:** `workflows_run_now` · write · high `$AI` (plus `LI` when the workflow has PUBLISH or SCHEDULE_APPROVED and auto-publish is allowed).

#### AUT-09 · `cancelExecutionAction`
- **UI:** `/automations/[id]` → execution history → "Cancel" (QUEUED or RUNNING).
- **Service:** `cancelExecution(userId, executionId)`.
- **Input:** `executionId` id.
- **Returns:** nothing. Message: "Cancellation requested."
- **Side effects:** a QUEUED execution → CANCELLED; otherwise `cancelRequested: true`. A log line; audit `workflow.execution_cancelled`.
- **Gates:** the status must be QUEUED, RUNNING or WAITING_APPROVAL (`CONFLICT`).
- **MCP:** `workflows_cancel_execution` · write · medium. Always safe.

#### AUT-10 · `retryExecutionAction`
- **UI:** `/automations/[id]` → execution history → "Retry" (FAILED or CANCELLED).
- **Service:** `retryExecution(userId, executionId)`, then `processExecution` inline unless Trigger.dev is configured.
- **Input:** `executionId` id.
- **Returns:** `{ executionId }` (the new execution). Message: "Retry started."
- **Side effects:** a new `WorkflowExecution`; audit `workflow.execution_retried`; then the step effects of AUT-08.
- **Gates:** FAILED or CANCELLED only; `CONFLICT` if another execution is active.
- **MCP:** `workflows_retry_execution` · write · high `$AI` (`LI` as in AUT-08).

### 2.8 Auth

All three are in `src/app/(auth)/actions.ts`. They do **not** use `runAction`. They are `useActionState` form actions, `(prev, formData) => ActionResult`.

#### AUTH-01 · `loginAction`
- **UI:** `/login` → "Sign in" (`src/app/(auth)/login/login-form.tsx`).
- **Service:** Auth.js `signIn("credentials", { email, password, redirectTo })`. The `authorize` callback lives in `src/auth.ts`.
- **Input:** FormData:
  - `email` (a valid email);
  - `password` ≥ 1 (≤ 256 in `authorize`);
  - `next?` (only same-site relative paths are kept; default `/content`).
- **Returns:** a redirect on success. Otherwise `UNAUTHORIZED` ("Invalid email or password.") or `RATE_LIMITED`.
- **Side effects:** `User.lastLoginAt`; audit `auth.login` / `auth.login_failed`; a JWT session cookie (7 days).
- **Gates:** rate limit `login:{sha256(email|ip)}` 10 per 15 min; a constant-time dummy verify for unknown emails.
- **MCP:** do not expose. MCP clients need their own auth; `ApiToken` is being added (§5).

#### AUTH-02 · `signOutAction`
- **UI:** every app page → account menu → "Sign out" (`src/components/app/user-menu.tsx`).
- **Service:** Auth.js `signOut({ redirectTo: "/login" })`.
- **Input:** none.
- **Returns:** a redirect.
- **Side effects:** the session cookie is cleared.
- **Gates:** none.
- **MCP:** do not expose.

#### AUTH-03 · `setupOwnerAction`
- **UI:** `/setup` → "Create owner account" (only while no user exists).
- **Service:** `createOwnerAccount(input)` (`src/services/users.ts`), then `signIn`.
- **Input:** FormData:
  - `name` trimmed, 2–100;
  - `email` (lowercased);
  - `password` (strength-checked);
  - `confirm` (must match);
  - `setupToken?`: **required in production**, compared in constant time with the `SETUP_TOKEN` environment variable.
- **Returns:** a redirect to `/content?welcome=1`, or an error.
- **Side effects:** the `User` (owner) and its defaults; audit `user.owner_created`.
- **Gates:** an advisory lock; `FORBIDDEN` if any user already exists; `CONFIG_MISSING` without a setup token in production.
- **MCP:** do not expose.

---

## 3. HTTP API

### 3.1 Authentication of route handlers

- **Session:** `getCurrentUser()` (`src/lib/auth/session.ts`) reads the Auth.js JWT cookie. The proxy (`src/proxy.ts`) rejects `/api/*` requests that have no session cookie with `401 {"error":"Unauthorized"}`. The exceptions are the public prefixes `/api/auth`, `/api/health` and `/api/cron`, and `/api/assets`, which the matcher excludes so large uploads are not buffered; it authenticates itself.
- **Same-origin:** `isSameOrigin(request)` (`src/lib/http/route-helpers.ts`) is required on the two state-changing POSTs.
- **Cron secret:** `Authorization: Bearer <CRON_SECRET>`, compared with `safeEqual`.
- **OAuth state:** the httpOnly cookie `li_oauth_state` (path `/api/integrations/linkedin`, 600 s TTL) must match the `state` query parameter and a single-use `OAuthState` DB record.

`/api/mcp/route.ts` was being created by another engineer at the time of writing and is not documented here.

### 3.2 Endpoint table

| # | Method | Path | File | Auth | Purpose | Inputs | Responses |
|---|---|---|---|---|---|---|---|
| H-01 | POST | `/api/assets` | `src/app/api/assets/route.ts` | Session + same-origin. Rate limit `upload:{userId}` 60/h | Upload a file (post media, carousel PDF or theme image, repurpose PDF, profile PDF). Audit `asset.uploaded`. When attached to a post, `recordMediaChange` creates a new version, which invalidates approvals | multipart: `file` (required); `kind` `IMAGE \| VIDEO \| DOCUMENT`; `postId?`; `carouselId?`; `altText?` (≤ 1000); `title?` (≤ 200). MIME is sniffed from magic bytes: IMAGE jpeg/png/gif ≤ 20 MB, VIDEO mp4 ≤ 500 MB, DOCUMENT pdf ≤ 100 MB | 200 `{ asset: { id, kind, fileName, mimeType, sizeBytes, url: "/api/assets/{id}" } }`; 400 no file / bad kind; 401; 403 cross-site; 404 post or carousel not found; 409 post PUBLISHING/PUBLISHED; 413 too large; 415 bad type; 429 rate limited; 500. `maxDuration` 120 s |
| H-02 | GET | `/api/assets/[id]` | `src/app/api/assets/[id]/route.ts` | Session (owner only) | Stream an owned asset | path `id` | 200 binary (`Content-Type` = asset MIME, `inline`, `Cache-Control: private, max-age=300`, nosniff); 401; 404 |
| H-03 | GET, POST | `/api/auth/[...nextauth]` | `src/app/api/auth/[...nextauth]/route.ts` | Public (Auth.js) | Auth.js handlers (session, csrf, credentials callback, signout) | Auth.js protocol | Auth.js responses |
| H-04 | GET | `/api/cron/dispatch` | `src/app/api/cron/dispatch/route.ts` | `Authorization: Bearer CRON_SECRET` | Scheduler entry point: `dispatchDueJobs({ workerId: "cron", limit: 10 })`, the same as CNT-34 (global) | none | 200 `{ ok: true, recovered, scheduledWorkflowsStarted, calendarEventsFired, dailyPostsGenerated, jobsRun, failures }`; 401; 503 when CRON_SECRET is not configured; 500 `{ ok: false, error }`. `maxDuration` 300 s |
| H-05 | GET | `/api/health` | `src/app/api/health/route.ts` | Public | Liveness/readiness. Reports variable **names** only, never values | none | 200 / 503 `{ ok, database, missingConfiguration[], featuresAwaitingConfiguration[], time }` |
| H-06 | GET | `/api/integrations/linkedin/connect` | `.../linkedin/connect/route.ts` | Session (redirects to `/login?next=/integrations` without one). Rate limit `oauth:{userId}` 10/h in `beginAuthorization` | Start the OAuth 2.0 authorization-code flow. Writes the state cookie and an `OAuthState` row; audit `linkedin.authorization_started` | query `confirm=1` (**required**, set only by the UI confirmation dialog); `mode=reconnect` (optional) | 303 to LinkedIn; or a redirect to `/integrations?linkedin=confirmation_required` / `?linkedin=error&message=…` |
| H-07 | GET | `/api/integrations/linkedin/callback` | `.../linkedin/callback/route.ts` | Session + OAuth state (cookie + single-use DB record) | LinkedIn redirect URI. `completeAuthorization` exchanges the code, reads the member identity, stores encrypted tokens and upserts `ConnectedAccount`. Audit `linkedin.connected` / `linkedin.reconnected`, `linkedin.state_mismatch` or `linkedin.authorization_denied` | query `state`, `code`, `error`, `error_description` | A redirect to `/integrations?linkedin=connected \| confirm_ownership \| cancelled \| error&code=…&message=…`. Always clears the state cookie |
| H-08 | POST | `/api/integrations/linkedin/disconnect` | `.../linkedin/disconnect/route.ts` | Session + same-origin | `disconnect(userId)`, the same as SET-07 (no UI caller) | none | 200 `{ disconnected, note }` (note: how to revoke on LinkedIn); 401; 403 |
| H-09 | GET | `/api/integrations/linkedin/status` | `.../linkedin/status/route.ts` | Session. `check=1` is rate-limited `li-health:{userId}` 20/h | Connection status without secrets; optional live token introspection (`runHealthCheck`, which writes status and an audit row) | query `check=1` (optional) | 200 `ConnectionStatus` + `healthCheck` (`{ status, detail }` or null). `ConnectionStatus` is `{ configured, configProblems, connected, status, accountId, displayName, email, pictureUrl, memberUrn, scopes, expiresAt, daysLeft, ownershipConfirmed, canPublish, canPublishComments, issues, apiVersion, lastHealthCheckAt, lastHealthStatus }`. Also 400 / 429 / 401 / 500 |
| H-10 | GET | `/api/leads/export` | `src/app/api/leads/export/route.ts` | Session | Export the user's leads as CSV (formula-injection-safe cells). Audit `lead.exported` | query `status` (LeadStatus or ignored), `source` (LeadSource), `followUp` (`due \| upcoming \| none`), `tag` (≤ 40), `q` (≤ 200) | 200 `text/csv` attachment `leads-YYYY-MM-DD.csv`; 401; 500 |
| H-11 | GET | `/api/posts/[id]/export` | `src/app/api/posts/[id]/export/route.ts` | Session (owner) | Download a post's current version (`getPost` + `exportPostText`) | path `id`; query `format` = `md` (default) \| `txt` \| `json` | 200: markdown or text attachment; or JSON `{ id, title, status, category, language, tone, targetAudience, currentVersion { versionNumber, content, hashtags, cta, hookAlternatives, contentHash }, versions[], exportedAt }`. 401; 404; 500 |
| H-12 | GET | `/api/reports/[id]` | `src/app/api/reports/[id]/route.ts` | Session (owner) | Export a `Report` (`getReport`, then `reportToCsv` / `reportToJson`). Audit `report.exported` | path `id`; query `format` = `csv` \| `json` (default json) | 200 attachment `report-{type}-{date}.{csv\|json}`; 401; 404; 500 |
| H-13 | GET | `/api/cv/pdf` | `src/app/api/cv/pdf/route.ts` | Session (owner only) | The master CV (Jobs → My CV) as a PDF in the standard CV layout (`buildMasterCvPdf`) | query `photo=0` to leave the photo out | 200 `application/pdf` (attachment, `Cache-Control: private, no-store`); 401; 404 no CV |
| H-14 | GET | `/api/jobs/[id]/cv-pdf` | `src/app/api/jobs/[id]/cv-pdf/route.ts` | Session (owner only) | The CV tailored for this job as a PDF (`buildJobCvPdf`), file name "Name - CV - Company - EN.pdf" | path `id`; query `photo=0` | 200 `application/pdf`; 401; 404 not the owner's job or no tailored CV yet |
| H-15 | GET | `/api/cv/photo` | `src/app/api/cv/photo/route.ts` | Session (owner only) | The CV photo, for the preview in Jobs → My CV | none | 200 image (jpeg or png, `private, no-store`, nosniff); 401; 404 |

**Count:** 12 route files and 13 method handlers (H-03 exports both GET and POST).

**UI usage:**

- H-01 is used by the post editor ("Upload file"), Carousel Studio ("Prepare for publishing", theme "Upload" / "Replace"), Repurpose ("Choose a file") and Profile ("Upload LinkedIn PDF").
- H-06 is the link behind "Continue to LinkedIn".
- H-10 is "Export CSV" on `/engagement/people`.
- H-11 is "Export Markdown / text / JSON (with versions)" in the editor.
- H-12 is "CSV" / "JSON" on the report pages.
- H-08 and H-09 have **no UI caller**: the UI uses the Server Actions instead.

---

## 4. Read operations

Pages are Server Components. They call the services below with `requireUser()` and pass the data to client components. Every service call here is scoped by `userId`, and every one is a candidate for a **low-risk read tool**.

### 4.1 Content

| Route | Read functions (file) | What they return |
|---|---|---|
| `/content` (`content/page.tsx`) | `listContentFeed(userId, filter, take = 60)`, `getToday(userId)`, `parseContentFilter` / `CONTENT_FILTERS` (`src/services/content.ts`) | **Feed:** posts (cards) by filter: `review` = DRAFT/PENDING_APPROVAL/REJECTED, `ready` = APPROVED, `scheduled` = SCHEDULED/PUBLISHING, `published`, `failed`, `all`. **Today:** counts per filter, the next scheduled post, posts published this week, 3 unread notifications, job matches ≥ 70, `connection { canPublish, issues }`, and the content settings (`getContentSettings`) |
| `/studio/posts/[id]` (`studio/posts/[id]/editor-content.tsx`) | `getPost(userId, postId)` (`src/services/posts.ts`), `getConnectionStatus` | The post with `currentVersion`, all `versions` (desc), the last 20 `approvals`, the last 20 `publishingAttempts`, `assets`, `calendarItem` and pending `scheduledJobs`. **The source of `versionId` and `approvalId`.** |
| `/studio` (redirects; `studio-content.tsx` unreachable) | `listPosts(userId, { status, search, category, take = 100 })` | Posts with a current-version excerpt. Useful for agents even though no page uses it |
| `/approvals` (redirects; `approvals-content.tsx` unreachable) | `listApprovalQueue(userId, status = "PENDING")` (`src/services/approvals.ts`), `getConnectionStatus` | Up to 100 approvals with the post summary (`currentVersionId`, scores, status) |
| `/publishing` (`publishing/publishing-content.tsx`) | `listPublishingHistory(userId, 100)` (`src/services/publishing.ts`), `getValidApproval(userId, postId)`, `getConnectionStatus`; direct `db.post.findMany` (ready, scheduled, needs attention) and `db.scheduledJob.count` | `PublishingAttempt`s with the post and version number (**`attemptId`s**). Also `listUpcomingJobs(userId)` in `src/services/jobs.ts` (no page uses it) |
| `/studio/hooks` (`studio/hooks/content.tsx`) | `listHookTemplates(userId, 100)`, `getHookTemplate` (`src/services/hook-templates.ts`) | `HookTemplate`s |
| `/carousels` (`carousels/carousels-content.tsx`) | `listCarousels(userId)`, `getCarouselPrefill(userId, ideaId)` (`src/services/repurpose.ts`) | The carousel list; a prefill built from a repurpose idea |
| `/carousels/[id]` (`carousels/[id]/editor-content.tsx`) | `getCarousel(userId, carouselId)` | The carousel with slides, theme, status and linked post |
| `/repurpose` (`repurpose/repurpose-content.tsx`) | `listRepurposeSessions(userId, 10)`, `getRepurposeIdea` (`src/services/repurpose.ts`) | Sessions (`sessionId`) with their ideas (`ideaId`, status, linked post) |
| `/planner` (`planner/planner-content.tsx`) | `listPlans(userId)`, `getPlan(userId, planId)` (`src/services/planner.ts`); direct `db.contentIdea.findMany`, `db.voiceProfile.findUnique` | Plans with item counts; a plan's items (`itemId`, linked post); the idea bank (`ideaId`) |
| `/calendar` (`calendar/calendar-content.tsx`) | `listCalendarItems(userId, from, to)`; direct `db.post.findMany` | Calendar slots in the range, with their posts |
| Notification bell (every page; `src/components/app/notification-bell.tsx`) | direct `db.notification.count` (unread). `listNotifications(userId, take = 20)` (`src/services/notifications.ts`) exists but no page calls it | The unread count; the most recent notifications |
| `/overview` (redirects; `overview/dashboard-content.tsx` unreachable) | `getDashboard(userId, from, to)` (`src/services/dashboard.ts`) | Dashboard KPIs |

### 4.2 Jobs

| Route | Read functions (file) | What they return |
|---|---|---|
| `/jobs` (`jobs/jobs-content.tsx`) | `listJobs(userId, { stage, sort })`, `countJobsByStage`, `countUnscoredJobs`, `getCareerProfile`, `parseCvAnalysis` (`src/services/career.ts`); `jsearchConfigured()` (`src/services/job-search.ts`) | Jobs (`jobId`, stage, `matchScore`); stage counts; whether a CV exists |
| `/jobs/cv` (`jobs/cv/cv-content.tsx`) | `getCareerProfile`, `parseCvAnalysis` | CV text and analysis, plus targets |
| `/jobs/[id]` (`jobs/[id]/job-content.tsx`) | `getJob(userId, jobId)`, `getCareerProfile` | The job with `matchAnalysis`, `tailoredCv`, `coverLetter`, `interviewPrep`, notes and `appliedAt` |

### 4.3 Engagement

| Route | Read functions (file) | What they return |
|---|---|---|
| `/engagement` (`engagement/comments-content.tsx`) | `listCommentDrafts(userId, { take, excludeIds })`, `getCommentThread`, `listCommentBatch(userId, batchId)`, `listCommentedAuthors(userId, { days: 7 })`, `getCommentPublishingStatus` (`src/services/comments.ts`) | Comment drafts (`id`, options, `selectedIndex`, status), threads, batches; whether API comment publishing is available (today: no) |
| `/engagement/replies` (`engagement/replies/replies-content.tsx`) | `listReplyBatches`, `getReplyBatch(userId, batchId)`, `readReplyBatchMeta`, `listPostsForReplies` (`src/services/replies.ts`) | Reply batches and reply drafts; the owner's posts to pick context from |
| `/engagement/messages` (`engagement/messages/content.tsx`) | `listInboxBatches`, `getInboxBatch`, `readInboxBatchMeta` (`src/services/inbox.ts`); `listMessageDrafts`, `listLeadOptions`, `getMessagingPolicies` (`src/services/messages.ts`); direct `db.lead.findFirst` | Inbox imports (`batchId`, conversation ids, buckets); DM drafts; lead picker options; the locked DM / invite policies |
| `/engagement/people` (`engagement/people/people-list.tsx`, `engagement-monitor.tsx`) | `listLeads(userId, { search, status, tag, source, followUp, take })`, `getLeadStats`, `listLeadTags` (`src/services/leads.ts`); `listEngagementImports`, `getEngagementOverview(userId, 30)` (`src/services/engagement-monitor.ts`); `getApifyStatus` (`src/lib/integrations/apify.ts`) | Leads (`leadId`), stats, tags (`tagId`); engagement imports (`importId`); Apify gate status |
| `/engagement/people/[id]` (`engagement/people/[id]/content.tsx`) | `getLead(userId, leadId)`, `listLeadTags` | Lead detail, notes and AI summary |
| `/engagement/[id]` (`engagement/[id]/content.tsx`) | `getEngagementImport(userId, importId)`, `readItems`, `readAnalysis`, `getDefaultIcp` | Engagers or comments (with indexes for ENG-41), the tier analysis, the default ICP |

### 4.4 Profile

| Route | Read functions (file) | What they return |
|---|---|---|
| `/profile` (`profile/profile-content.tsx`) | `getProfile`, `getLatestProfileAnalysis`, `getProfileAnalysis(userId, analysisId)`, `listProfileAnalyses(userId, 20)`, `toAnalysisView`, `getCareerTargetRoles` (`src/services/profile.ts`) | The stored profile copy; analyses (`analysisId`, score, rewrites per section) |
| `/profile/voice` (`profile/voice/page.tsx`) | `getVoiceProfile(userId)`, `VOICE_TEMPLATE` (`src/services/settings.ts`) | The voice profile (version, fields, markdown) |
| `/profile/facts` (`profile/facts/page.tsx`) | `listStories(userId)` | `StoryBankEntry` rows (story `id`, kind, title, body) |

### 4.5 Settings, integrations and system

| Route | Read functions (file) | What they return |
|---|---|---|
| `/settings` (`settings/page.tsx`) | `getSettings(userId)` (`src/services/settings.ts`) | `UserSettings` (timezone, language, AI model and effort, budget, daily publish cap, publish API, …) |
| `/settings/policies` | `listPolicies(userId)` (`src/services/policies.ts`) | Each `PolicyDefinition` with its current mode |
| `/settings/advocacy` | `listAdvocacyPlans(userId)` | Advocacy plans |
| `/settings/system` (`settings/system/page.tsx`) | direct `db.aIUsage.aggregate` / `groupBy`, `db.auditLog.findMany` (last 100) | AI spend by feature; the audit trail |
| `/integrations` (`integrations/integrations-content.tsx`) | `getConnectionStatus(userId)` (`src/services/linkedin-connection.ts`), `getIntegrationBoard(userId)` (`src/services/integrations.ts`), `getLastTestPost(userId)` (`src/services/sandbox-test.ts`), `getApifyStatus(userId)` | LinkedIn connection (`accountId`, scopes, `canPublish`, `canPublishComments`, expiry, issues); integration cards; the test post; Apify gate |

### 4.6 Analytics

| Route | Read functions (file) | What they return |
|---|---|---|
| `/analytics` (`analytics/dashboard-content.tsx`) | `getAnalyticsDashboard(userId, range)`, `resolveRange` (`RANGE_KEYS` = `today \| 7d \| 30d \| 90d \| custom`) (`src/services/analytics.ts`) | KPIs from app records and imported metrics |
| `/analytics/metrics` (`analytics/metrics/content.tsx`) | `listMetricTargets(userId)` (`src/services/metrics-import.ts`), `deriveMetrics` (`src/services/content-audit.ts`) | Published app posts and imported posts with their snapshots (**target ids, snapshot ids**) |
| `/analytics/audit` (`analytics/audit/content.tsx`) | `getLatestContentAudit`, `buildAuditDataset`, `computeAudit` (`src/services/content-audit.ts`), `listReports` | The latest content audit, plus a live dataset preview |
| `/analytics/reports` (`analytics/reports/content.tsx`) | `listReports(userId, { type, take })` | `Report` list (`reportId`, type, period) |
| `/analytics/reports/[id]` (`analytics/reports/[id]/content.tsx`) | `getReport(userId, reportId)` (`src/services/analytics.ts`). `getContentAuditReport` (`src/services/content-audit.ts`) is the audit-specific variant | One report (performance or content audit) |

### 4.7 Automations and auth

| Route | Read functions (file) | What they return |
|---|---|---|
| `/automations` (`automations/automations-content.tsx`) | `listWorkflows(userId)` (`src/services/workflows/crud.ts`), `WORKFLOW_TEMPLATES` (`templates.ts`), `ACTION_INFO` / `TRIGGER_INFO` (`types.ts`) | Workflows (`workflowId`, enabled, status, `allowAutoPublish`); the template catalog (`key`) |
| `/automations/[id]` (`automations/[id]/page.tsx`) | `getWorkflow(userId, workflowId)`, `listWorkflows`, `listPolicies` | The workflow with its steps and the last 25 executions, including logs (**`executionId`**) |
| `/login`, `/setup` | `hasAnyUser()`, `getCurrentUser()` (`src/lib/auth/session.ts`) | Whether setup is done; the current session |

---

## 5. Notes for the MCP design

### 5.1 What is impossible or unsafe to expose

LinkedIn does not offer these to this app, so no tool should pretend otherwise:

- **Comments on LinkedIn (ENG-08, ENG-09, ENG-10).** Publishing needs the `w_member_social_feed` scope (Community Management API). The app does not hold it, so `canPublishComments` is false and `requestCommentApproval` / `publishCommentViaApi` throw `PERMISSION_RESTRICTED`. `PUBLISH_COMMENT` also refuses every automated call (`evaluatePolicy`). Agents may **draft** comments (ENG-01…ENG-05); the human posts them by hand.
- **Direct messages and invitations.** `SEND_DM` and `SEND_INVITATION` are locked to DISABLED, and no code path sends them. DM tools stop at drafts (ENG-24, ENG-25). "I sent these myself" (ENG-26) is a human attestation.
- **Likes and reactions.** `LIKE_CONTENT` is locked DISABLED. Nothing to expose.
- **Profile edits.** There is no LinkedIn API for profile edits. PRF-01 and PRF-04 change only the app's stored copy (`UserProfile`). A tool description must say so, so the agent does not claim it changed LinkedIn.
- **Reading LinkedIn (feeds, other people's posts, the inbox).** There is no official API for it. Engagement data comes from human pastes (ENG-11, ENG-17, ENG-39) or from Apify (ENG-44), which is third-party scraping restricted to the owner's own posts behind a compliance review. Keep ENG-44 and SET-11/SET-12 human-only.
- **LinkedIn OAuth connect (H-06, H-07).** It needs a browser redirect and a human consent screen, so an agent cannot do it. Also keep confirming ownership (SET-05), disconnecting (SET-07, H-08) and the sandbox post and its deletion (SET-09, SET-10) human-only.
- **Operator and global actions.** `processDueJobsAction` (CNT-34) and `/api/cron/dispatch` (H-04) run **every user's** due jobs. Never expose them.
- **Security settings.** Do not expose password change, policies (SET-03), Auto Publish (CNT-05), workflow auto-publish (AUT-06, enabling), or the AI budget and daily publish cap in SET-01. An agent able to change them could remove its own guardrails. Read-only tools are fine (`listPolicies`, `getSettings`, `getConnectionStatus`).
- **Uploads and the PDF render.** `POST /api/assets` needs the session cookie and same-origin. Carousel PDFs are rendered in the browser (CNT-38), and the CV PDF goes through `FormData` (JOB-01). The MCP server needs its own upload path (for example base64 → `saveAsset`) or must skip these flows.

### 5.2 Where the human must stay in the loop

The app's safety model is **draft → human approves the exact version → human publishes or schedules**. The MCP server should keep it:

- **Approve.** CNT-04 (`approveNow`) and CNT-25 approve, and CNT-26 rejects. CNT-04 both requests and approves, so an agent with it could approve its own drafts. **Do not expose it.** Agents should call `requestApproval` (CNT-19, unused in the UI today), preferably with a non-USER actor so `REQUEST_APPROVAL` is checked and the owner gets the `APPROVAL_REQUIRED` notification. The human then approves in `/content?filter=review`.
- **Publish and schedule.** CNT-29 and CNT-31 write to LinkedIn, now or later. They need an approval bound to the version hash, a confirmation flag (`confirm: true`) and the daily caps. If they are exposed at all, require an explicit per-call human confirmation in the MCP client. Agents may freely call the safe reverse actions: `cancelScheduledPost` (CNT-32), `withdrawApproval` (CNT-27), `setWorkflowPaused` (AUT-05) and `cancelExecution` (AUT-09).
- **Attestations.** Only a human knows these facts, so an agent must not assert them: CNT-33 (was it published?), ENG-06, ENG-14, ENG-26 and the REPLIED status in ENG-19 (I posted or sent it myself), SET-05 (this is my profile), SET-11 (compliance review).
- **Spending money.** Every `$AI` action costs Claude tokens and counts toward `ai:{userId}` (60/h) and the monthly budget. JOB-03 also calls JSearch, ENG-44 Apify, and CNT-02 can call OpenAI. Show the cost class in tool descriptions. Consider a lower per-agent rate limit (for example a separate `mcp:{tokenId}` key).
- **Lead creation.** `IMPORT_LEAD` defaults to `MANUAL_ONLY`. That is the owner's way of saying no automated lead imports.
- **Unattended automation.** CNT-06 (daily generation), AUT-03 (workflows with SCHEDULE_APPROVED or PUBLISH), AUT-04 (enable) and AUT-08 / AUT-10 (run or retry a workflow that can publish) all start work that runs without anyone watching.
- **Destructive deletes.** Ask for confirmation: archives and deletes of posts, leads, tags, carousels, workflows and imports. ENG-42, ANA-02, CNT-12 and CNT-50 are **hard** deletes.

**The `automated` flag.** Services take `ctx.automated` / `opts.automated`, and the Server Actions pass false. For MCP calls:

- Pass `automated: true` wherever a service accepts it. That covers the agents' `ctx.automated` and `createLead(…, { automated })`; `requestApproval` takes an actor instead. Then the owner's `MANUAL_ONLY` policies apply to agents, and `PUBLISH_POST` / `PUBLISH_COMMENT` refuse automated use unless auto-publish was explicitly enabled.
- Some services hard-code `automated: false`: `generateVoiceProfile`, `nextInterviewQuestion`, `captureInterviewAnswer`, `generateAdvocacyPlan`, `generateReportNow`, `previewLeadsImport`, `importLeadsCsv`, `createLeadManually`'s restore path, and `addEngagerToCrm`. They need a parameter added, or must be treated as human-only.
- Record a distinct actor (for example `ActorType` `AGENT`, or `WORKFLOW` with token metadata) in `AuditLog`, so the owner can tell agent actions from their own.

### 5.3 Identifiers agents need and where to get them

| Identifier | Used by | How to obtain |
|---|---|---|
| `postId` | Most CNT actions, ANA-01 (`target.kind = "post"`), ENG-11 (`postId`), H-11 | Returned by CNT-01, CNT-08, CNT-10, CNT-20, CNT-38, CNT-42 and CNT-46. Listed by `listContentFeed`, `listPosts`, `listApprovalQueue` (`post.id`), `listPublishingHistory`, `getPlan` (`items[].post.id`), `listPostsForReplies` |
| `versionId` | CNT-04 `versionId`, CNT-25/26 `expectedVersionId`, CNT-17 `basedOnVersionId`, CNT-21 | `getPost(userId, postId).currentVersionId` (or `.currentVersion.id`); history in `.versions[]`. `proposeHumanization` returns the `versionId` to use for CNT-17. `listApprovalQueue` exposes `post.currentVersionId`. **Always re-read it just before approving**: any edit or media change creates a new version |
| `approvalId` | CNT-25, CNT-26, CNT-27; ENG-09 (comment approvals) | Returned by `requestApproval` (CNT-19, CNT-38) and ENG-08. Listed by `listApprovalQueue` and `getPost(...).approvals`; `getValidApproval(userId, postId)` gives the valid one |
| `assetId` | CNT-24, CNT-38, CNT-41 (`assetId`), PRF-03, carousel theme `logoAssetId` / `backgroundAssetId` | Returned by H-01 (`asset.id`) and CNT-02. Listed in `getPost(...).assets` and `getCarousel` |
| `attemptId` | CNT-33 | `listPublishingHistory` (status UNKNOWN), `getPost(...).publishingAttempts` |
| `carouselId` | CNT-36…CNT-39, H-01 `carouselId` | CNT-35 (`carouselId`), `listCarousels` |
| `sessionId`, `ideaId` (repurpose) | CNT-42, CNT-43 | CNT-41 (`sessionId`, `session.ideas[].id`), `listRepurposeSessions` |
| `ideaId` (idea bank) | CNT-52 | `db.contentIdea` via the planner page. There is no service list function: add one (for example `listContentIdeas`) for MCP |
| `planId`, `itemId` | CNT-45…CNT-50 | CNT-44 (`planId`), `listPlans`, `getPlan(...).items[].id`, `listCalendarItems` |
| hook template `id` | CNT-12, CNT-13 | CNT-11 (`id`), `listHookTemplates` |
| `jobId` | JOB-07…JOB-14 | JOB-04 / JOB-05 (`jobId`), `listJobs` (JOB-03 returns only counts) |
| comment draft `id`, `batchId` | ENG-03…ENG-10 (`parentId` for follow-ups) | ENG-01 (`id`), ENG-02 (`batchId`, `ids`), ENG-03 (`id`), `listCommentDrafts`, `listCommentBatch` |
| reply draft `id`, reply `batchId` | ENG-12…ENG-16 | ENG-11 (`batchId`), then `getReplyBatch`, `listReplyBatches` |
| conversation `id`, inbox `batchId` | ENG-18…ENG-23 | ENG-17 (`batchId`), then `getInboxBatch` / `listBatchConversations`, `listInboxBatches` |
| message draft `id` | ENG-25…ENG-27 | ENG-24 (`id`), `listMessageDrafts` |
| `leadId`, `tagId` | ENG-29…ENG-38, ENG-24 `leadId` | ENG-16, ENG-22, ENG-28, ENG-41 (`leadId`); `listLeads`, `listLeadOptions`, `listLeadTags` |
| `importId` + engager `index` | ENG-40…ENG-42 | ENG-39 / ENG-44 (`id`), `listEngagementImports`; the indexes come from `getEngagementImport` → `readItems` |
| `analysisId` | PRF-04 | PRF-02 (`analysisId`), `getLatestProfileAnalysis`, `listProfileAnalyses` |
| story `id` | PRF-07 (update), PRF-08 | `listStories` |
| `accountId` | SET-05 (human-only) | `getConnectionStatus(userId).accountId` |
| `workflowId`, template `key` | AUT-03…AUT-08 | AUT-01 / AUT-02 (`id`), `listWorkflows`; keys from `WORKFLOW_TEMPLATES` |
| `executionId` | AUT-09, AUT-10 | AUT-08 / AUT-10 (`executionId`), `getWorkflow(...).executions` |
| `reportId` | H-12 | ANA-08 / ANA-09 (`id`), `listReports` |
| `snapshotId`, imported post `id` | ANA-02, ANA-04, ANA-05, ANA-01 (`target.kind = "imported"`) | `listMetricTargets`; ANA-01 / ANA-03 return the `id` |

### 5.4 Other implementation notes

- **Call services, not actions.** The actions use `runAction`, which calls `refresh()` (Server Action only) and reads the session cookie. An MCP route should authenticate its token, resolve `userId`, call the service, and map errors with `toActionError()`. Reuse the zod schemas from the action files, extracting them into shared modules where they are inline.
- **Long-running calls.** Claude generation can take about a minute; the UI splits "Generate post" (text) and the image into two requests to stay under the proxy timeout. Keep tools to one model call each, and give MCP requests a generous timeout. AUT-08 can run inline for up to 200 s.
- **Unreachable or unused actions.**
  - No caller: `requestApprovalAction` (CNT-19) and `deleteSnapshotAction` (ANA-02).
  - Only in unreachable components (`/approvals`, `/studio`, `/overview` redirect to `/content`): `approveAction`, `rejectAction`, `withdrawAction`, `generateDraftAction`, `generateAnglesAction` and `markAllReadAction`.
  - `/studio?idea=…` links lose their query on redirect.
  - Their services are complete and usable by MCP.
- **Missing list functions worth adding for MCP:** content ideas (direct `db.contentIdea` in the planner page); the ready, scheduled and needs-attention posts on `/publishing` (direct `db.post.findMany`); AI spend and the audit trail (direct `db.aIUsage` and `db.auditLog` in `/settings/system`).
- **Gaps an agent could hit:**
  - `rejectAction` accepts `expectedVersionId` but `reject()` ignores it.
  - `resolveUnknownAction` throws a plain `Error` (→ `INTERNAL`) when `published` is true and there is no `url`.
  - `updateSlotAction` can set a calendar status that disagrees with the linked post.
  - `linkedinHealthCheckAction` has no rate limit.
  - The audit trail has holes: CNT-52, JOB-09, JOB-14, PRF-08 and SET-13 write no audit entry.

## MCP tools (implemented)

Implemented in `src/app/api/mcp/route.ts` and `src/lib/mcp/*`. Full argument reference, generated from the code: [MCP_TOOLS.md](MCP_TOOLS.md). Setup and safety: [MCP.md](MCP.md).

- **Endpoint:** `POST|GET|DELETE /api/mcp`. Streamable HTTP, stateless, JSON responses. `Authorization: Bearer alk_…` personal access token (`src/services/api-tokens.ts`), SHA-256 hashed. Scopes: `read`, `write`, `approve`, `publish`.
- **Scopes:** `tools/list` returns only the tools the token's scopes allow; a call outside them is refused.
- **Limits and audit:** 120 calls per minute per token. Every non-read call is audited (`actorType` `AGENT`, action `mcp.<tool>`, token name, ids only).
- **Policies (addresses §5 "policies do not stop agents"):** each tool names the owner policy that governs it. If that policy is `DISABLED` or `MANUAL_ONLY`, the call is refused with `POLICY_BLOCKED`. Services are still called with `automated: false`, so posts keep their normal origin; the check is done in `src/lib/mcp/define.ts`.
- **Approval (addresses §5 "self-approval"):** `approve_post` needs the separate `approve` scope and the exact `versionId` the agent read. The approval note records the token name.
- **Publishing:** `publish_post_now` / `schedule_post` / `unschedule_post` / `set_auto_publish` need the `publish` scope. They then run the normal publish preflight (`trigger: USER`).

| Tool | Scope | Policy | Service calls |
|---|---|---|---|
| `get_account` | read | — | `getSettings`, `getConnectionStatus`, `getToday` |
| `list_posts` | read | — | `listContentFeed` |
| `get_post` | read | — | `postSummary` |
| `generate_post` | write | `GENERATE_CONTENT` | `generateContentPost` |
| `create_post` | write | `SAVE_DRAFT` | `getSettings`, `createPost` |
| `edit_post` | write | `SAVE_DRAFT` | `createVersion` |
| `add_post_image` | write | `GENERATE_CONTENT` | `generatePostImage` |
| `attach_post_media` | write | `SAVE_DRAFT` | `attachPostMedia` (PNG/JPEG/GIF or PDF, type sniffed from content; upload rate limit) |
| `remove_post_image` | write | — | `removePostImage` |
| `delete_post` | write | — | `archivePost` |
| `approve_post` | approve | `REQUEST_APPROVAL` | `requestApproval`, `approve` |
| `publish_post_now` | publish | `PUBLISH_POST` | `publishPost` |
| `schedule_post` | publish | `PUBLISH_POST` | `schedulePost` |
| `unschedule_post` | publish | `PUBLISH_POST` | `cancelScheduledPost` |
| `get_daily_posts_settings` | read | — | `getContentSettings` |
| `update_daily_posts_settings` | write | — | `updateDailySettings`, `getContentSettings` |
| `set_auto_publish` | publish | `PUBLISH_POST` | `setAutoPublish`, `getContentSettings` |
| `get_weekly_news` | read | — | `getWeeklyNewsSettings` |
| `update_weekly_news` | write | `GENERATE_CONTENT` | `updateWeeklyNewsSettings` |
| `generate_weekly_news` | write | `GENERATE_CONTENT` | `generateWeeklyNewsNow` |
| `list_notifications` | read | — | `listNotifications` |
| `mark_notifications_read` | write | — | `markNotificationsRead` |
| `get_voice_profile` | read | — | `getVoiceProfile` |
| `update_voice_profile` | write | — | `getVoiceProfile`, `saveVoiceProfile` |
| `build_voice_from_posts` | write | `GENERATE_CONTENT` | `generateVoiceProfile` |
| `list_career_facts` | read | — | `listStories` |
| `save_career_fact` | write | — | `saveStory`, `listStories` |
| `delete_career_fact` | write | — | `deleteStory` |
| `get_linkedin_profile` | read | — | `getProfile`, `getLatestProfileAnalysis` |
| `update_linkedin_profile_text` | write | — | `saveProfile` |
| `analyze_profile` | write | `GENERATE_CONTENT` | `optimizeProfile` |
| `get_cv` | read | — | `getCareerProfile` |
| `set_cv` | write | `GENERATE_CONTENT` | `analyzeCv` |
| `set_job_targets` | write | — | `saveCareerTargets` |
| `search_jobs` | write | `GENERATE_CONTENT` | `findJobs` |
| `add_job` | write | `GENERATE_CONTENT` | `addJobFromText`, `addJobFromUrl` |
| `list_jobs` | read | — | `listJobs` |
| `get_job` | read | — | `getJob` |
| `score_jobs` | write | `GENERATE_CONTENT` | `scoreJobs`, `scoreUnscoredJobs` |
| `set_job_stage` | write | — | `setJobStage` |
| `update_job_notes` | write | — | `updateJobTracking` |
| `write_tailored_cv` | write | `GENERATE_CONTENT` | `writeTailoredCv`, `getJob` |
| `write_cover_letter` | write | `GENERATE_CONTENT` | `writeCoverLetter`, `getJob` |
| `prepare_interview` | write | `GENERATE_CONTENT` | `prepareInterview`, `getJob` |
| `save_job_document` | write | — | `saveJobDocument` |
| `delete_job` | write | — | `deleteJob` |
| `suggest_comments` | write | `GENERATE_CONTENT` | `draftComment` |
| `list_comment_drafts` | read | — | `listCommentDrafts` |
| `mark_comment_posted` | write | — | `markCommentPostedManually` |
| `suggest_replies` | write | `GENERATE_CONTENT` | `triageReplies` |
| `mark_reply_posted` | write | — | `markReplyPostedManually` |
| `draft_connection_note` | write | `GENERATE_CONTENT` | `draftDirectMessage` |
| `list_message_drafts` | read | — | `listMessageDrafts` |
| `mark_message_sent` | write | — | `markMessageSent` |
| `list_people` | read | — | `listLeads` |
| `get_person` | read | — | `getLead` |
| `save_person` | write | — | `updateLead`, `createLeadManually` |
| `set_person_status` | write | — | `setLeadStatus` |
| `log_interaction` | write | — | `logLeadInteraction` |

### Added after this inventory was written

| Kind | Name | File | Notes |
|---|---|---|---|
| HTTP | `POST/GET/DELETE /api/mcp` | `src/app/api/mcp/route.ts` | MCP server, Bearer token; public in `src/proxy.ts` (auth inside) |
| Page | `/invite/[token]` | `src/app/(auth)/invite/[token]/page.tsx` | Public one-time invitation page |
| Page | `/settings/agents` | `src/app/(app)/settings/agents/*` | Create / revoke tokens, connection snippets |
| Page | `/settings/users` | `src/app/(app)/settings/users/*` | Owner/admin: invite, roles, disable |
| Action | `createTokenAction`, `revokeTokenAction` | `src/app/(app)/settings/agents/actions.ts` | `createApiToken` / `revokeApiToken` (token shown once) |
| Action | `inviteUserAction`, `revokeInviteAction`, `setUserDisabledAction`, `setUserRoleAction` | `src/app/(app)/settings/users/actions.ts` | `src/services/user-admin.ts`; owner/admin only |
| Action | `acceptInviteAction` | `src/app/(auth)/actions.ts` | `acceptInvite`, then sign in |
| Change | `processDueJobsAction` | `src/app/(app)/publishing/actions.ts` | Now owner/admin only (it runs every user's due jobs) |
| Change | Sign-in and sessions | `src/auth.ts`, `src/lib/auth/session.ts` | `User.disabledAt`: disabled accounts cannot sign in, lose their sessions and their tokens |
