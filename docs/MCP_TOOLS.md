# MCP tools reference

> Generated from `src/lib/mcp/*` by `npm run docs:mcp` — do not edit by hand. Server `linkedin-career-assistant` v1.0.0, 61 tools. See [MCP.md](MCP.md) for setup and safety.

## Permissions (token scopes)

| Scope | Meaning | Tools |
|---|---|---|
| `read` | See your posts, jobs, CV, voice, career facts, people and notifications. | 17 |
| `write` | Generate and edit drafts, images, your voice, career facts, CV, jobs, documents and people. AI calls count against your budget. | 38 |
| `approve` | Approve a post version in your name, exactly like clicking Approve. | 1 |
| `publish` | Publish now, schedule or unschedule approved posts on your LinkedIn profile, and switch Auto Publish. | 4 |
| `email` | Send emails from your connected Gmail, e.g. an application to a recruiter. Also needs the "Send email" policy set to Automatic (it is Manual only by default). | 1 |

## Instructions sent to agents

```text
You act for ONE person (the owner of this token) in their personal LinkedIn career assistant.
Start with get_account (who they are, LinkedIn status, your permissions).

What you can do, depending on the token's permissions:
- Content: generate_post / create_post → get_post → edit_post (fill every {{placeholder}} with true facts) → add_post_image → approve_post (needs "approve") → publish_post_now or schedule_post (needs "publish").
- Voice and career: get/update_voice_profile, build_voice_from_posts, list/save/delete_career_fact, get_linkedin_profile, update_linkedin_profile_text, analyze_profile.
- Jobs: get_cv, set_cv, set_job_targets, search_jobs, add_job, list_jobs, get_job, score_jobs, write_tailored_cv, write_cover_letter, prepare_interview, set_job_stage, update_job_notes.
- Engagement: suggest_comments, suggest_replies, draft_connection_note, list/get/save_person, set_person_status, log_interaction.
- Email (needs "email"): send_email from the owner's own Gmail (e.g. an application with the tailored CV attached), list_emails.

Rules:
- Never invent facts about the owner (results, numbers, employers, dates). Use their career facts and CV; ask the owner when something is missing.
- Approval is bound to the exact version: any edit or image change after approval requires approving again.
- LinkedIn does not allow apps to comment, reply, send messages or invitations, or edit a profile: those tools return drafts to post by hand.
- Job applications: apply on the employer's site (applyUrl), or by email with send_email when the ad gives an address (jobId + markApplied records it). Never send an email the owner did not ask for.
- AI tools use the owner's monthly AI budget; publishing is visible to their whole network. Prefer asking the owner before publishing.
```

## Index

| Tool | Scope | Title |
|---|---|---|
| [`get_account`](#get_account) | read | Who am I |
| [`list_posts`](#list_posts) | read | List posts |
| [`get_post`](#get_post) | read | Get a post |
| [`generate_post`](#generate_post) | write | Generate a post with AI |
| [`create_post`](#create_post) | write | Create a post from your own text |
| [`edit_post`](#edit_post) | write | Edit a post (new version) |
| [`add_post_image`](#add_post_image) | write | Add or replace the post image |
| [`attach_post_media`](#attach_post_media) | write | Attach a ready-made image, GIF or PDF to a post |
| [`remove_post_image`](#remove_post_image) | write | Remove the post image |
| [`delete_post`](#delete_post) | write | Delete a post |
| [`approve_post`](#approve_post) | approve | Approve a post version |
| [`publish_post_now`](#publish_post_now) | publish | Publish an approved post on LinkedIn now |
| [`schedule_post`](#schedule_post) | publish | Schedule an approved post |
| [`unschedule_post`](#unschedule_post) | publish | Unschedule a post |
| [`get_daily_posts_settings`](#get_daily_posts_settings) | read | Daily posts settings |
| [`update_daily_posts_settings`](#update_daily_posts_settings) | write | Change daily posts settings |
| [`get_weekly_news`](#get_weekly_news) | read | Weekly tech news settings |
| [`update_weekly_news`](#update_weekly_news) | write | Change the weekly tech news settings |
| [`generate_weekly_news`](#generate_weekly_news) | write | Write this week's tech news post now |
| [`set_auto_publish`](#set_auto_publish) | publish | Turn Auto Publish on or off |
| [`list_notifications`](#list_notifications) | read | Notifications |
| [`mark_notifications_read`](#mark_notifications_read) | write | Mark notifications read |
| [`get_voice_profile`](#get_voice_profile) | read | Get my voice profile |
| [`update_voice_profile`](#update_voice_profile) | write | Update my voice profile |
| [`build_voice_from_posts`](#build_voice_from_posts) | write | Rebuild my voice from my posts |
| [`list_career_facts`](#list_career_facts) | read | List my career facts |
| [`save_career_fact`](#save_career_fact) | write | Add or update a career fact |
| [`delete_career_fact`](#delete_career_fact) | write | Delete a career fact |
| [`get_linkedin_profile`](#get_linkedin_profile) | read | My profile text and latest analysis |
| [`update_linkedin_profile_text`](#update_linkedin_profile_text) | write | Update my profile text (in the app) |
| [`analyze_profile`](#analyze_profile) | write | Analyze my profile |
| [`get_cv`](#get_cv) | read | My CV and job targets |
| [`set_cv`](#set_cv) | write | Replace my CV |
| [`set_job_targets`](#set_job_targets) | write | Set what I am looking for |
| [`search_jobs`](#search_jobs) | write | Search live jobs (JSearch) |
| [`add_job`](#add_job) | write | Add a job (ad text or public link) |
| [`list_jobs`](#list_jobs) | read | List my jobs |
| [`get_job`](#get_job) | read | Get a job |
| [`score_jobs`](#score_jobs) | write | Score jobs against my CV |
| [`set_job_stage`](#set_job_stage) | write | Move a job in the tracker |
| [`update_job_notes`](#update_job_notes) | write | Update job notes / applied date |
| [`write_tailored_cv`](#write_tailored_cv) | write | Write a CV tailored to a job |
| [`write_cover_letter`](#write_cover_letter) | write | Write a cover letter for a job |
| [`prepare_interview`](#prepare_interview) | write | Prepare an interview for a job |
| [`save_job_document`](#save_job_document) | write | Save an edited CV or cover letter |
| [`delete_job`](#delete_job) | write | Delete a job |
| [`suggest_comments`](#suggest_comments) | write | Suggest comments on someone's post |
| [`list_comment_drafts`](#list_comment_drafts) | read | List comment drafts |
| [`mark_comment_posted`](#mark_comment_posted) | write | Mark a comment as posted |
| [`suggest_replies`](#suggest_replies) | write | Suggest replies to comments on my post |
| [`mark_reply_posted`](#mark_reply_posted) | write | Mark a reply as posted |
| [`draft_connection_note`](#draft_connection_note) | write | Draft a connection note and messages |
| [`list_message_drafts`](#list_message_drafts) | read | List message drafts |
| [`mark_message_sent`](#mark_message_sent) | write | Mark a message as sent |
| [`list_people`](#list_people) | read | List people |
| [`get_person`](#get_person) | read | Get a person |
| [`save_person`](#save_person) | write | Add or update a person |
| [`set_person_status`](#set_person_status) | write | Change a person's status |
| [`log_interaction`](#log_interaction) | write | Log an interaction with a person |
| [`send_email`](#send_email) | email | Send an email from my Gmail |
| [`list_emails`](#list_emails) | read | Emails sent from the app |

### get_account

**Who am I** · scope `read` · read-only

The account this token acts for: name, language and timezone settings, LinkedIn connection (can it publish?), this token's permissions, and today's summary (posts waiting for review, next scheduled post, new job matches). Call this first.

_No arguments._

### list_posts

**List posts** · scope `read` · read-only

Posts in the Content workspace, newest first. filter: review (drafts and posts waiting for approval), ready (approved), scheduled, published, failed, all.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `filter` | "review" \| "ready" \| "scheduled" \| "published" \| "failed" \| "all" | no | default "all" |
| `limit` | integer | no | 1–60, default 20 |

### get_post

**Get a post** · scope `read` · read-only

One post with its current version (full text, hashtags, the three hook options), missing facts ({{placeholders}}), approval state, image, schedule and LinkedIn link. currentVersion.id is what approve_post needs.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |

### generate_post

**Generate a post with AI** · scope `write` · policy `GENERATE_CONTENT`

Claude writes a LinkedIn post in the owner's voice, from their real career facts (missing facts become {{placeholders}}). Leave idea empty to let the app pick from the plan, idea bank or topics. Takes up to a minute; uses the AI budget. The post waits in review: it is never published by this tool.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `idea` | string | no | length 0–4000 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | no |  |
| `length` | "SHORT" \| "MEDIUM" \| "LONG" | no |  |
| `category` | "EDUCATIONAL" \| "STORYTELLING" \| "PERSONAL_BRAND" \| "PROFESSIONAL_OPINION" \| "INDUSTRY_INSIGHT" \| "CASE_STUDY" \| "QUESTION" \| "LEAD_GENERATION" \| "PROMOTIONAL" \| "PROOF" \| "OTHER" | no |  |
| `tone` | string | no | length 0–80 |

### create_post

**Create a post from your own text** · scope `write` · policy `SAVE_DRAFT`

Save a post written by the agent or the owner as a draft (no AI call). It waits in review.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `content` | string | yes | length 1–3000 |
| `title` | string | no | length 0–200 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | no |  |
| `category` | "EDUCATIONAL" \| "STORYTELLING" \| "PERSONAL_BRAND" \| "PROFESSIONAL_OPINION" \| "INDUSTRY_INSIGHT" \| "CASE_STUDY" \| "QUESTION" \| "LEAD_GENERATION" \| "PROMOTIONAL" \| "PROOF" \| "OTHER" | no |  |

### edit_post

**Edit a post (new version)** · scope `write` · policy `SAVE_DRAFT`

Save new text (and optionally hashtags / call to action) as a new version. If the post was approved or scheduled, that approval is invalidated and the schedule cancelled: it must be approved again.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |
| `content` | string | yes | length 1–3000 |
| `hashtags` | string[] | no | 0–10 items |
| `cta` | string \| null | no | length 0–300 |

### add_post_image

**Add or replace the post image** · scope `write` · policy `GENERATE_CONTENT`

mode: template (a clean card with a number, quote or list from the post; free), ai (OpenAI illustration; needs the server's OpenAI key; paid), auto (the AI picks). Replaces any existing image and creates a new version (approval must be given again).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |
| `mode` | "auto" \| "template" \| "ai" | no | default "auto" |

### attach_post_media

**Attach a ready-made image, GIF or PDF to a post** · scope `write` · policy `SAVE_DRAFT`

Attach your own media to a post, replacing its current media: kind IMAGE (PNG, JPEG or animated GIF, max 8 MB; LinkedIn plays GIFs of up to 250 frames) or DOCUMENT (a PDF shown as a swipeable carousel, max 20 MB). base64 is the file content (a data: URL is accepted). The type is checked from the content. Creates a new version, so approve the post again afterwards.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |
| `kind` | "IMAGE" \| "DOCUMENT" | no | default "IMAGE" |
| `base64` | string | yes | length 16–28500000 |
| `fileName` | string | yes | length 1–200 |
| `altText` | string \| null | no | length 0–1000 |
| `title` | string \| null | no | length 0–200 |

### remove_post_image

**Remove the post image** · scope `write`

Remove the image from a post (new version; approval must be given again).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |

### delete_post

**Delete a post** · scope `write` · destructive

Archive a post that is not published (it leaves the workspace). Nothing on LinkedIn changes.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |

### approve_post

**Approve a post version** · scope `approve` · policy `REQUEST_APPROVAL`

Approve the exact version you reviewed (versionId = get_post currentVersion.id), in the owner's name, like clicking Approve. Refused while {{placeholders}} remain or if the post changed since. Approval does not publish: use publish_post_now or schedule_post.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |
| `versionId` | string | yes | length 1–64 |
| `note` | string | no | length 0–400 |

### publish_post_now

**Publish an approved post on LinkedIn now** · scope `publish` · policy `PUBLISH_POST` · destructive, acts on LinkedIn

Publishes the approved current version on the owner's LinkedIn profile, after live checks (connection, approval bound to this exact version, daily limit, policies). This is visible to the owner's network.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |

### schedule_post

**Schedule an approved post** · scope `publish` · policy `PUBLISH_POST` · acts on LinkedIn

Schedule an approved post for a future time (ISO 8601 with offset, e.g. 2026-11-25T08:30:00+01:00). The same checks as publishing run again at that time.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |
| `at` | string | yes | date-time, pattern `^(?:(?:\d\d[2468][048]|\d\d[13579][26]|\d\d0[48]|[02468][048]00|[13579][26]00)-02-29|\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\d|30)|(?:02)-(?:0[1-9]|1\d|2[0-8])))T(?:(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|([+-](?:[01]\d|2[0-3]):[0-5]\d)))$` |

### unschedule_post

**Unschedule a post** · scope `publish` · policy `PUBLISH_POST` · acts on LinkedIn

Cancel the scheduled publication of a post. It stays approved.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string | yes | length 1–64 |

### get_daily_posts_settings

**Daily posts settings** · scope `read` · read-only

Daily generation on/off, posting days (0=Sunday … 6=Saturday), posting time, topics, image style, Auto Publish state and its rules (minimum quality and human score).

_No arguments._

### update_daily_posts_settings

**Change daily posts settings** · scope `write`

Change any of: dailyGeneration, postingDays (0-6), postingTime (HH:MM), contentTopics, imageMode (auto|template|ai|none), autoPublishMinQuality, autoPublishMinHuman. Turning Auto Publish itself on or off is set_auto_publish.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `dailyGeneration` | boolean | no |  |
| `postingDays` | integer[] | no | 0–7 items |
| `postingTime` | string | no | pattern `^([01]\d|2[0-3]):[0-5]\d$` |
| `contentTopics` | string[] | no | 0–20 items |
| `imageMode` | "auto" \| "template" \| "ai" \| "none" | no |  |
| `autoPublishMinQuality` | integer | no | 0–100 |
| `autoPublishMinHuman` | integer | no | 0–100 |

### get_weekly_news

**Weekly tech news settings** · scope `read` · read-only

The weekly tech-news post: on/off, day (0 = Sunday … 6 = Saturday) and local time, sources (HACKER_NEWS = news.ycombinator.com, DEV_TO = dev.to via the Forem API, THE_HACKER_NEWS = thehackernews.com) and the topic tags, plus the last automatic run.

_No arguments._

### update_weekly_news

**Change the weekly tech news settings** · scope `write` · policy `GENERATE_CONTENT`

Turn the weekly news post on or off and set its day, time, sources and DEV topic tags. On that day, about two hours before the time, the app reads the sources, picks 3-5 stories for the owner's topics and writes one post with the source links and an image card. It then follows Auto Publish: published at the time only if Auto Publish is ON and every rule passes, otherwise it waits for review.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `enabled` | boolean | no |  |
| `day` | integer | no | 0–6 |
| `time` | string | no | pattern `^([01]\d|2[0-3]):[0-5]\d$` |
| `sources` | "HACKER_NEWS" \| "DEV_TO" \| "THE_HACKER_NEWS"[] | no | 1–3 items |
| `tags` | string[] | no | 1–12 items |

### generate_weekly_news

**Write this week's tech news post now** · scope `write` · policy `GENERATE_CONTENT`

Reads the week's news from the chosen sources and writes the weekly post now, with its image card, as a DRAFT for review (it is never approved or scheduled by this tool). Returns postId, the number of stories, source errors and failed checks. Takes up to a minute; uses two AI calls.

_No arguments._

### set_auto_publish

**Turn Auto Publish on or off** · scope `publish` · policy `PUBLISH_POST` · acts on LinkedIn

ON: each system-written post (the daily AI posts and the weekly tech news post) that passes ALL the owner's rules (quality, human score, no missing facts, source links checked, LinkedIn ready) is approved by the system and scheduled. OFF cancels those automatic schedules. Requires LinkedIn to be connected.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `on` | boolean | yes |  |

### list_notifications

**Notifications** · scope `read` · read-only

Recent in-app notifications (posts ready, publications, failures, new job matches).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `limit` | integer | no | 1–50, default 20 |

### mark_notifications_read

**Mark notifications read** · scope `write`

Mark the given notifications (or all when ids is omitted) as read.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `ids` | string[] | no | 0–100 items |

### get_voice_profile

**Get my voice profile** · scope `read` · read-only

The owner's writing voice used by every writer: voice.md, tone, sentence length, vocabulary to use and avoid, positions, audience, background, emoji and contraction habits, off-limits topics.

_No arguments._

### update_voice_profile

**Update my voice profile** · scope `write`

Change any voice field; fields you omit keep their value. voiceMarkdown is the full voice.md (max 20,000 characters).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `voiceMarkdown` | string | no | length 0–20000 |
| `tone` | string \| null | no | length 0–200 |
| `sentenceLength` | string \| null | no | length 0–100 |
| `preferredVocabulary` | string[] | no | 0–60 items |
| `wordsToAvoid` | string[] | no | 0–60 items |
| `languagePreferences` | string[] | no | 0–10 items |
| `professionalBackground` | string \| null | no | length 0–2000 |
| `targetAudience` | string \| null | no | length 0–500 |
| `brandingObjectives` | string \| null | no | length 0–1000 |
| `whatISell` | string \| null | no | length 0–500 |
| `emojiPolicy` | string \| null | no | length 0–100 |
| `contractions` | string \| null | no | length 0–100 |
| `positions` | string[] | no | 0–30 items |
| `offLimits` | string \| null | no | length 0–2000 |
| `proofPoints` | string[] | no | 0–30 items |

### build_voice_from_posts

**Rebuild my voice from my posts** · scope `write` · policy `GENERATE_CONTENT`

Claude reads 3 to 8 of the owner's own LinkedIn posts and writes a new voice.md (saved, replacing the previous one). Optional answers: professionalBackground, targetAudience, brandingObjectives, whatISell, languagePreferences (comma-separated). Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `samples` | string[] | yes | 3–8 items |
| `answers` | object | no | default {} |

### list_career_facts

**List my career facts** · scope `read` · read-only

The owner's real roles, results with numbers (receipts), turning points, lessons (scars) and positions. Posts, CVs, cover letters and interview answers are built only from these and the CV.

_No arguments._

### save_career_fact

**Add or update a career fact** · scope `write`

kind: ROLE, RECEIPT (a result with a number), TURNING_POINT, SCAR (a lesson from a mistake) or POSITION (an opinion held). Pass id to update an existing fact. Only record what is true.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `id` | string | no | length 1–64 |
| `kind` | "ROLE" \| "RECEIPT" \| "TURNING_POINT" \| "SCAR" \| "POSITION" | yes |  |
| `title` | string | yes | length 1–200 |
| `body` | string | yes | length 1–4000 |
| `numbers` | string \| null | no | length 0–500 |
| `tags` | string[] | no | 0–10 items |

### delete_career_fact

**Delete a career fact** · scope `write` · destructive

Delete one career fact by id.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `id` | string | yes | length 1–64 |

### get_linkedin_profile

**My profile text and latest analysis** · scope `read` · read-only

The copy of the owner's LinkedIn profile kept in the app (headline, about, experience…) and the latest Analyze My Profile result (score /100, honest estimate after rewrites, missing keywords, suggested rewrites). LinkedIn has no API to edit a profile: rewrites are pasted by the owner.

_No arguments._

### update_linkedin_profile_text

**Update my profile text (in the app)** · scope `write`

Update the app's copy of the profile sections, used by Analyze My Profile. Fields: linkedinProfileUrl, headline, about, currentRole, experience, featured, banner, photoNotes, skills, recommendations, activityNotes, contactInfo, positioning, targetAudience, brandGoals. This does not change LinkedIn.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `fields` | object | yes |  |

### analyze_profile

**Analyze my profile** · scope `write` · policy `GENERATE_CONTENT`

Score the saved profile text out of 100 against the target roles, list missing keywords and write improved headline / about / experience. Uses the AI budget (up to a minute).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | no |  |

### get_cv

**My CV and job targets** · scope `read` · read-only

The CV text the app keeps (never the file), Claude's reading of it (skills, roles, level, strengths, gaps, suggested roles) and what the owner is looking for (roles, locations, work mode, minimum salary, level).

_No arguments._

### set_cv

**Replace my CV** · scope `write` · policy `GENERATE_CONTENT`

Give the full CV as text (at least 200 characters). Claude reads it; it replaces the previous CV and its reading. Targets not set yet are prefilled. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `text` | string | yes | length 200–30000 |

### set_job_targets

**Set what I am looking for** · scope `write`

Target roles and locations (up to 10 each), work mode (ANY, REMOTE, HYBRID, ONSITE), minimum yearly salary with currency (e.g. MAD, EUR), experience level (entry, junior, mid, senior, lead). Used for job search and match scores.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `targetRoles` | string[] | yes | 0–10 items |
| `targetLocations` | string[] | yes | 0–10 items |
| `workModePreference` | "ANY" \| "REMOTE" \| "HYBRID" \| "ONSITE" | yes |  |
| `salaryMin` | integer \| null | yes | 0–100000000 |
| `salaryCurrency` | string \| null | yes | length 0–8 |
| `experienceLevel` | "entry" \| "junior" \| "mid" \| "senior" \| "lead" \| null | yes |  |

### search_jobs

**Search live jobs (JSearch)** · scope `write` · policy `GENERATE_CONTENT`

One search of live job postings (Google for Jobs via JSearch; needs a JSearch key in Settings → API keys): up to 10 jobs, saved to the list and scored against the CV. country is an ISO code like ma or fr. datePosted: all, month, week, 3days, today.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `query` | string | yes | length 2–200 |
| `location` | string \| null | no | length 0–200 |
| `country` | string \| null | no | length 2–2 |
| `workMode` | "ANY" \| "REMOTE" \| "HYBRID" \| "ONSITE" | no | default "ANY" |
| `minSalary` | integer \| null | no | 0–100000000 |
| `salaryCurrency` | string \| null | no | length 0–8 |
| `experienceLevel` | "entry" \| "junior" \| "mid" \| "senior" \| "lead" \| null | no |  |
| `employmentType` | "FULLTIME" \| "PARTTIME" \| "CONTRACTOR" \| "INTERN" \| null | no |  |
| `datePosted` | "all" \| "month" \| "week" \| "3days" \| "today" | no | default "week" |

### add_job

**Add a job (ad text or public link)** · scope `write` · policy `GENERATE_CONTENT`

Add one job ad: paste its full text, or give a public link (LinkedIn and other login-walled sites are refused: copy the ad text instead). Claude extracts the title, company, location, work mode and salary, then scores it against the CV.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `text` | string | no | length 0–60000 |
| `url` | string | no | length 0–2000 |

### list_jobs

**List my jobs** · scope `read` · read-only

Jobs in the tracker with their match score. stage: ALL, NEW, SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED. sort: score or newest.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `stage` | "ALL" \| "NEW" \| "SAVED" \| "APPLIED" \| "INTERVIEW" \| "OFFER" \| "REJECTED" \| "DISMISSED" | no | default "ALL" |
| `sort` | "score" \| "newest" | no | default "score" |

### get_job

**Get a job** · scope `read` · read-only

One job with the full ad, the match analysis (score, strengths, gaps, missing keywords, advice), stage, applied date, notes, apply link, and the tailored CV / cover letter / interview prep when written.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |

### score_jobs

**Score jobs against my CV** · scope `write` · policy `GENERATE_CONTENT`

Score the given jobs (max 10), or, when jobIds is omitted, the newest unscored ones. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobIds` | string[] | no | 1–10 items |

### set_job_stage

**Move a job in the tracker** · scope `write`

Stages: SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED. The app cannot send an application to an employer: apply on the employer's site (get_job gives applyUrl) and then record it here as APPLIED (the applied date is set automatically).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |
| `stage` | "NEW" \| "SAVED" \| "APPLIED" \| "INTERVIEW" \| "OFFER" \| "REJECTED" \| "DISMISSED" | yes |  |

### update_job_notes

**Update job notes / applied date** · scope `write`

Private notes on a job (contacts, interview times…) and/or the date you applied (YYYY-MM-DD, or null to clear).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |
| `notes` | string \| null | no | length 0–10000 |
| `appliedOn` | string \| null | no | pattern `^\d{4}-\d{2}-\d{2}$` |

### write_tailored_cv

**Write a CV tailored to a job** · scope `write` · policy `GENERATE_CONTENT`

Markdown CV built only from the CV and career facts, ordered for this job. Unknown facts become {{placeholders}}. Saved on the job. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | no |  |

### write_cover_letter

**Write a cover letter for a job** · scope `write` · policy `GENERATE_CONTENT`

Cover letter in the owner's voice from real facts only; unknown facts become {{placeholders}}. Saved on the job. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | no |  |

### prepare_interview

**Prepare an interview for a job** · scope `write` · policy `GENERATE_CONTENT`

Likely questions with suggested answers from the owner's real stories, questions to ask and tips. Saved on the job. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | no |  |

### save_job_document

**Save an edited CV or cover letter** · scope `write`

Replace the tailored CV (field tailoredCv) or the cover letter (field coverLetter) of a job with your edited Markdown.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |
| `field` | "tailoredCv" \| "coverLetter" | yes |  |
| `text` | string | yes | length 0–40000 |

### delete_job

**Delete a job** · scope `write` · destructive

Remove a job from the tracker (a later search never brings it back).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | yes | length 1–64 |

### suggest_comments

**Suggest comments on someone's post** · scope `write` · policy `GENERATE_CONTENT`

Two or three comment options in the owner's voice for a post written by someone else (paste its text). LinkedIn does not let apps comment, reply, message or send invitations: these are drafts the owner (or you, outside this app) posts by hand, then marks as posted. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postText` | string | yes | length 20–6000 |
| `postUrl` | string \| null | no | length 0–2000 |
| `authorName` | string \| null | no | length 0–120 |
| `authorRole` | string \| null | no | length 0–200 |
| `angle` | string \| null | no | length 0–2000 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | yes |  |
| `optionCount` | 2 \| 3 | no | default 2 |

### list_comment_drafts

**List comment drafts** · scope `read` · read-only

Recent comment drafts with their options and whether they were posted.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `limit` | integer | no | 1–50, default 20 |

### mark_comment_posted

**Mark a comment as posted** · scope `write`

Record that the comment was posted on LinkedIn by hand.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `commentId` | string | yes | length 1–64 |

### suggest_replies

**Suggest replies to comments on my post** · scope `write` · policy `GENERATE_CONTENT`

Sort the comments under one of the owner's posts by priority (career opportunity first) with two reply options each. Give postId (a published post) or postText. LinkedIn does not let apps comment, reply, message or send invitations: these are drafts the owner (or you, outside this app) posts by hand, then marks as posted. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `postId` | string \| null | no | length 1–64 |
| `postText` | string \| null | no | length 0–6000 |
| `threadUrl` | string \| null | no | length 0–2000 |
| `comments` | { name: string, role: string \| null, text: string }[] | yes | 1–60 items |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | yes |  |

### mark_reply_posted

**Mark a reply as posted** · scope `write`

Record that a suggested reply was posted on LinkedIn by hand.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `replyId` | string | yes | length 1–64 |

### draft_connection_note

**Draft a connection note and messages** · scope `write` · policy `GENERATE_CONTENT`

A connection invitation note (under 200 characters) and follow-up messages for one person. purpose: networking, job, referral or other. Link it to someone in People with personId. LinkedIn does not let apps comment, reply, message or send invitations: these are drafts the owner (or you, outside this app) posts by hand, then marks as posted. Uses the AI budget.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `recipientName` | string | yes | length 1–120 |
| `recipientRole` | string \| null | no | length 0–200 |
| `recipientCompany` | string \| null | no | length 0–200 |
| `reason` | string \| null | no | length 0–1500 |
| `goal` | string \| null | no | length 0–1500 |
| `purpose` | "networking" \| "job" \| "referral" \| "other" | no | default "networking" |
| `personId` | string \| null | no | length 1–64 |
| `language` | "EN" \| "FR" \| "AR" \| "DARIJA" | yes |  |

### list_message_drafts

**List message drafts** · scope `read` · read-only

Recent connection notes and message drafts.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `limit` | integer | no | 1–50, default 20 |

### mark_message_sent

**Mark a message as sent** · scope `write`

Record that the note or message was sent on LinkedIn by hand.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `messageId` | string | yes | length 1–64 |

### list_people

**List people** · scope `read` · read-only

The owner's career network: recruiters, hiring managers, peers, mentors. Filter by search text, status (NEW=worth contacting, CONTACTED, REPLIED=in conversation, INTERESTED=opportunity, CONVERTED, NOT_INTERESTED=not now…), or followUp (due, overdue…).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `search` | string | no | length 0–200 |
| `status` | "NEW" \| "QUALIFIED" \| "CONTACTED" \| "REPLIED" \| "INTERESTED" \| "CONVERTED" \| "NOT_INTERESTED" \| "ALL" | no | default "ALL" |
| `limit` | integer | no | 1–200, default 50 |

### get_person

**Get a person** · scope `read` · read-only

One person with notes, interactions, follow-up date and linked drafts.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `personId` | string | yes | length 1–64 |

### save_person

**Add or update a person** · scope `write`

Add someone to People (omit personId) or update them. Dates are YYYY-MM-DD. tagNames creates missing tags.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `personId` | string | no | length 1–64 |
| `fullName` | string | yes | length 1–120 |
| `linkedinUrl` | string \| null | no | length 0–500 |
| `company` | string \| null | no | length 0–200 |
| `jobTitle` | string \| null | no | length 0–200 |
| `industry` | string \| null | no | length 0–120 |
| `location` | string \| null | no | length 0–120 |
| `source` | "MANUAL" \| "CSV_IMPORT" \| "REPLY_TRIAGE" \| "INBOX_TRIAGE" \| "ENGAGEMENT_MONITOR" \| "CONTENT_PLAN" \| "OTHER" | no |  |
| `notes` | string \| null | no | length 0–10000 |
| `status` | "NEW" \| "QUALIFIED" \| "CONTACTED" \| "REPLIED" \| "INTERESTED" \| "CONVERTED" \| "NOT_INTERESTED" | no |  |
| `followUpOn` | string \| null | no | pattern `^\d{4}-\d{2}-\d{2}$` |
| `tagNames` | string[] | no | 0–20 items |

### set_person_status

**Change a person's status** · scope `write`

NEW (worth contacting), QUALIFIED, CONTACTED, REPLIED (in conversation), INTERESTED (opportunity), CONVERTED, NOT_INTERESTED (not now).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `personId` | string | yes | length 1–64 |
| `status` | "NEW" \| "QUALIFIED" \| "CONTACTED" \| "REPLIED" \| "INTERESTED" \| "CONVERTED" \| "NOT_INTERESTED" | yes |  |

### log_interaction

**Log an interaction with a person** · scope `write`

Add a dated note to a person's history (a call, a message you sent, a meeting).

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `personId` | string | yes | length 1–64 |
| `note` | string | yes | length 1–2000 |
| `on` | string \| null | no | pattern `^\d{4}-\d{2}-\d{2}$` |

### send_email

**Send an email from my Gmail** · scope `email` · policy `SEND_EMAIL` · acts on LinkedIn

Send an email from the owner's connected Gmail (it appears in their Sent folder, as if they wrote it). Use it for applications and follow-ups the owner asked for; never invent facts and fill every {{placeholder}} first. Link it to a job (jobId, optionally markApplied) or a person (personId). Attachments: base64 content, 3.5 MB in total. Needs Gmail connected (Settings → Email), the token's Email permission, and the owner's "Send email" policy on Automatic.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `to` | string[] | yes | 1–20 items |
| `cc` | string[] | no | 0–20 items |
| `bcc` | string[] | no | 0–20 items |
| `subject` | string | yes | length 1–300 |
| `body` | string | yes | length 1–50000 |
| `jobId` | string | no | length 1–64 |
| `markApplied` | boolean | no | default false |
| `personId` | string | no | length 1–64 |
| `attachments` | { filename: string, mimeType: string, contentBase64: string }[] | no | 0–10 items |

### list_emails

**Emails sent from the app** · scope `read` · read-only

Emails sent through the app (by the owner or an agent), newest first, optionally for one job or one person.

| Argument | Type | Required | Limits / default |
|---|---|---|---|
| `jobId` | string | no | length 1–64 |
| `personId` | string | no | length 1–64 |
| `limit` | integer | no | 1–100, default 20 |
