# Skill Integration Matrix

Which original skill inspired each application feature. Both skill packs are **development-time Claude Code skills** (installed as plugins, pinned as submodules in `vendor/skill-repos/`). Nothing in them runs inside the deployed app: their documented behaviour was re-implemented as TypeScript services and versioned prompt templates. Licenses: MIT — `linkedin-agent-skill` © 2026 Jake Schincariol; `linkedin-skills` © 2026 Sergey Bulaev. Copied data files keep their license next to them (`src/lib/skills-data/linkedin-agent-skill/`); prompts cite their sources in the `sources` field of each `definePrompt`.

Legend — A = `sergebulaev/linkedin-skills`, B = `Jakeschincariol/linkedin-agent-skill`.

| Application feature | Code | Inspired by | Overlap / unique | External provider | Status |
|---|---|---|---|---|---|
| Post Writer (3 hooks + draft) | `prompts/post-writer.ts`, `agents/content-agent.ts` | B `/li-post` (21 hooks.json formulas, shape rules), A post-writer (approval card, honesty) | Overlap A/B; B's 21 formulas used verbatim | — | Implemented |
| Content angles & ideas | `prompts/post-writer.ts` (angles, ideas) | B `/li-plan` ("an angle, not a topic"), A content-planner | Overlap | — | Implemented |
| Humanizer (deterministic) | `lib/humanizer/*` | B `/li-human` humanize.py + detect.py + slop.json | B unique tooling (A's humanizer is prompt-only) | — | Implemented, 24/24 parity |
| Humanizer (AI rewrite of tells) | `prompts/humanizer.ts` | B structural-tell rules; A humanizer V3 (rewrite judgement, no "undetectable" claims) | Overlap | — | Implemented |
| Post Audit | `prompts/post-audit.ts` | A humanizer `--mode audit` (post-audit sub-skill), B li-post rules | A unique as a skill | — | Implemented |
| Voice Profile | `services/settings.ts`, `prompts/voice-profile.ts` | B `templates/voice.md`, A references/voice-profile.md + humanizer `--mode profile` | Overlap | — | Implemented |
| Story Bank (interviewer) | `prompts/story-bank.ts` | A linkedin-interviewer (bank mode) | A unique | — | Implemented |
| Content Planner & Calendar | `services/planner.ts`, `prompts/content-planner.ts` | B `/li-plan` (mix, cadence, 5/3/2 targets), A content-planner (pillars) | Overlap | — | Implemented |
| Comment Assistant (`/engagement-assistant`) | `services/comments.ts`, `prompts/comment-writer.ts`, `agents/engagement-agent.ts`, `lib/linkedin/comments-api.ts` | B `/li-comment` (9 types, batch mode), A comment-drafter (templates, length) | Overlap | LinkedIn `w_member_social_feed` (not granted) | Drafts; API publishing gated by scope + approval + confirmation |
| Reply Handler (`/engagement-assistant`) | `services/replies.ts`, `prompts/reply-writer.ts` | B `/li-reply` (5 buckets), A reply-handler (threading, filtering) | Overlap | Same as above | Drafts; manual posting |
| Hook Extractor (`/studio/hooks`) | `services/hook-templates.ts`, `prompts/hook-extractor.ts` | A hook-extractor | A unique | — | Implemented (swipe file) |
| Profile Optimizer (`/profile`) | `services/profile.ts`, `agents/profile-agent.ts`, `prompts/profile-optimizer.ts` | B `/li-profile` (rubric.json), A profile-optimizer (headline/about/featured references) | Overlap | No profile-edit API | Score computed in code; rewrites copied manually |
| Carousel Studio (`/carousels`) | `services/carousels.ts`, `prompts/carousel-generator.ts`, `lib/carousel/*`, `components/carousel/*` | B `/li-carousel` | B unique | LinkedIn Documents API (person owner documented; post implied) | Implemented; PDF in the browser; publish as a DOCUMENT post via approvals |
| Repurposer (`/repurpose`) | `services/repurpose.ts`, `agents/repurposing-agent.ts`, `prompts/repurposer.ts` | B `/li-repurpose`, A repurposer | Overlap | — (YouTube captions need the video owner's OAuth: paste or upload instead) | Implemented (text, article URL with SSRF guard, captions file, PDF) |
| DM Assistant (`/inbox`) | `services/messages.ts`, `prompts/dm-writer.ts` | B `/li-dm` | B unique (A has a community outreach skill, not bundled) | No member messaging API | Drafts only (policy locked) |
| Inbox Assistant (`/inbox`) | `services/inbox.ts`, `prompts/inbox-triage.ts` | B `/li-inbox` | B unique | Messages API partner-only | Paste/upload only |
| Engagement Monitor (`/engagement`) | `services/engagement-monitor.ts`, `agents/insights-agent.ts`, `prompts/engagement-analysis.ts` (ICP analysis + `thread-follow-up`), `lib/integrations/apify.ts` | A thread-monitor + engager-analytics | A unique | Apify (optional, paid, disabled until compliance review) | Manual imports; Apify gated; no DM openers or "DM-able" lists |
| Content Audit (`/analytics/audit`) | `services/content-audit.ts`, `prompts/content-audit.ts` | B `/li-audit` | B unique | `r_member_postAnalytics` not granted | CSV/manual imports; metrics computed in code; no conclusions under 10 complete posts |
| Analytics (`/analytics`) | `services/analytics.ts`, `services/metrics-import.ts`, `components/analytics/*` | B `/li-audit` (metric formulas) | App-specific | Same as above | Imported/manual metrics only; missing = "not available", never 0 |
| Leads & CRM (`/leads`) | `services/leads.ts`, `prompts/lead-summary.ts` | A engager analytics (ICP), B li-reply/li-inbox (lead buckets) | Composite | — | Implemented (CSV import/export, tags, follow-ups, AI summary) |
| Employee Advocacy (planning) | `prompts/employee-advocacy.ts` | A employee-advocacy | A unique | — | Planning only; multi-account publishing disabled |
| Publishing | `services/publishing.ts`, `lib/linkedin/*` | Not in either skill (both are draft-only; A offers Publora) | App-specific | Official LinkedIn API (`w_member_social`) | Implemented |
| Optional Publora publishing | — | A (Publora client) | A unique | Publora (free 15 posts/month) | Not used (official API instead); documented |
| Optional Pixfaro images | — | A (illustration sub-skill) | A unique | Pixfaro (paid per image) | Not implemented — out of scope (no fabricated visuals); documented |
| Detector-spread tester | — | A humanizer sub-skill (uploads drafts to GPTZero/Originality/…) | A unique | Several paid detectors | Not implemented by design (sends drafts to third parties; adds no publishing value) |

## Deliberately excluded behaviours (safety)
From `docs/research/linkedin-skills-extraction.md` §8: harvesting other people's post engagers into "DM-able prospect" lists, automated reactions with human-like pauses, bulk reply sweeps that post automatically, "seeding/warm-up" engagement tactics, `schedule_post.py` (publishes without approval), executing a command from `LINKEDIN_SKILLS_CUSTOM_POSTER`, retry loops on comment/reaction writes (duplicate risk).
