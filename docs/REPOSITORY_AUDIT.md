# Repository Audit (Milestone 0 — Discovery)

Date: 2026-11-19 · Auditor: Claude Code (Opus 5.5)

## 1. Starting point (existing project)

| Item | Finding |
|---|---|
| Folder | `d:\Linkedin automation` — not a git repository; contained `prompt.md` (master brief), `env.md` (owner's private credential notes) and `LinkedIn-Agent-Skill-Guide.docx` (reference guide). No application code. |
| Node / npm | Node **20.19.6**, npm **10.8.2** (pnpm not installed → npm used) |
| Git | 2.52 (global identity configured) · GitHub CLI 2.102 |
| Python | 3.14.0 (`python`); a separate 3.14.2 answers to `python3` |
| Claude Code | 2.1.325 (VS Code extension) |
| Docker | CLI 29.1 installed, Docker Desktop daemon **not running** → local PostgreSQL provided by `embedded-postgres` instead (ADR-004) |
| PostgreSQL | Not installed → embedded PostgreSQL 18 (`npm run db:local`) |
| Existing files preserved | `prompt.md` (tracked), `env.md` and the `.docx` (git-ignored, never committed) |

> ⚠️ Security note: during discovery, an attempt to inspect `env.md` with values masked leaked the **LinkedIn Primary Client Secret** into the Claude Code transcript because the file is not `KEY=VALUE` formatted. The owner was told immediately. **Action required: regenerate the client secret in the LinkedIn Developer Portal** (Auth tab) and put the new one only in `.env.local`. `env.md` is git-ignored.

## 2. Skill installation (documented methods, verified)

| Repository | Method | Result |
|---|---|---|
| `sergebulaev/linkedin-skills` @ `32083c0` (v1.1.29, MIT, © 2026 Sergey Bulaev) | `claude plugin marketplace add sergebulaev/linkedin-skills` + `claude plugin install linkedin-skills@linkedin-skills` (CLI equivalents of the `/plugin` commands) | ✅ installed, user scope. `claude plugin details` → **12 skills**, 0 hooks, 0 MCP servers, 0 agents (~2.1k always-on tokens) |
| `Jakeschincariol/linkedin-agent-skill` @ `add2c23` (v1.0.0, MIT, © 2026 Jake Schincariol) | `claude plugin marketplace add Jakeschincariol/linkedin-agent-skill` + `claude plugin install linkedin-agent@linkedin-agent-skill` | ✅ installed, user scope. **11 skills** (`li-audit, li-carousel, li-comment, li-dm, li-human, li-inbox, li-plan, li-post, li-profile, li-reply, li-repurpose`), 0 hooks/MCP (~1.3k always-on tokens) |

Both repositories are also pinned as **git submodules** under `vendor/skill-repos/` (unmodified, licenses intact) for inspection and as development resources.

### Windows compatibility
- `linkedin-skills/.claude/skills/` is a **symlink mirror**. With `core.symlinks=false` (Windows default) the 12 entries are checked out as one-line text files (`../../skills/linkedin-humanizer`, 31–39 bytes) — a plain clone would load **no** skills. The repo's own mirror test and `selftest.py` only check names, so they pass falsely. ➜ We did **not** rely on the mirror; the documented plugin method works (verified with `claude plugin details`).
- `linkedin-agent-skill` has no symlinks.
- Jake's Python scripts: pure standard library, read files as UTF-8 explicitly, but **print to the console in the system code page**. On Windows (`cp1252`) `humanize.py --json` crashes with `UnicodeEncodeError` on characters such as `′`. Workaround: `python -X utf8 …` or `set PYTHONIOENCODING=utf-8`. Docs use `python3`, which on this machine is a different interpreter than `python`.
- `linkedin-skills` scripts: the `.env` loader searches upward beyond the repo; `selftest.py`/sync scripts rewrite `.codex-marketplace/` (would dirty the submodule — do not run inside `vendor/`).

## 3. Skill inventory

### Repository A — `linkedin-skills` (12 skills; the brief listed 11)
| Skill | What it does | Brief mapping |
|---|---|---|
| linkedin-post-writer | Posts from 20 hook formulas + founder angles, approval card | Post Writer |
| linkedin-comment-drafter | Comment on a post URL, templates, 200–350 chars | Comment Drafter |
| linkedin-reply-handler | Reply to one comment or sweep a thread; 2-level threading rules | Reply Handler |
| linkedin-humanizer | Rewrite + `--mode audit` (the brief's "Post Audit"), voice-profile builder, emoji scorer, detector-spread tester, rules explainer, illustration | Humanizer + Post Audit |
| linkedin-hook-extractor | Reverse-engineer a hook into a blank template | Hook Extractor |
| linkedin-content-planner | 7-day plan, pillars, founder plan | Content Planner |
| linkedin-thread-monitor | Track author replies to your comments, follow-ups in a 6–24h window | Engagement Monitor (part 1) |
| linkedin-engager-analytics | Likers/commenters grouped by ICP fit (peer/aspirational/prospect) | Engagement Monitor (part 2) |
| linkedin-profile-optimizer | Headline/About/Featured/Experience rewrites | Profile Optimizer |
| linkedin-employee-advocacy | Team program: 14-day launch, governance, cadence, ROI | Employee Advocacy |
| linkedin-repurposer | Other-platform content → native LinkedIn post | Repurposer |
| linkedin-interviewer | Story Bank interview (receipts, turning points, positions) | *not in the brief's list* → Story Bank |

Optional providers (all **disabled/optional** in this app): **Apify** (read-side scraping actors, $5/month free credit, $1–5 per 1,000 results), **Publora** (third-party publishing, free tier 15 posts/month), **Pixfaro** (image generation, $0.041–$0.238 per image) — see `docs/ENVIRONMENT_SETUP.md`.

### Repository B — `linkedin-agent-skill` (11 commands)
`/li-post` (21 hook formulas, 3 hooks + draft, humanized), `/li-comment` (9 comment types), `/li-reply` (lead/substance/peer/support/noise), `/li-profile` (12-part, 100-point rubric), `/li-plan` (week plan + 10 engagement targets), `/li-human` (two Python tools, five checks), `/li-carousel` (8–12 slides, 1080×1350 PDF), `/li-repurpose` (extract → week of posts), `/li-dm` (200-char invite + 3 messages), `/li-inbox` (lead/recruiter/peer/ask/spam), `/li-audit` (engagement rate, reach multiple). Data: `hooks.json`, `rubric.json`, `slop.json`, `templates/voice.md`. **No tests** in the repo.

## 4. Python utility analysis (Part E)

| | `humanize.py` | `detect.py` |
|---|---|---|
| Purpose | Three cleaning passes: invisible characters, typography, slop lexicon; reports structural tells | Five-check panel (burstiness, specificity, slop density, fingerprint, voice) → human score 0–100, verdict PASS/REVIEW/FLAGGED |
| Dependencies | stdlib only (`argparse, json, os, re, sys, unicodedata`) + `slop.json` | stdlib only (+`statistics`) + `slop.json` |
| Input | file path or stdin; `--lexicon` | one file (or two for before/after); `--json` |
| Output | cleaned text (stdout/`-o`), report to stderr or `--json` | console panel or JSON; exit code 1 when not PASS |
| Windows | works; console output crashes on non-cp1252 characters without `-X utf8` | same |
| Tests in repo | none | none |
| Security | reads local files only, no network, no subprocess | same |
| Quirks preserved | phrases ending in `?` only match before a word character (`\b` after `\?`); `leveraged` not in lexicon | double-counts overlapping lexicon entries (`delve into` + `delve`) |

**Decision (ADR-007):** re-implement the documented behaviour in TypeScript (`src/lib/humanizer`), reading the original `slop.json`; keep the Python scripts untouched as development utilities; no Python service. Parity is proven by golden fixtures generated by running the original scripts (`node scripts/generate-humanizer-golden.mjs`) — **24/24 parity tests pass** (cleaned text byte-identical, reports identical, scores within ±0.1).

`linkedin-skills` Python (`lib/*.py`, `scripts/*.py`): Apify/Publora/Pixfaro HTTP clients, URL parser, config checks, self-test. Not ported (TypeScript services re-implement the needed parts); their unsafe parts (scraping engagers into prospect lists, retry loops that can duplicate comments, `schedule_post.py` without approval, executing `LINKEDIN_SKILLS_CUSTOM_POSTER`) are deliberately excluded. Full extraction: `docs/research/linkedin-skills-extraction.md`.

## 5. Official LinkedIn API findings (2026-11-19)
- OAuth 2.0 authorization code flow; 60-day access tokens; **refresh tokens are partner-only** → reauthorization workflow + expiry reminders.
- Identity via OIDC `GET /v2/userinfo` (`sub` → `urn:li:person:{sub}`, implied by the docs).
- Publishing: **Posts API** `POST /rest/posts` (`Linkedin-Version: 202611`, `X-Restli-Protocol-Version: 2.0.0`). Docs show organization authors; person authors with `w_member_social` are *implied*. The "Share on LinkedIn" page still documents the legacy `ugcPosts` API for members → used as an automatic fallback for text posts on 403.
- Images/Videos/Documents: person-owned uploads are documented; `w_member_social` tokens are write-only (no status reads).
- Comments/reactions need `w_member_social_feed` (Community Management API) → not available; comments are drafts.
- Messaging, member post analytics (`r_member_postAnalytics`), reading own posts (`r_member_social`) are restricted → manual imports.
- Versioning: monthly versions, ≥1 year support; 202601–202611 active.
