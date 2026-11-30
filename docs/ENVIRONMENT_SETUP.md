# Environment Setup

All configuration lives in environment variables. **You fill them in yourself** — never paste secrets into a chat with an AI assistant.

- Local development: copy `.env.example` to `.env.local` (already created for you with empty values) and fill it in. `.env.local` is git-ignored.
- Production (Vercel): Project → Settings → Environment Variables. Use **different** secrets from your local ones.
- Check what is configured at any time: **Settings → System & audit** in the app (shows only *configured / missing / invalid*, never values), `GET /api/health`, or `npm run env:check`.

Generate the local random secrets (`AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `CRON_SECRET`) without printing them:

```bash
npm run env:generate-secrets
```

> **Provider keys are managed in the app** (Settings → API keys, see `docs/API_KEYS.md`): Claude, the LinkedIn app, Google (Gmail), OpenAI images, JSearch and Apify. The variables below for those providers are optional server-wide fallbacks; leave them empty when the keys are set in the app.

## Variables

| Variable | Required | Where to get it | Used for |
|---|---|---|---|
| `APP_URL` | yes | Your app's base URL. Local: `http://localhost:3000`. Production: your real deployed URL (e.g. the Vercel domain you see after the first deploy) — never a made-up URL. | Absolute links, OAuth redirect, cookies |
| `DATABASE_URL` | yes | Local: `npm run db:local` prints `postgresql://postgres:postgres@localhost:54329/linkedin_assistant` (pre-filled). Production: Neon → Project → Connection Details → **pooled** connection string. | All data |
| `DIRECT_DATABASE_URL` | optional | Neon **direct** (non-pooled) string. | Prisma migrations through a pooler |
| `ANTHROPIC_API_KEY` | yes (for AI) | console.anthropic.com → API Keys. Pay-as-you-go. | Drafting, humanizer rewrite, audits, planning, triage, analysis. Without it the app works but AI buttons are disabled. |
| `ANTHROPIC_MODEL` | optional | Default `claude-opus-5-5` ($4/$20 per MTok). Cheaper: `claude-sonnet-5-5` ($2/$10), `claude-haiku-5-5` ($0.10/$0.50). | Model choice (also per user in Settings) |
| `LINKEDIN_CLIENT_ID` | yes (for LinkedIn) | LinkedIn Developer Portal → your app "Automation Assistant" → **Auth** tab | OAuth |
| `LINKEDIN_CLIENT_SECRET` | yes (for LinkedIn) | Same page → Primary Client Secret. **Regenerate it** (it was exposed during setup — see REPOSITORY_AUDIT.md). | Token exchange, token introspection |
| `LINKEDIN_REDIRECT_URI` | yes | Local: `http://localhost:3000/api/integrations/linkedin/callback`. Production: `https://<your-domain>/api/integrations/linkedin/callback`. Must match an **Authorized redirect URL** in the Auth tab exactly. | OAuth callback |
| `LINKEDIN_API_VERSION` | optional | `YYYYMM`; default `202611` (supported until 2027-11-16). See learn.microsoft.com/linkedin/marketing/versioning. | `Linkedin-Version` header |
| `LINKEDIN_SCOPES` | optional | Default `openid profile email w_member_social` — exactly the scopes your app has. Add `w_member_social_feed` only if LinkedIn approves the Community Management API for you. | OAuth scopes |
| `APP_ENCRYPTION_KEY` | yes | `npm run env:generate-secrets` (32 random bytes, base64) | AES-256-GCM encryption of OAuth tokens and provider credentials |
| `APP_ENCRYPTION_KEY_PREVIOUS` | optional | Your old key(s), comma-separated, only while rotating (`npm run keys:rotate`). | Key rotation |
| `AUTH_SECRET` | yes | `npm run env:generate-secrets` | Signs/encrypts session cookies (Auth.js) |
| `SETUP_TOKEN` | production | Any long random string (`node scripts/generate-secrets.mjs --print-new`). Remove it after creating the owner account. | Protects the first-owner setup page in production |
| `TRIGGER_SECRET_KEY` | optional | cloud.trigger.dev → project → API keys (`tr_dev_…` / `tr_prod_…`). Free tier available. | Background jobs (scheduled publishing, workflows) |
| `TRIGGER_PROJECT_ID` | with Trigger | Trigger.dev project ref (`proj_…`) | `trigger.config.ts` |
| `CRON_SECRET` | production | `npm run env:generate-secrets` | Protects `/api/cron/dispatch` (Vercel Cron sends it as a Bearer token) |
| `OPENAI_API_KEY` (alias `OPENAI_KEY`), `OPENAI_IMAGE_MODEL`, `OPENAI_TEXT_MODEL` | optional | platform.openai.com → API keys. **Paid per use** (OpenAI pricing). The image model defaults to `gpt-image-2.6-flare` (`gpt-image-1` was retired in October 2026). The text model is picked from the key's model list when left empty. | AI-illustrated post images in Content. Also the **backup writer** for every AI feature when Claude has a billing or key problem. Without it, posts get the built-in template images (free) and Claude problems surface as errors. |
| `JSEARCH_API_KEY` | optional | rapidapi.com → subscribe to the JSearch API (free tier, about 200 requests/month) → copy your RapidAPI key | Automatic job discovery on the Jobs page. Without it, you add jobs by pasting an ad or a link |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | optional | Google Cloud Console → Gmail API + OAuth client (Web application), redirect URI `<APP_URL>/api/integrations/google/callback` — see `docs/GMAIL_SETUP.md` | Settings → Email: send emails from your own Gmail (applications, follow-ups) |
| `GOOGLE_REDIRECT_URI` | optional | Only if the redirect differs from `<APP_URL>/api/integrations/google/callback` | Gmail OAuth callback |
| `APIFY_TOKEN` | optional, disabled | console.apify.com → Settings → Integrations. **Paid** ($5/month free credit; $1–5 per 1,000 results). Third-party scraping data, not official LinkedIn API — stays disabled until you record a compliance review in the app. | Engagement Monitor read-side imports |
| `PUBLORA_API_KEY`, `LINKEDIN_PLATFORM_ID` | optional, unused | app.publora.com (free tier 15 posts/month per linkedin-skills README) | Documented alternative publisher; this app publishes through the official LinkedIn API and does not use Publora |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | optional | AWS S3 or Cloudflare R2 (S3 API token). R2: endpoint `https://<account>.r2.cloudflarestorage.com`, region `auto`. | Media storage; required for videos > 4 MB in production |

`NODE_ENV` is set automatically by Next.js — do not set it in `.env.local`.

## Minimal local setup (Windows, PowerShell or Git Bash)

```bash
npm install
npm run db:local            # terminal 1 — keep it running
npm run env:generate-secrets
npm run db:deploy           # apply migrations
npm run dev                 # terminal 2 → http://localhost:3000/setup
```
Then fill `ANTHROPIC_API_KEY` and the LinkedIn values in `.env.local` and restart `npm run dev`.

## Production
Set every "yes"/"production" variable in Vercel (Production environment), plus `DATABASE_URL`/`DIRECT_DATABASE_URL` from Neon. Trigger.dev tasks need the same server variables configured in the Trigger.dev dashboard (Environment Variables): `DATABASE_URL`, `ANTHROPIC_API_KEY`, `APP_ENCRYPTION_KEY`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI`, `APP_URL`, optional `S3_*`. See `docs/DEPLOYMENT.md`.
