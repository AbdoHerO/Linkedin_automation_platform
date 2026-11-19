# Security & Permissions Assessment

## Threat model (single-owner personal tool)
Assets: LinkedIn access token (can post as the owner), Anthropic API key (spend), owner account, drafts/leads/conversations (personal data). Main risks: unauthorized publishing, token theft, account takeover, prompt injection from imported content, CSRF/open redirects, secret leakage via logs or git, runaway AI spend, LinkedIn account restrictions caused by automation.

## Controls
| Area | Control |
|---|---|
| Authentication | Auth.js v5 (pinned beta.32, includes the July 2026 security fixes) with credentials; scrypt (N=32768) password hashes; ≥12-char passwords with 3 character classes; DB-backed login rate limit (10 / 15 min per email+IP); constant-time behaviour for unknown emails; 7-day JWT sessions in httpOnly cookies (`__Secure-` prefix on HTTPS). |
| First-run takeover | `/setup` works only while no user exists (advisory lock + transaction). In production it also requires `SETUP_TOKEN`. |
| Authorization | Every service query is scoped by `userId`; Server Actions and Route Handlers re-verify the session (`runAction`, `getCurrentUser`); the proxy is only an optimistic redirect. Integration tests check cross-user access. |
| Secrets at rest | OAuth tokens and provider credentials: AES-256-GCM, random IV, auth tag, key id, additional authenticated data bound to the row; rotation via `APP_ENCRYPTION_KEY_PREVIOUS` + `npm run keys:rotate`. Tokens never reach the browser, logs, URLs or audit metadata (tests assert this). |
| Secrets in config | `.env.local`, `env.md`, `.env*` are git-ignored; `.env.example` holds names only; the status UI/`env:check`/`/api/health` show names and states, never values; `server-only` guards prevent client bundling of server modules. |
| OAuth | Authorization Code Flow; 256-bit `state`, hashed in DB, single-use, 10-min TTL, plus httpOnly SameSite=Lax cookie (double submit); exact scopes; identity verified via OIDC userinfo; ownership confirmation required before publishing; account-confusion guards; no open redirect (`next` must be a relative path). |
| Publishing | Approval bound to version + SHA-256 content hash; preflight checks; atomic claim; unique idempotency keys; unknown outcomes block retries; daily publishing limit; policy + per-workflow opt-in (typed confirmation) for automation; never DMs/invitations/likes. |
| CSRF | Server Actions (Next.js origin checks); state-changing route handlers verify same-origin (`Origin`/`Sec-Fetch-Site`); SameSite cookies. |
| Uploads | MIME type sniffed from magic bytes, size limits per kind, owner checks, private download route with `nosniff`. |
| Prompt injection | Imported/third-party text wrapped as untrusted data with neutralised delimiters; system prompts forbid following embedded instructions; structured outputs + Zod validation; no tool execution by the model. |
| AI spend | Per-user AI rate limit (60/h), optional monthly budget, usage + cost per call. |
| SSRF (URL repurposing) | http(s) only, private/loopback addresses rejected, size and time limits, no cookies. |
| Headers | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS in production; `X-Powered-By` removed. |
| Audit | Append-only `AuditLog` (UPDATE/DELETE rejected by trigger); approvals and publishing attempts cannot be deleted. |
| Cron | `/api/cron/dispatch` requires `Authorization: Bearer CRON_SECRET` (constant-time compare). |
| Third-party skills | Plugins inspected before install (no hooks, no MCP servers); vendor scripts never run by the app; unsafe behaviours of the skills (engager harvesting, auto-reactions, unapproved scheduling, custom-poster command execution) are not ported. |
| Data minimisation | Only the OIDC identity fields needed; no feed/inbox scraping; Apify integration disabled until a compliance review is recorded. |

## Permissions matrix (LinkedIn)
| Capability | Scope | Status in this app |
|---|---|---|
| Sign in identity | `openid profile email` | Used (identity display, URN) |
| Create posts (text/image/video/document) | `w_member_social` | Used, behind approvals |
| Comments, reactions | `w_member_social_feed` | Not granted → drafts only |
| Read own posts / analytics | `r_member_social`, `r_member_postAnalytics` | Not granted → manual imports |
| Messages / invitations | Partner-only | Never automated |

## Known incidents & residual risks
- **2026-11-19:** the LinkedIn Primary Client Secret from `env.md` was printed into the Claude Code transcript during discovery. **Regenerate it** in the Developer Portal; `env.md` is git-ignored.
- Single factor login (no 2FA) — acceptable for a personal tool behind HTTPS; consider adding passkeys/2FA before multi-user use.
- In-memory nothing: rate limits are DB-backed, so they hold across serverless instances.
- The Posts API for person authors is implied (not explicit) in LinkedIn docs; verify with the connections-only test post. The UGC fallback covers text posts.

## Do / don't for operators
- Do run `npm run skills:verify` after updating submodules; do keep `.env.local` out of backups shared with others.
- Don't run `linkedin-skills` Python scripts inside `vendor/` (they read `.env` upward and rewrite files).
- Don't enable automatic publishing unless you understand that approved posts will go out at their scheduled time without another click.
