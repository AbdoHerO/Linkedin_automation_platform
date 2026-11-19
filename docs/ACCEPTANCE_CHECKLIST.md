# Acceptance Checklist (brief Part 15)

_Last verified: 2026-11-19._ Status legend: ✅ verified here · 🔑 implemented and verified with mocks, live use needs the owner's credentials or action · ⛔ blocked by provider permissions (documented alternative in place).

"Mocked" means the official API contract (endpoints, headers, payloads, error codes) is exercised against a fake transport (`__setLinkedInFetchForTests`, `__setAnthropicClientForTests`). No test ever calls LinkedIn or Anthropic.

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Both skills repositories have been inspected | ✅ | `docs/REPOSITORY_AUDIT.md`, `docs/research/linkedin-skills-extraction.md`; submodules pinned in `vendor/skill-repos/` (linkedin-skills @32083c0, linkedin-agent-skill @add2c23) |
| 2 | Skill installation has been verified | ✅ | Both installed as Claude Code plugins with their documented marketplace method; `npm run skills:verify` → 8/8 OK (plugins present, submodules pinned, copied data files byte-identical to upstream) |
| 3 | All skill capabilities are mapped | ✅ | `docs/SKILL_INTEGRATION_MATRIX.md` (every capability of both packs → feature, file, provider, status), `docs/ORIGINAL_SKILL_GUIDE_ANALYSIS.md` (the 11 `/li-*` commands) |
| 4 | Next.js application runs | ✅ | Playwright starts the app and drives it in Chromium (`npm run test:e2e`): setup, sign-in, every sidebar page, draft → approval flow |
| 5 | PostgreSQL database connects | ✅ | `GET /api/health` → `"database": true`; integration tests run on real PostgreSQL 18 (`linkedin_assistant_test`) |
| 6 | Prisma migrations succeed | ✅ | `prisma migrate deploy` applies 2 migrations (47 models / 48 tables, append-only audit and no-delete triggers) before every integration and E2E run |
| 7 | Environment validation works | ✅ | `npm run env:check`, Settings → System, `/api/health` (names and states only); `tests/unit/security.test.ts` asserts secret values never appear in status output |
| 8 | LinkedIn OAuth connects the personal member account | 🔑 | `tests/integration/linkedin-oauth.test.ts`: hashed single-use state + cookie, code exchange, OIDC userinfo → `urn:li:person:…`, ownership confirmation, reconnect, disconnect. Live connection = owner action after setting `LINKEDIN_CLIENT_ID/SECRET` |
| 9 | Tokens are encrypted | ✅ | AES-256-GCM with key IDs and AAD (`src/lib/crypto/encryption.ts`); tests assert stored rows hold `enc:v1:…` and never the plaintext; `npm run keys:rotate` re-encrypts after rotation |
| 10 | Claude API generates content | 🔑 | `tests/integration/ai-and-workflows.test.ts` and module tests: structured outputs validated with Zod, usage/cost recorded in `AIUsage`, budget enforcement, untrusted-input wrapping. Live generation needs `ANTHROPIC_API_KEY` |
| 11 | Voice profile persists | ✅ | `tests/integration/content-modules.test.ts`: <3 samples refused before any AI call; `VoiceProfile` + 3 `VoiceSample` rows saved; regeneration and manual edits are versioned; the saved voice.md reaches the next writer prompt (`src/lib/ai/voice-context.ts`) |
| 12 | Humanizer works | ✅ | TypeScript port of `humanize.py` + `detect.py`: 24/24 golden parity tests against the unmodified Python (`tests/unit/humanizer.parity.test.ts`) |
| 13 | Post Audit works | 🔑 | `content-modules.test.ts`: 12-criteria audit stored on the current version with the five-check panel and a "not a reach prediction" disclaimer, without invalidating the approval; incomplete audits rejected. Live audits need `ANTHROPIC_API_KEY` |
| 14 | Content Planner works | 🔑 | `content-modules.test.ts`: plan + calendar slots at the li-plan default times in the owner's timezone (source recorded), owner-chosen time override, weekend warning, timezone validated before any AI call; drag-and-drop calendar in the UI. Live generation needs `ANTHROPIC_API_KEY` |
| 15 | Approval center works | ✅ | `tests/integration/approvals.test.ts` (version + SHA-256 binding, invalidation on edit, stale/unseen protection) and E2E `content-approval.spec.ts` (request → approve → edit invalidates) |
| 16 | Official LinkedIn publishing works with authorization | 🔑 | `tests/integration/publishing.test.ts`: Posts API (`Linkedin-Version: 202611`), little-text escaping, media uploads, UGC fallback for text on 403, idempotency, UNKNOWN outcome handling, no publish without a valid approval. Live publishing needs the owner's connection; optional connections-only test post |
| 17 | Scheduling works | ✅ | `ScheduledJob` + dispatcher (`FOR UPDATE SKIP LOCKED`), Trigger.dev tasks, cron endpoint, local worker; `ai-and-workflows.test.ts`: "enqueues idempotently and only schedules approved posts", "dispatches a due scheduled post exactly once" |
| 18 | Duplicate jobs are prevented | ✅ | Unique idempotency keys + atomic claims. Tests: "prevents duplicate executions for the same trigger key and concurrent manual runs", "never publishes the same approved version twice", "prevents duplicate publishing under concurrent requests" |
| 19 | Automation execution history persists | ✅ | `WorkflowExecution` + `WorkflowExecutionLog`; resumable steps, retry, cancel; tests in `ai-and-workflows.test.ts` |
| 20 | CRM works | ✅ | `tests/integration/leads.test.ts`, `tests/unit/leads-csv.test.ts` (CSV import/export with formula-injection protection, de-duplication by LinkedIn URL, follow-ups, tags) |
| 21 | Analytics reflect actual available data | ✅ | Only imported or manually entered metrics; missing values stay "not available" (never 0): `tests/unit/analytics-metrics.test.ts`, `tests/integration/analytics.test.ts` |
| 22 | Optional integrations are clearly separated | ✅ | Integrations page separates official LinkedIn, Claude and optional providers; Apify is disabled until a compliance review and explicit enablement (`tests/unit/apify.test.ts`); Publora/Pixfaro not used (documented) |
| 23 | Tests pass | ✅ | See "Latest verification run" below |
| 24 | Production build succeeds | ✅ | `npm run build` (see below) |
| 25 | Deployment documentation is complete | ✅ | `docs/DEPLOYMENT.md` (GitHub, CI, Neon, Vercel, Trigger.dev/cron, monitoring, checklist), `.github/workflows/ci.yml`, `vercel.json`, `trigger.config.ts` |
| 26 | No secrets are committed | ✅ | `env.md`, `.env.local`, `.env*` git-ignored (only `.env.example` with names); history scan for key patterns finds only the fake test values `sk-ant-test…`/`sk-ant-should…`; no commit ever touched the env files |
| 27 | No external action occurs without its required authorization | ✅ | Policies (DMs, invitations, likes locked DISABLED; publishing approval-required by default; auto-publish needs policy + per-workflow typed confirmation), publish preflight + approval hash check, comment API gated by scope + approval + confirmation; E2E checks locked policies and that publishing stays disabled without a connection |

## Latest verification run (2026-11-19)
| Check | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 problems |
| `npm test` | 351/351 passed (239 unit, 112 integration on real PostgreSQL) |
| `npm run test:e2e` | 35/35 passed (Chromium) |
| `npm run build` | Succeeded, no warnings |
| `npm run skills:verify` | 8/8 OK |

Details per module: `docs/FINAL_DELIVERY_REPORT.md` § 2 and § 4.
