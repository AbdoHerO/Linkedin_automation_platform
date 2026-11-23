# LinkedIn AI Automation Assistant

A personal LinkedIn operating system powered by Claude: drafting in your voice, humanizing and scoring, planning, approvals, official LinkedIn publishing, automation workflows, engagement assistance, CRM and analytics — with **nothing published without your approval**.

Built with Next.js 16 (App Router, TypeScript strict), Prisma 7 + PostgreSQL, Auth.js v5, the Anthropic Claude API (default `claude-opus-5-5`), the official LinkedIn API (OAuth 2.0 + Posts API), Trigger.dev v4, Tailwind 4 + shadcn/ui (RTL-ready), Vitest and Playwright.

## What it does
- **AI Content Studio** — idea → 3 hooks from 21 formulas → full draft in your voice → humanized and scored (five-check panel) → audited → versioned.
- **Approval Center** — every external action waits for you; approvals bind to the exact content version (SHA-256), any edit invalidates them.
- **Publishing** — official LinkedIn Posts API (text, image, video, PDF document), scheduling, idempotent and audited; safe connections-only test post.
- **Planner & Calendar** — weekly/monthly plans (Proof/Opinion/Teach/Story/Offer mix), engagement targets, drag-and-drop calendar.
- **Automations** — visual workflows (schedule, approved-draft, calendar, weekly report, expiring connection, chained triggers) with resumable execution, retries, history; auto-publishing only when you explicitly enable it per workflow.
- **Engagement** — comment drafts (9 types), reply triage, hook extractor, DM drafts, inbox triage, engagement monitor — all draft-first; nothing is sent automatically.
- **Profile Optimizer, Carousel Studio (PDF), Repurposer, Leads & CRM, Analytics (imported metrics, content audit), Voice Profile, Story Bank, Team advocacy planning, policies, audit trail.**
- **AI agents (MCP server)** — `/api/mcp` with personal access tokens (read / write / approve / publish scopes): any MCP client can write and publish posts, update the voice and career facts, manage the CV and job applications. See `docs/MCP.md` and `docs/MCP_TOOLS.md`.
- **Multi-user** — the owner invites people with one-time links; each gets a private workspace and connects their own LinkedIn through the same LinkedIn app and callback URL. See `docs/MULTI_USER.md`.

Original skills: [linkedin-agent-skill](https://github.com/Jakeschincariol/linkedin-agent-skill) (Jake Schincariol, MIT) and [linkedin-skills](https://github.com/sergebulaev/linkedin-skills) (Sergey Bulaev, MIT) — installed as Claude Code plugins and re-implemented as app features. See `docs/SKILL_INTEGRATION_MATRIX.md`.

## Quick start (Windows, Node 20.19+)
```bash
git clone --recurse-submodules <your repo url>
cd linkedin-ai-assistant
npm install
npm run db:local                 # terminal 1: local PostgreSQL (UTF-8), keep running
npm run env:generate-secrets     # fills AUTH_SECRET / APP_ENCRYPTION_KEY / CRON_SECRET in .env.local
npm run db:deploy                # apply migrations
npm run dev                      # terminal 2 → http://localhost:3000/setup
```
Then add your `ANTHROPIC_API_KEY`, `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` to `.env.local` yourself (see `docs/ENVIRONMENT_SETUP.md`), restart, and connect LinkedIn from **Integrations**. Optional local scheduler: `npm run jobs:worker`.

## Scripts
| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:local` | Local PostgreSQL (embedded, `.local-db/`) |
| `npm run db:migrate` / `db:deploy` / `db:status` / `db:seed` / `db:studio` | Prisma |
| `npm test` / `test:unit` / `test:integration` / `test:e2e` | Vitest (unit + integration with a real test DB) / Playwright |
| `npm run verify` | typecheck + lint + tests + production build |
| `npm run jobs:worker` | Local scheduler loop |
| `npm run trigger:dev` / `trigger:deploy` | Trigger.dev |
| `npm run env:generate-secrets` / `env:check` | Secrets & configuration status (never prints values) |
| `npm run keys:rotate` | Re-encrypt secrets after key rotation |
| `npm run user:reset-password -- <email>` | Temporary owner password |
| `npm run skills:verify` | Plugins installed, submodules pinned, data copies unmodified |

## Testing
- `npm test` — unit + integration tests (Vitest). Integration tests use the local `linkedin_assistant_test` database (started automatically if `npm run db:local` is not running). LinkedIn and Claude are mocked: no test can publish or spend credits.
- `npm run test:e2e` — Playwright (Chromium; run `npx playwright install chromium` once). It starts its own `next dev` on port 3200 with throwaway secrets, no provider keys, `.env.local` ignored, and a dedicated `linkedin_assistant_e2e` database emptied on every run. Stop `npm run dev` first (Next.js allows one dev server per folder).
- `npm run verify` — typecheck, lint, all Vitest tests and a production build.

## Production
Production runs at `https://auto-link.abdocloud.com` on a self-hosted VPS. The pieces are:
- `Dockerfile`: a Next.js standalone image.
- `docker-compose.yml`: the web server, a scheduler that calls `/api/cron/dispatch` every 30 s, and a one-shot Prisma migration.
- `Jenkinsfile`: build, database backup, migrate, deploy, then a health check.

CloudForge manages DNS, Nginx, the certificate and the encrypted environment file. To release a change, push to `main` and run the Jenkins pipeline. The Vercel + Neon setup is still documented as an alternative. See `docs/DEPLOYMENT.md`.

## Documentation
`docs/APPLICATION_REFERENCE.md` · `docs/ACTIONS_AND_ENDPOINTS.md` · `docs/MCP.md` · `docs/MCP_TOOLS.md` · `docs/MULTI_USER.md` · `docs/ARCHITECTURE.md` · `docs/ENVIRONMENT_SETUP.md` · `docs/LINKEDIN_OAUTH_SETUP.md` · `docs/SKILL_INTEGRATION_MATRIX.md` · `docs/ORIGINAL_SKILL_GUIDE_ANALYSIS.md` · `docs/DEPLOYMENT.md` · `docs/SECURITY.md` · `docs/USER_GUIDE.md` · `docs/REPOSITORY_AUDIT.md` · `docs/DECISIONS.md` · `docs/CODE_CONVENTIONS.md` · `docs/PROJECT_PROGRESS.md` · `docs/ACCEPTANCE_CHECKLIST.md` · `docs/FINAL_DELIVERY_REPORT.md`

## Safety by design
No scraping, no automated DMs/invitations/likes, no artificial engagement. LinkedIn features the API does not allow for personal apps (inbox, comments, analytics) work through drafts and imports. See `docs/SECURITY.md`.

## License & attribution
Application code: private to the owner. Third-party skill data in `src/lib/skills-data/` and the submodules in `vendor/skill-repos/` keep their MIT licenses and copyright notices.
