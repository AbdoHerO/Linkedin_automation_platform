# Architecture

LinkedIn AI Automation Assistant is a single Next.js 16 application (App Router, TypeScript strict) with PostgreSQL (Prisma 7), the Anthropic Claude API, the official LinkedIn API, and optional background workers (Trigger.dev v4 or a cron endpoint).

```
Browser (React 19, shadcn/ui, RTL-aware)
   │  Server Components (read)      Server Actions (mutations, re-verify session)      Route Handlers (OAuth, uploads, exports, cron)
   ▼
src/app/(app)/*  ──►  src/agents/* (AI orchestration)  ──►  src/prompts/* (versioned templates + Zod schemas)
       │                        │                                  │
       └──────►  src/services/* (business logic; always scoped by userId; audit; policies)
                        │            │                 │                  │
                        ▼            ▼                 ▼                  ▼
                   Prisma 7      src/lib/ai        src/lib/linkedin    src/lib/storage
                  PostgreSQL    (Claude API)     (OAuth, Posts API,   (DB / local / S3)
                                                   media uploads)
Background: ScheduledJob table ◄── dispatcher (SKIP LOCKED) ◄── Trigger.dev tasks | /api/cron/dispatch | npm run jobs:worker
```

## Request flow
- `src/proxy.ts` performs an optimistic cookie check only. The Data Access Layer (`src/lib/auth/session.ts`) verifies the Auth.js JWT session for every page, Server Action (`src/lib/actions.ts → runAction`) and Route Handler.
- Cache Components are on: pages render a static header and stream per-user data inside `<Suspense>`; Server Actions call `refresh()` after mutations.

## Modules → code
| Module | UI route | Core code |
|---|---|---|
| 1 Dashboard | `/overview` | `services/dashboard.ts` |
| 2 AI Content Studio | `/studio`, `/studio/posts/[id]`, `/studio/hooks` | `agents/content-agent.ts`, `prompts/post-writer.ts`, `services/posts.ts`, `services/hook-templates.ts` |
| 3 Voice Profile (+ Story Bank) | `/profile/voice` (My voice), `/profile/facts` (My career facts) | `services/settings.ts`, `prompts/voice-profile.ts`, `prompts/story-bank.ts`, `lib/ai/voice-context.ts` |
| 4 Humanizer | editor → Humanize tab | `lib/humanizer/*` (TS port of humanize.py/detect.py), `prompts/humanizer.ts`, `lib/text/diff.ts` |
| 5 Post Audit | editor → Audit tab | `prompts/post-audit.ts`, `agents/content-agent.ts#auditPost` |
| 6 Content Planner | `/planner`, `/calendar` | `services/planner.ts`, `prompts/content-planner.ts` |
| 7 Publishing | `/publishing`, `/integrations` | `services/publishing.ts`, `lib/linkedin/*`, `services/linkedin-connection.ts`, `services/sandbox-test.ts` |
| 8 Approval Center | `/approvals` | `services/approvals.ts` |
| 9 Automation engine | `/automations`, `/automations/[id]` | `services/workflows/*`, `agents/workflow-agent.ts`, `services/jobs.ts`, `services/dispatcher.ts`, `src/trigger/jobs.ts` |
| 10–11 Comments & Replies | `/engagement` (Comments), `/engagement/replies` | `services/comments.ts`, `services/replies.ts`, `agents/engagement-agent.ts`, `lib/linkedin/comments-api.ts` |
| 12 Profile Optimizer | `/profile` (Analyze My Profile, LinkedIn PDF import) | `services/profile.ts`, `agents/profile-agent.ts` |
| 13 Carousel Studio | `/carousels` | `services/carousels.ts`, `lib/carousel/*` |
| 14 Repurposer | `/repurpose` | `services/repurpose.ts`, `agents/repurposing-agent.ts` |
| 15–16 DM & Inbox | `/engagement/messages` (sort messages, write connection note) | `services/messages.ts`, `services/inbox.ts` |
| 17 Leads & CRM | `/engagement/people`, `/engagement/people/[id]` (People) | `services/leads.ts`, `/api/leads/export` |
| 18 Engagement Monitor | `/engagement/people` (Find people from your posts), `/engagement/[id]` | `services/engagement-monitor.ts`, `lib/integrations/apify.ts` (optional, disabled) |
| 19 Analytics | `/analytics` | `services/analytics.ts`, `services/content-audit.ts`, `services/metrics-import.ts`, `services/reports.ts` |
| 20 Multi-account prep / advocacy | `/settings/advocacy` | `Organization`, `OrganizationMembership`, `ConnectedAccount.accountType`, `prompts/employee-advocacy.ts` |
| Policies (Part 9) | `/settings/policies` | `services/policies.ts` |

## AI layer (`src/lib/ai`)
- `anthropic-client.ts` — one structured call: `client.beta.messages.parse` with `output_config.format = zodOutputFormat(schema)` and `effort`; server-side refusal fallbacks (`fallbacks: "default"`) for models that support them; system prompt + voice context as two cached blocks; PDF attachments; Zod re-validation with one repair attempt; typed error mapping; usage + cost recorded for every outcome (`AIUsage`); per-user rate limit and optional monthly budget.
- `prompt-manager.ts` — `definePrompt`/`runPrompt`; every prompt has a key, version, feature and its source skills.
- `untrusted.ts` — third-party text is wrapped in `<untrusted_input>`; closing tags neutralised; system rules forbid following embedded instructions; oversize input is rejected (never silently truncated).
- `model-config.ts` — default `claude-opus-5-5`, configurable per user/env; price table for cost estimates.
- Graceful degradation: without `ANTHROPIC_API_KEY` (or during an outage) all data stays readable/editable; AI buttons are disabled or return a clear error; drafts are never lost.

## Data model highlights (`prisma/schema.prisma`: 47 models, 48 tables)
- Content: `Post` → immutable `PostVersion` rows (content hash), `PostAsset` (+`AssetBlob`), `ContentIdea`, `ContentPlan`, `ContentCalendarItem`, `Carousel`/`CarouselSlide`.
- Control: `Approval` (version + hash bound), `PublishingAttempt` (idempotency key), `ScheduledJob`, `AutomationWorkflow`/`WorkflowStep`/`WorkflowExecution`/`WorkflowExecutionLog`, `ActionPolicy`, `Notification`, `AuditLog` (append-only trigger).
- Connections & secrets: `ConnectedAccount`, `OAuthCredential` (encrypted), `OAuthState` (hashed), `Integration`, `IntegrationCredential` (encrypted).
- Engagement & CRM: `CommentDraft`, `ReplyDraft`, `MessageDraft`, `ConversationImport`, `Lead`, `LeadTag`, `EngagementImport`, `HookTemplate`.
- Analytics: `ImportedPost`, `PostMetricSnapshot` (nullable metrics), `Report`, `AIUsage`.
- Identity: `User`, `UserSettings`, `UserProfile`, `VoiceProfile`, `VoiceSample`, `StoryBankEntry`, `Organization`, `OrganizationMembership`, `ProfileAnalysis`, `AdvocacyPlan`, `RateLimitBucket`.

## Approval & publishing integrity
1. Every edit creates a new `PostVersion`; `createVersion` invalidates approvals of older versions and cancels their scheduled jobs in the same transaction.
2. `approve()` locks the approval and post rows, re-computes the SHA-256 of the version (text + hashtags + format + asset ids) and requires that the owner was viewing that exact version.
3. `publishPost()` runs preflight checks (connection, permission, valid approval, content hash, policy/workflow, idempotency), atomically claims the post (`APPROVED|SCHEDULED|FAILED → PUBLISHING`), writes a `PublishingAttempt` with a unique idempotency key, calls LinkedIn once, and records SUCCEEDED / FAILED / UNKNOWN. UNKNOWN outcomes block retries until the owner resolves them.
4. Database triggers make `AuditLog` append-only and `Approval`/`PublishingAttempt` non-deletable.

## Background processing
`ScheduledJob` is the source of truth. The dispatcher claims due jobs with `FOR UPDATE SKIP LOCKED`, runs them sequentially (external writes one at a time), retries non-publishing failures with backoff, never auto-retries ambiguous publishing failures, recovers stale locks, starts due scheduled workflows and calendar-event workflows, and checks connection expiry hourly. Entry points: Trigger.dev (`run-scheduled-job` delayed runs, `process-workflow-execution`, `dispatch-sweeper` every 10 min), `/api/cron/dispatch` (Bearer `CRON_SECRET`), `npm run jobs:worker` (local), and the "Process due jobs now" button.

Workflow executions are resumable: each multi-item step stores progress in `context.progress`, stops when the time budget is reached and re-queues itself, so long runs fit serverless limits.

## Key decisions
See `docs/DECISIONS.md` (ADR-001 … ).
