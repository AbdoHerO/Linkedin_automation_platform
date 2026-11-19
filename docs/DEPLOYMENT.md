# Deployment (GitHub + Vercel + Neon + Trigger.dev)

Nothing in this guide is performed automatically — deploying uses your own accounts.

## 1. Repository
```bash
git remote add origin https://github.com/<you>/linkedin-ai-assistant.git   # private repository recommended
git push -u origin develop
```
Work happens on `develop`; open a pull request into `main` (or set `develop` as Vercel's production branch). Submodules (`vendor/skill-repos/*`) are public repositories; Vercel does not need them to build.

**CI** (`.github/workflows/ci.yml`) runs on every push to `main`/`develop` and on pull requests: typecheck → lint → unit + integration tests against a PostgreSQL 17 service → production build → Playwright end-to-end tests. It needs **no repository secrets**: LinkedIn and Claude are mocked in Vitest, and the E2E server uses throwaway keys with no provider credentials. Protect `main` with "require status checks to pass" so Vercel only deploys verified commits.

## 2. Database (Neon)
1. Create a Neon project (PostgreSQL 16+), database `linkedin_assistant`.
2. Copy the **pooled** connection string → `DATABASE_URL`; the **direct** one → `DIRECT_DATABASE_URL`.
3. Apply migrations from your machine (or CI): `DATABASE_URL=… DIRECT_DATABASE_URL=… npx prisma migrate deploy`.
   Migrations include database triggers (append-only audit log). `migrate deploy` needs no shadow database.

## 3. Vercel
1. Import the GitHub repository; framework preset **Next.js**; build command `npm run build` (runs `prisma generate`).
2. Environment variables (Production): see `docs/ENVIRONMENT_SETUP.md` — at minimum `APP_URL` (your real Vercel URL, e.g. `https://<project>.vercel.app`), `DATABASE_URL`, `DIRECT_DATABASE_URL`, `ANTHROPIC_API_KEY`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI` (`https://<your domain>/api/integrations/linkedin/callback`), `APP_ENCRYPTION_KEY`, `AUTH_SECRET`, `SETUP_TOKEN`, `CRON_SECRET`. Generate fresh values with `node scripts/generate-secrets.mjs --print-new` (never reuse local ones).
3. Deploy. Visit `https://<domain>/setup`, enter the `SETUP_TOKEN`, create the owner account, then remove `SETUP_TOKEN` (setup is locked anyway once a user exists).
4. LinkedIn Developer Portal → Auth → add the production redirect URL. Then Integrations → Connect LinkedIn.
5. Function duration: AI-heavy pages export `maxDuration = 300` (Fluid compute). If your plan limits it, keep `effort` low/medium or use Trigger.dev for workflows.
6. Uploads: Vercel limits request bodies to ~4.5 MB. Configure S3/R2 (`S3_*`) for larger videos/PDFs.

## 4. Scheduler (choose one)
- **Trigger.dev (recommended):** create a project, set `TRIGGER_SECRET_KEY` (prod key) and `TRIGGER_PROJECT_ID` in Vercel; in the Trigger.dev dashboard add the server variables (`DATABASE_URL`, `ANTHROPIC_API_KEY`, `APP_ENCRYPTION_KEY`, `LINKEDIN_*`, `APP_URL`, `S3_*`). Deploy tasks: `npx trigger.dev@4.8.6 login`, `npm run db:generate`, `npm run trigger:deploy`. Scheduled posts run as delayed tasks; a sweeper runs every 10 minutes.
- **Vercel Cron:** `vercel.json` calls `/api/cron/dispatch` daily (Hobby limit). On Pro, change the schedule to `*/5 * * * *` for 5-minute precision.
- **External cron:** any scheduler calling `GET https://<domain>/api/cron/dispatch` with header `Authorization: Bearer <CRON_SECRET>` every 1–5 minutes.

## 5. Logging & monitoring
- Structured JSON logs (`src/lib/logger.ts`) with secret redaction → Vercel Logs / Log Drains.
- `GET /api/health` → 200 when the database is reachable and the core variables (`DATABASE_URL`, `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `APP_URL` in production) are valid; feature keys still missing (Claude, LinkedIn, …) are listed in `featuresAwaitingConfiguration` without failing the probe. Names only, never values. Point an uptime monitor at it.
- In-app: failed publishing/workflows create notifications; Settings → System shows the audit trail and AI spend.

## Deployment checklist
| Check | How to verify |
|---|---|
| Production build | `npm run build` succeeds locally and on Vercel |
| Database connection | `/api/health` → `"database": true` |
| Migrations | `npx prisma migrate status` → "Database schema is up to date" |
| Environment configuration | Settings → System: no red items; `/api/health` → `missingConfiguration: []` and `featuresAwaitingConfiguration: []` |
| Authentication | `/setup` locked after owner creation; `/overview` redirects to `/login` when signed out |
| Secure cookies | Cookies named `__Secure-authjs.session-token`, `HttpOnly`, `Secure` over HTTPS |
| HTTPS | Vercel domain/custom domain with TLS; HSTS header present |
| OAuth callback | Integrations → Connect → returns with "LinkedIn connected"; redirect URL registered exactly |
| Publishing | Integrations → Verify publishing (connections-only test post) → delete it |
| Background jobs | Schedule an approved test post 5 minutes ahead (or use Process due jobs now); Trigger.dev dashboard shows the run |
| Error handling | `/api/cron/dispatch` without token → 401; disconnect LinkedIn → publishing blocked with a clear message |
| No exposed secrets | `git log -p | grep -i secret` shows no values; `.env.local`/`env.md` not tracked (`git ls-files`) |
