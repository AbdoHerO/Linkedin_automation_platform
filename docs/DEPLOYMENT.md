# Deployment

Two supported targets:
- **Self-hosted VPS** (current production, `https://auto-link.abdocloud.com`): Docker Compose built and started by Jenkins, PostgreSQL on the server, Nginx + Cloudflare managed by CloudForge. See [§ 6](#6-self-hosted-vps-docker-compose--jenkins--cloudforge).
- **Vercel + Neon + Trigger.dev** (§ 1–5).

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
2. Environment variables (Production): see `docs/ENVIRONMENT_SETUP.md` — at minimum `APP_URL` (your real Vercel URL, e.g. `https://<project>.vercel.app`), `DATABASE_URL`, `DIRECT_DATABASE_URL`, `APP_ENCRYPTION_KEY`, `AUTH_SECRET`, `SETUP_TOKEN`, `CRON_SECRET`. Provider keys (Claude, LinkedIn app, Google, OpenAI, JSearch, Apify) are added after sign-in in Settings → API keys (`docs/API_KEYS.md`); the matching environment variables are only optional fallbacks. Generate fresh values with `node scripts/generate-secrets.mjs --print-new` (never reuse local ones).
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

## 6. Self-hosted VPS (Docker Compose + Jenkins + CloudForge)

Production runs on the CloudForge VPS target `abdohero` (Ubuntu 24.04, arm64), project **HanoutPlusApp**.

```
Browser ─▶ Cloudflare (proxied, Full strict) ─▶ Nginx :443 (Origin CA certificate)
        ─▶ 127.0.0.1:8110 ─▶ auto-link-web (Next.js standalone)
                               ├─ backend.prod network ─▶ postgres-global (PostgreSQL 16), database `autolink`
                               └─ auto-link-scheduler ─▶ /api/cron/dispatch every 30 s (Bearer CRON_SECRET)
```

| Piece | File / place |
|---|---|
| Image | `Dockerfile`: targets `runner` (standalone server, non-root, also runs the scheduler) and `migrate` (Prisma CLI) |
| Services | `docker-compose.yml`: `autolink-web`, `autolink-scheduler`, `autolink-migrate` (profile `tools`), volume `auto-link-storage` for uploads |
| Pipeline | `Jenkinsfile`, Jenkins job `cloudforge-abdohero-b45d1a45/auto-link`, created by CloudForge from `github.com/AbdoHerO/Linkedin_automation_platform` (private, branch `main`) |
| Configuration | CloudForge credential **auto-link env production** (`.env.production`), stored encrypted; Jenkins decodes it per build and deletes it afterwards |
| Domain | Cloudflare `A` record (proxied), Nginx site and Origin CA certificate, all managed by CloudForge |
| Backups | `pg_dump` before every migration: `/var/lib/jenkins/backups/auto-link/*.dump` (last 10) |

**Pipeline modes** (`DEPLOY_MODE`):
- `deploy`: build, back up, migrate (`prisma migrate deploy`), replace the containers, then smoke-test `/api/health`.
- `rebuild-no-cache`: the same, but every image layer is rebuilt.
- `restart`: recreate the containers from the current image, for example after editing the environment credential.
- `rollback`: start an older image (`ROLLBACK_TAG=b3`). Migrations are forward-only.

Images are tagged `b<build>`; the five newest are kept, and `current` is the one running.

**Release a change:** push to `main`, then run the pipeline from CloudForge (Jenkins Pipelines → auto-link → Run) or from Jenkins (*Build with Parameters*). Pushing alone does not deploy.

**Environment file** (edit in CloudForge → Secrets → *auto-link env production*; then run the pipeline with `restart`):

| Variable | Production value |
|---|---|
| `APP_URL` | `https://auto-link.abdocloud.com` |
| `DATABASE_URL` | `postgresql://autolink:…@postgres-global:5432/autolink` (role and database dedicated to this app) |
| `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `CRON_SECRET`, `SETUP_TOKEN` | Generated for production only (never reuse local values) |
| `LINKEDIN_REDIRECT_URI` | `https://auto-link.abdocloud.com/api/integrations/linkedin/callback` |
| `ANTHROPIC_API_KEY`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | Optional fallbacks. Since 2026-11-24 the owner sets them in the app (Settings → API keys) |
| `OPENAI_API_KEY` (optional) | AI post images (GPT Image). Without it, template images only |
| `JSEARCH_API_KEY` (optional) | Automatic job search (RapidAPI JSearch). Without it, jobs are added by pasting |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional) | Gmail sending from the user's own address (Settings → Email). Redirect URI to register in Google Cloud: `https://auto-link.abdocloud.com/api/integrations/google/callback`. See `docs/GMAIL_SETUP.md` |

**First start:**
1. Open `https://auto-link.abdocloud.com/setup`.
2. Enter the `SETUP_TOKEN` (reveal it in CloudForge → Secrets) and create the owner account. `/setup` locks itself once a user exists.
3. In the LinkedIn Developer Portal, add the production redirect URL above.

**Video guide (`/guide`):** the guide is rendered by code in the browser (`src/components/guide-video/`), so there is no video file to install: it ships with every deploy. Its inputs live in the repository: `timeline.json` (chapters, narration timings, highlighted elements), `public/guide/audio/*.mp3` (French narration, one file per chapter) and `public/guide/shots/*.webp` (screenshots of the demo data). They are regenerated by the video project's `tools/export_guide.py`. The old `storage/guide/tutorial.mp4` is no longer used and can be deleted from the volume.

**Operations:**
- Logs: `docker logs -f auto-link-web` and `docker logs -f auto-link-scheduler`.
- Status: `docker compose -p auto-link ps`.
- Restore a backup into the same database:
  ```
  docker run --rm -i --network backend.prod postgres:16-alpine pg_restore --clean --if-exists --no-owner -d "<DATABASE_URL>" < file.dump
  ```
  Stop `auto-link-web` before restoring.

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
