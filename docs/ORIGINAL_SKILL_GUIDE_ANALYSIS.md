# Original Skill Guide Analysis — LinkedIn Agent Skill

Source: `LinkedIn-Agent-Skill-Guide.docx` (owner's reference document, same content as the Abdallah AI guide and its Google Doc) and the repository **github.com/Jakeschincariol/linkedin-agent-skill** @ `add2c23` — MIT License, © 2026 Jake Schincariol ([opusjake.ai](https://opusjake.ai)). Data files reused unmodified: `hooks.json`, `rubric.json`, `slop.json`, `templates/voice.md` (see `src/lib/skills-data/linkedin-agent-skill/LICENSE`).

> The guide also contains an unrelated advertisement (VOSU image/video service). It is not part of the skill and was ignored.

## Installation (as documented, verified)
- Chat install: paste the repo link + "Install this skill, then confirm /li-post works."
- Claude Code: `/plugin marketplace add Jakeschincariol/linkedin-agent-skill` then `/plugin install linkedin-agent` — performed with the CLI equivalents (`claude plugin marketplace add …`, `claude plugin install linkedin-agent@linkedin-agent-skill`); `claude plugin details` lists 11 skills, no hooks, no MCP servers.
- Manual: copy `skills/li-*` to `~/.claude/skills/`.
- Voice profile: `~/.claude/linkedin/voice.md` — the app's Voice Profile page can **download** a compatible `voice.md`; the deployed app reads the database copy.

## The original workflow
Idea → Draft → Humanize → Score → Approve ("you read it, you paste it"). The app keeps these five stages and extends the last one: **Approve → Publish through the authorized LinkedIn API** (only for the exact approved version, see `docs/ARCHITECTURE.md`).

## The five humanizer checks (`detect.py`, ported 1:1)
| Check | Measures | Score mapping (human → machine) |
|---|---|---|
| BURSTINESS | sentence-length coefficient of variation | 0.70 → 0.22 |
| SPECIFICITY | numbers + distinct capitalised names per 100 words | 6.0 → 0.5 |
| SLOP DENSITY | lexicon hits per 100 words | 0 → 4 |
| FINGERPRINT | invisible chars ×4, em dashes ×2, curly quotes, ellipses, hard spaces per 1,000 chars | 0 → 12 |
| VOICE | contractions (35%), personal pronouns (35%), structural tells (30%), −12 for uniform bullets | — |

Verdict: overall = 0.6 × mean + 0.4 × weakest; PASS ≥70 with no check <55; REVIEW ≥50; else FLAGGED. The app shows the original disclaimer: local heuristics, not GPTZero/Originality/Copyleaks/Winston/Turnitin, never proof of human authorship or "undetectable". For FR/AR/Darija, English-only checks are marked not applicable (documented extension).

## The eleven commands → application
| Command | Original behaviour | Application module | API permission needed | Manual-only part |
|---|---|---|---|---|
| `/li-post` | idea → 3 hooks from 21 formulas → draft → humanize → copy block | AI Content Studio (`/studio`): 3 hooks (switchable), draft, deterministic humanizer + five-check score, audit, versions, approval → publish | Publishing: `w_member_social` ✅ | — |
| `/li-comment` | 9 comment types, 2 options of different types, batch mode | Comments & Replies → Comments (`/engagement-assistant`) | Posting comments: `w_member_social_feed` ❌ | Owner posts the comment ("Mark as posted manually") |
| `/li-reply` | triage lead/substance/peer/support/noise, reply in that order | Comments & Replies → Replies | `w_member_social_feed` ❌ (and reading comments: `r_member_social_feed` ❌) | Paste comments; post replies manually |
| `/li-profile` | 12-part rubric /100, fix-first rewrites, honest re-score | Profile Optimizer (`/profile`) | No profile-edit API exists | Owner pastes rewrites into LinkedIn |
| `/li-plan` | week: what/when, 10 people (5 reach/3 peers/2 buyers), plan file | Content Planner + Calendar (`/planner`, `/calendar`); times from settings or the documented li-plan default, source recorded | — | — |
| `/li-human` | humanize.py + detect.py, flags structural tells | Humanizer (editor tab): TS port (24/24 parity), per-change accept/reject, optional AI rewrite of flagged lines | — | — |
| `/li-carousel` | 8–12 slides, cover ≤6 words, ≤25 words/slide, 1080×1350 PDF | Carousel Studio (`/carousels`): outline, editor, themes, RTL, PDF export, "prepare for publishing" as a DOCUMENT post | Document upload/post with `w_member_social` (implied by docs — verify) | — |
| `/li-repurpose` | extract claims/numbers/stories/mechanisms/mistakes/lines → week of posts | Repurposer (`/repurpose`) | — | YouTube transcripts must be pasted (no authorized API without the video owner's OAuth) |
| `/li-dm` | 200-char invite note, first message, follow-ups +4/+10 days | Inbox → DM assistant (`/inbox`) | No member messaging API | Owner sends every message by hand (policy locked DISABLED) |
| `/li-inbox` | triage lead/recruiter/peer/ask/spam, sequence tells | Inbox → Inbox triage (`/inbox`) | Messages API is partner-only ❌ | Paste or upload conversations |
| `/li-audit` | engagement rate, comment ratio, reach multiple; top 5 vs bottom 5 | Analytics → Content audit (`/analytics`) | `r_member_postAnalytics` ❌ | Import LinkedIn's analytics export (CSV) or enter metrics |

## Voice profile requirement
The guide requires three of the owner's own posts. The app's onboarding (`/settings/voice`) requires ≥3 samples, generates a `voice.md` with the template's sections (Who I am, What I sound like, My positions, Off limits, Proof I can use), stores it in `VoiceProfile` (+ `VoiceSample` rows), allows editing/regeneration and download. Every writer prompt receives it as a cached context block, plus the Story Bank (from linkedin-skills' interviewer).

## Honesty rules carried over
No fabricated metrics, clients or outcomes (`{{your number}}` placeholders block approval until filled); no engagement bait; ≤3 hashtags; links go in the first comment; the score is never presented as proof of anything; nothing is posted without an explicit yes.
