# Redesign plan: personal LinkedIn career assistant

Status: implemented (phases 1-6 done, phase 7 except the video guide update). Plan dated 2026-11-22, updated 2026-11-23.
Source requests: "Product Redirection: LinkedIn Career Assistant" and "Simplify the Existing Application" (both from the owner).

## 1. Goal

One person, one LinkedIn profile, one goal: grow a career. The app must feel like a personal assistant, not a marketing platform:

1. Open the app and land on **Content**: today's AI posts (text + image) in one feed.
2. Review them, or let **Auto Publish** handle the ones that pass your rules.
3. Check **Jobs** that match your CV.
4. Review suggested **Engagement** (comments, replies, people, messages).
5. Improve your **Profile** when needed.

It is not a recruiting tool: no candidate pipelines, no hiring workflows, no team features.

The two requests differ on one point (five sections with a Dashboard vs four sections with Content first). This plan follows the second, more recent one: four sections, Content is the landing page, and the Dashboard's "today" items become a strip at the top of Content.

## 2. What LinkedIn allows (checked against the code and LinkedIn's API products)

| Wanted | Possible through the official API for a personal profile? | What the app does |
|---|---|---|
| Publish text, image, video, document posts | **Yes** (`w_member_social`, Share on LinkedIn; images via the Images API, already implemented in `src/lib/linkedin/media.ts`) | Publish now, schedule, auto-publish |
| Delete own posts | Yes | Kept |
| Read own post analytics | Only with the restricted Member Post Analytics permission | Import LinkedIn's CSV export or type numbers (already built) |
| Comment / like other people's posts | **No** for self-serve apps (Community Management API, partner-only) | AI drafts → you copy and post. "Mark as done". Never simulated |
| Discover posts in your industry / people to connect with | **No** (no feed or people search API) | You paste posts/URLs or profiles; optional Apify import (third-party, off by default) |
| Send connection invitations or messages | **No** (partner-only) | AI writes the note/message; you send it |
| Read your full profile (headline, About, experience) | **No** (OpenID gives name, email, photo only) | Upload LinkedIn's "Save to PDF" export of your profile, or paste sections |
| Edit your profile | **No** | Side-by-side before/after + Copy; you paste it on LinkedIn |
| Search jobs | **No** (Job Posting API is for applicant-tracking partners) | Paste a job ad/URL, or a third-party job API (decision §6) |

Rule kept from the original build: nothing is ever reported as published, commented or sent unless LinkedIn confirmed it.

## 3. Audit: current pages mapped to the new structure

Current sidebar: 17 pages + 6 settings pages + Video guide (24 entries). New: 4 sections + Settings.

| Current page | Decision | Becomes |
|---|---|---|
| Overview | Merge | "Today" strip at the top of **Content** (next actions, scheduled, recent results, new jobs) |
| AI Content Studio | Merge (core) | **Content → Generate** panel and the post cards |
| Post editor (`/studio/posts/[id]`) | Keep, simplify | Post drawer opened from a Content card (text, image, hooks, humanizer, quality check, history) |
| Approval Center | Merge | Card statuses + Approve button inside **Content** (approval logic unchanged: bound to the exact version) |
| Publishing | Merge | Card statuses (Scheduled / Published / Failed + reason) + Publish/Schedule inside **Content** |
| Content Planner | Merge | **Daily generation** (Settings: topics, posts per week, times) feeding the Content feed |
| Calendar | Merge | "Calendar" view toggle of the Content feed |
| Carousel Studio | Merge | A post format in Generate ("Carousel / PDF") |
| Repurposing | Merge | Generate → "From a source" (paste an article/transcript) |
| Hook extractor | Merge | Generate → "Learn from a post I like" |
| Analytics (4 tabs) | Merge, simplify | Results on each published card + a small summary in the Today strip; CSV import kept in Settings |
| Automations (builder) | Hide | Replaced by **Daily generation** + the global **Auto Publish ON/OFF**; the workflow engine stays underneath |
| Comments & Replies | Keep | **Engagement → Comments** and **Replies** |
| Inbox Assistant | Keep | **Engagement → Messages** (triage + DM drafts) |
| Engagement Monitor | Keep | **Engagement → People** (who engaged, who to follow up) |
| Leads & CRM | Reframe | **Engagement → People**: your network for career purposes (recruiters, hiring managers, peers), not sales leads |
| Profile Optimizer | Keep (core) | **Profile → Analyze My Profile** |
| Voice profile | Merge | **Profile → My voice** (used by every writer) |
| Story bank | Merge | **Profile → My career facts** (used by posts, CV and cover letters) |
| Integrations | Simplify | **Settings → LinkedIn connection** (connect / reconnect / status); provider internals hidden |
| Settings (preferences) | Keep, minimal | **Settings**: language, timezone, Auto Publish, daily generation, AI budget |
| Policies | Hide | Enforced underneath; the global Auto Publish toggle drives "Publish post" |
| Team advocacy | Remove from UI | Employer feature, out of scope (data kept) |
| System & audit | Hide | Settings → Advanced (for troubleshooting only) |
| Video guide | Keep | Help link in Settings / user menu (to re-record after the redesign) |
| **Jobs** | **New** | CV upload + analysis, job matches with score and reasons, saved jobs, application tracker, tailored CV + cover letter, interview prep |

"Hide" means: removed from navigation, route kept (or redirected), data and services untouched. Nothing is deleted from the database.

## 4. New navigation

```
Content (landing)   Jobs   Engagement   Profile                ⚙ Settings · Help · Account
```

### Content: one place from idea to publication
- **Today strip**: what to do now (posts awaiting you, next scheduled post, failures to fix, new job matches).
- **Generate** (one primary button): "Generate a post" (idea, or let AI pick from your topics), with format = text / image / carousel; secondary: "From a source", "Learn from a post".
- **Feed of cards** (text + image preview), filter chips: *Needs review · Scheduled · Published · Failed · All*; view toggle: *Feed / Calendar*.
- **Card actions**: Edit, Regenerate text, Regenerate image, Approve, Publish now, Schedule, Delete. Status always visible; errors shown in plain words.
- **Auto Publish ON/OFF** (one switch, visible at the top of Content):
  - OFF: daily posts land as "Needs review".
  - ON: daily posts that pass your rules (quality ≥ 80, human score ≥ 70, no missing facts, LinkedIn connected) are approved and scheduled at your posting time; the rest wait for review.
  - Implementation reuses what exists: workflow "daily content" + `PUBLISH_POST` policy = Automatic + `allowAutoPublish`. The per-workflow typed confirmation is replaced by one confirmation when the switch is turned ON.
- **Images**: generated per post (decision §6), stored as a post asset, published through the Images API.

### Jobs
- **My CV**: upload PDF/DOCX → Claude extracts skills, experience, seniority, target roles (stored, editable).
- **Find jobs** (one primary button): matches from the chosen source (§6) + "Add a job" (paste ad or URL).
- Each job: match score /100, why it matches, what's missing, salary/location/remote when known.
- Saved jobs and an application tracker: *Saved → Applied → Interview → Offer / Rejected*.
- Per job: "Tailor my CV" and "Write cover letter" (from your facts, never invented), "Prepare interview" (likely questions + answers from your stories).

### Engagement
- **Comments**: paste a post or URL → "Suggest comments" → Copy → "I posted it".
- **Replies**: comments under your own posts → prioritized replies.
- **People**: people worth connecting with (from engagers, paste, or optional import) → "Write connection note".
- **Messages**: paste conversations → triage + reply drafts.
All of these are drafts you send yourself (§2).

### Profile
- **Analyze My Profile** (one primary button): from LinkedIn's PDF export or pasted sections, scored on the 12-part rubric against your target role, missing keywords, before/after for headline, About, experience, skills, Copy buttons.
- **My voice** and **My career facts** (formerly Voice profile and Story bank).

### Settings (minimal)
LinkedIn connection · Auto Publish + rules · Daily generation (topics, posts/week, times) · Language & timezone · AI budget · Advanced (system & audit, policies, analytics import).

## 5. Technical approach

- No rewrite: new pages compose existing services (`posts`, `approvals`, `publishing`, `planner`, `workflows`, `comments`, `replies`, `inbox`, `leads`, `profile`, `storage`).
- New data only where nothing exists: `CareerProfile` (CV, its analysis, targets) and `JobOpportunity` (one row per job: source, match score and reasons, stage, tailored CV, cover letter, interview prep), plus Content settings on `UserSettings` (Auto Publish, daily generation). Post images use the existing `PostAsset` (kind `IMAGE`). One Prisma migration, additive only (`20261122120000_content_workspace_and_career`).
- Old routes redirect to their new home (bookmarks keep working).
- LinkedIn OAuth, callback URL and scopes unchanged.
- Tests: unit tests for new services; Playwright journeys for *generate → review → approve → schedule*, *Auto Publish rules*, *CV → job match → cover letter*, *analyze profile*.

## 6. Decisions needed from the owner

Decided by the owner on 2026-11-22:
1. **Job source**: JSearch (RapidAPI, `JSEARCH_API_KEY`). Pasting a job ad or a public link always works without it.
2. **Image engine**: both. Built-in templates (free; Latin and Arabic) and OpenAI GPT Image (`OPENAI_API_KEY`) when the key is set; "AI picks the best style" chooses per post and falls back to a template.
3. **Deployment**: once, at the end.

## 7. Phases

1. Navigation shell: 4 sections + Settings, redirects, Content landing with the Today strip.
2. Content workspace: feed, cards, Generate, statuses, Approve/Publish/Schedule in place, Calendar view.
3. Daily generation + Auto Publish switch + images.
4. Profile workspace (Analyze My Profile, voice, career facts).
5. Jobs (CV, matching, tracker, CV/cover letter, interview prep).
6. Engagement consolidation.
7. Tests, documentation, deploy. The video guide still shows the old pages (its page says where they moved); re-recording it is a follow-up.
