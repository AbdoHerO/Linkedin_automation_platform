# LinkedIn AI Assistant — Application Reference

A complete, page-by-page and feature-by-feature reference of the personal LinkedIn career assistant in this repository (Next.js 16 App Router, Prisma 7, Auth.js), written from the code as of **2026-11-23**.

- **Part I — Basics:** chapters 1–4 (what the app is, architecture, first run, the shell).
- **Part II — The four sections, in sidebar order:** chapters 5–8 (Content, Jobs, Engagement, Profile).
- **Part III — Footer:** chapters 9–10 (Settings, Video guide).
- **Part IV — Secondary pages linked from Content or kept by URL:** chapters 11–20.
- **Part V — Cross-cutting topics:** chapters 21–36 (LinkedIn, publishing, daily posts, images, notifications, policies, audit, AI, limits, storage, RTL, data model, environment, API, operations).
- **Part VI — Reference:** chapter 37 (inconsistencies), chapter 38 (glossary).

> **Visual layout (Bento redesign, 2026-11-23).** Behaviour, actions, labels of buttons and limits described here are unchanged, but the screens were rebuilt as bento boards (tokens and components: `docs/DESIGN_SYSTEM.md`, kit: `src/components/app/kit.tsx`). Main layout changes:
> - **Shell:** white sidebar with the account card at the bottom (Sign out lives there); the top bar is a floating pill with the bell, the RTL toggle and the theme toggle.
> - **Content:** greeting title, full-width composer, four stat tiles, then a four-column board (Needs review, Ready, Scheduled, Published) with an aside (Up next with Auto Publish, new job matches, notifications). A tile opens the full post in a side panel. `?filter=review|ready|scheduled|published|failed` shows a grid of full post cards.
> - **Jobs:** search bar, "New matches for you" cards, a pipeline board (Saved, Applied, Interview, Offer) with a My CV card; `?view=list` (or `stage`/`sort`) shows the list. The job page has a match-score hero, a journey stepper, and the documents in tabs (Tailored CV, Cover letter, Interview prep).
> - **Engagement:** each tab has a hero composer and an aside (follow-ups due, people you commented on). People keeps the table with stat tiles above it.
> - **Profile:** page title "Your LinkedIn profile"; score gauges (now / after the rewrites), section-score bars, missing keywords and side-by-side rewrites; the profile text opens in a side panel.

## Table of contents

- [1. About this document](#1-about-this-document)
- [2. What the application is](#2-what-the-application-is)
  - [2.1 Purpose](#21-purpose)
  - [2.2 The rule that never changes](#22-the-rule-that-never-changes)
  - [2.3 Technology](#23-technology)
  - [2.4 Code layout](#24-code-layout)
  - [2.5 How a page and a button work (shared behaviour)](#25-how-a-page-and-a-button-work-shared-behaviour)
- [3. First run and sign-in](#3-first-run-and-sign-in)
  - [3.1 /setup — create the owner account](#31-setup--create-the-owner-account)
  - [3.2 /login — sign in](#32-login--sign-in)
  - [3.3 Sign out and password change](#33-sign-out-and-password-change)
  - [3.4 Recommended first steps (from docs/USER_GUIDE.md, checked against the code)](#34-recommended-first-steps-from-docsuser_guidemd-checked-against-the-code)
- [4. The application shell](#4-the-application-shell)
  - [4.1 Sidebar](#41-sidebar)
  - [4.2 Top bar](#42-top-bar)
  - [4.3 Redirects](#43-redirects)
- [5. Content (/content) — the home page](#5-content-content--the-home-page)
  - [5.1 Route and filters](#51-route-and-filters)
  - [5.2 Header](#52-header)
  - [5.3 "LinkedIn is not connected yet" alert](#53-linkedin-is-not-connected-yet-alert)
  - [5.4 The "Today" strip](#54-the-today-strip)
  - [5.5 The "New post" box (Generate)](#55-the-new-post-box-generate)
  - [5.6 The feed and the post cards](#56-the-feed-and-the-post-cards)
  - [5.7 "Daily posts" dialog](#57-daily-posts-dialog)
  - [5.7.1 "Weekly tech news" dialog](#571-weekly-tech-news-dialog)
  - [5.8 The Auto Publish switch](#58-the-auto-publish-switch)
  - [5.9 Data read and written](#59-data-read-and-written)
  - [5.10 Notifications and audit entries produced from this page](#510-notifications-and-audit-entries-produced-from-this-page)
- [6. Jobs (/jobs, /jobs/cv, /jobs/[id])](#6-jobs-jobs-jobscv-jobsid)
  - [6.1 /jobs — "Pipeline"](#61-jobs--pipeline)
  - [6.2 /jobs/cv — "My CV"](#62-jobscv--my-cv)
  - [6.3 /jobs/[id] — one job](#63-jobsid--one-job)
  - [6.4 Data](#64-data)
- [7. Engagement (/engagement, /engagement/replies, /engagement/people, /engagement/messages)](#7-engagement-engagement-engagementreplies-engagementpeople-engagementmessages)
  - [7.1 Comments (/engagement)](#71-comments-engagement)
  - [7.2 Replies (/engagement/replies)](#72-replies-engagementreplies)
  - [7.3 People (/engagement/people)](#73-people-engagementpeople)
  - [7.4 Messages (/engagement/messages)](#74-messages-engagementmessages)
  - [7.5 Engagement import (/engagement/[id])](#75-engagement-import-engagementid)
  - [7.6 Apify (optional third-party data)](#76-apify-optional-third-party-data)
  - [7.7 Data](#77-data)
- [8. Profile (/profile, /profile/voice, /profile/facts)](#8-profile-profile-profilevoice-profilefacts)
  - [8.1 /profile — "Analyze my profile"](#81-profile--analyze-my-profile)
  - [8.2 /profile/voice — "My voice"](#82-profilevoice--my-voice)
  - [8.3 /profile/facts — "My career facts" (story bank)](#83-profilefacts--my-career-facts-story-bank)
  - [8.4 Data and audit](#84-data-and-audit)
- [9. Settings (/settings, /integrations, /settings/policies, /settings/system)](#9-settings-settings-integrations-settingspolicies-settingssystem)
  - [9.1 General (/settings)](#91-general-settings)
  - [9.2 LinkedIn connection (/integrations)](#92-linkedin-connection-integrations)
  - [9.3 Advanced: policies (/settings/policies)](#93-advanced-policies-settingspolicies)
  - [9.4 Advanced: system & audit (/settings/system)](#94-advanced-system--audit-settingssystem)
  - [9.5 Team advocacy (/settings/advocacy) — hidden](#95-team-advocacy-settingsadvocacy--hidden)
- [10. Video guide (/guide)](#10-video-guide-guide)
- [11. Post editor (/studio/posts/[id])](#11-post-editor-studiopostsid)
  - [11.1 Header](#111-header)
  - [11.2 "Content" card](#112-content-card)
  - [11.3 "Details" card](#113-details-card)
  - [11.4 "Preview" card](#114-preview-card)
  - [11.5 Versioning rules (how editing invalidates an approval)](#115-versioning-rules-how-editing-invalidates-an-approval)
  - [11.6 Side tab "Humanize"](#116-side-tab-humanize)
  - [11.7 Side tab "Audit" (quality score)](#117-side-tab-audit-quality-score)
  - [11.8 Side tab "Media"](#118-side-tab-media)
  - [11.9 Side tab "History"](#119-side-tab-history)
  - [11.10 More menu actions](#1110-more-menu-actions)
  - [11.11 Rules summary for the editor](#1111-rules-summary-for-the-editor)
- [12. Hook Extractor (/studio/hooks)](#12-hook-extractor-studiohooks)
- [13. Calendar (/calendar)](#13-calendar-calendar)
- [14. Content Planner (/planner)](#14-content-planner-planner)
  - [14.1 "Plan the week (or month)"](#141-plan-the-week-or-month)
  - [14.2 "Idea bank"](#142-idea-bank)
  - [14.3 Plan view](#143-plan-view)
- [15. Content Repurposer (/repurpose)](#15-content-repurposer-repurpose)
  - [15.1 "Source"](#151-source)
  - [15.2 Session view](#152-session-view)
- [16. Carousel Studio (/carousels, /carousels/[id])](#16-carousel-studio-carousels-carouselsid)
  - [16.1 "New carousel"](#161-new-carousel)
  - [16.2 Editor (/carousels/[id])](#162-editor-carouselsid)
- [17. Publishing (/publishing)](#17-publishing-publishing)
- [18. Analytics (/analytics, /analytics/metrics, /analytics/audit, /analytics/reports)](#18-analytics-analytics-analyticsmetrics-analyticsaudit-analyticsreports)
  - [18.1 Dashboard (/analytics)](#181-dashboard-analytics)
  - [18.2 Metrics & imports (/analytics/metrics)](#182-metrics--imports-analyticsmetrics)
  - [18.3 Content audit (/analytics/audit)](#183-content-audit-analyticsaudit)
  - [18.4 Reports (/analytics/reports, /analytics/reports/[id])](#184-reports-analyticsreports-analyticsreportsid)
- [19. Automations (/automations, /automations/[id])](#19-automations-automations-automationsid)
  - [19.1 List and templates](#191-list-and-templates)
  - [19.2 Workflow builder (/automations/[id])](#192-workflow-builder-automationsid)
  - [19.3 How runs work](#193-how-runs-work)
- [20. Redirect-only and orphaned routes](#20-redirect-only-and-orphaned-routes)
- [21. The LinkedIn connection](#21-the-linkedin-connection)
  - [21.1 What LinkedIn allows this app to do](#211-what-linkedin-allows-this-app-to-do)
  - [21.2 Scopes, callback URL and API version](#212-scopes-callback-url-and-api-version)
  - [21.3 Connect flow (OAuth 2.0 authorization code, 3-legged)](#213-connect-flow-oauth-20-authorization-code-3-legged)
  - [21.4 "Can publish" — the connection status](#214-can-publish--the-connection-status)
  - [21.5 Health check, expiry and disconnect](#215-health-check-expiry-and-disconnect)
- [22. The publishing pipeline](#22-the-publishing-pipeline)
  - [22.1 Statuses](#221-statuses)
  - [22.2 Approval bound to a version (content hash)](#222-approval-bound-to-a-version-content-hash)
  - [22.3 Scheduling](#223-scheduling)
  - [22.4 The dispatcher and its runtimes](#224-the-dispatcher-and-its-runtimes)
  - [22.5 Pre-publish checks (publishPreflight)](#225-pre-publish-checks-publishpreflight)
  - [22.6 Publishing (publishPost)](#226-publishing-publishpost)
  - [22.7 LinkedIn errors in plain words (src/lib/linkedin/errors.ts)](#227-linkedin-errors-in-plain-words-srcliblinkedinerrorsts)
- [23. Daily posts and Auto Publish](#23-daily-posts-and-auto-publish)
  - [23.1 When a daily post is generated](#231-when-a-daily-post-is-generated)
  - [23.2 What happens](#232-what-happens)
  - [23.3 What Auto Publish changes underneath](#233-what-auto-publish-changes-underneath)
- [24. Post images](#24-post-images)
  - [24.1 Modes](#241-modes)
  - [24.2 Steps (generatePostImage)](#242-steps-generatepostimage)
  - [24.3 Built-in templates](#243-built-in-templates)
  - [24.4 Publishing an image](#244-publishing-an-image)
- [25. Notifications](#25-notifications)
- [26. The policies matrix](#26-the-policies-matrix)
  - [26.1 Modes](#261-modes)
  - [26.2 The 13 policies](#262-the-13-policies)
- [27. The audit log](#27-the-audit-log)
- [28. AI: prompts, models, budget and usage tracking](#28-ai-prompts-models-budget-and-usage-tracking)
  - [28.1 How every Claude call works](#281-how-every-claude-call-works)
  - [28.2 Models](#282-models)
  - [28.3 Budget and rate limit](#283-budget-and-rate-limit)
  - [28.4 AIUsage fields](#284-aiusage-fields)
  - [28.5 Voice context](#285-voice-context)
  - [28.6 Prompt-injection protection](#286-prompt-injection-protection)
  - [28.7 Honesty rules shared by the writers](#287-honesty-rules-shared-by-the-writers)
  - [28.8 Prompt catalogue](#288-prompt-catalogue)
- [29. Rate limits (summary)](#29-rate-limits-summary)
- [30. Storage of assets](#30-storage-of-assets)
  - [30.1 Where files go](#301-where-files-go)
  - [30.2 What is stored](#302-what-is-stored)
  - [30.3 Upload and download](#303-upload-and-download)
  - [30.4 Secrets at rest](#304-secrets-at-rest)
- [31. Arabic, Darija and right-to-left support](#31-arabic-darija-and-right-to-left-support)
- [32. Data model overview](#32-data-model-overview)
- [33. Environment variables](#33-environment-variables)
  - [33.1 Registered variables](#331-registered-variables)
  - [33.2 Other variables read by the code or the deployment](#332-other-variables-read-by-the-code-or-the-deployment)
- [34. API route handlers](#34-api-route-handlers)
- [35. Operations: deployment, background runtimes and scripts](#35-operations-deployment-background-runtimes-and-scripts)
  - [35.1 Production deployment](#351-production-deployment)
  - [35.2 Scripts (scripts/, package.json)](#352-scripts-scripts-packagejson)
- [36. Limits at a glance](#36-limits-at-a-glance)
- [37. Known inconsistencies and unclear points](#37-known-inconsistencies-and-unclear-points)
  - [37.1 Across the app](#371-across-the-app)
  - [37.2 Content and publishing](#372-content-and-publishing)
  - [37.3 Jobs and Profile](#373-jobs-and-profile)
  - [37.4 Engagement](#374-engagement)
  - [37.5 Planner, Calendar, Repurposer, Carousels](#375-planner-calendar-repurposer-carousels)
  - [37.6 Automations, Analytics, Settings](#376-automations-analytics-settings)
- [38. Glossary](#38-glossary)
- [AI agents (MCP)](#ai-agents-mcp)

---

## 1. About this document

This is the complete functional and technical reference of the web application in this repository: a **personal LinkedIn career assistant** for one job seeker. It describes every page, button, rule and background process as they exist in the code on 2026-11-23, after the November 2026 redesign into four sections (see `docs/REDESIGN_PLAN.md`).

- **Source of truth.** Everything here was read from the code (`src/**`, `prisma/schema.prisma`, `prisma/migrations/**`, `next.config.ts`, `docker-compose.yml`, `vercel.json`, `trigger.config.ts`). Where the existing user-facing docs (`docs/USER_GUIDE.md`, `docs/REDESIGN_PLAN.md`) disagree with the code, this document follows the code and says so.
- **Quotes.** Text in "double quotes" is copied from the UI or from error messages in the code. File paths are relative to the repository root.
- **Unclear points** are marked as such. Chapter 37 collects the inconsistencies found while reading the code.
- **Out of scope.** Two features were being built while this document was written and are documented separately: the MCP server for AI agents (`/api/mcp`, personal access tokens, Settings → "AI agents (MCP)") and the multi-user / invitation features (Settings → "Users", `/invite`). They are mentioned only where they show up in shared screens, and the last heading of this document is left empty for them.
- **No secrets.** Environment variables are listed by name only.

---

## 2. What the application is

### 2.1 Purpose

One person, one LinkedIn profile, one goal: grow a career. The app is a private assistant that:

1. writes LinkedIn posts (text and image) in the owner's voice, lets the owner review them, and publishes or schedules them through the official LinkedIn API (**Content**);
2. reads the owner's CV, finds jobs (JSearch) or takes pasted job ads, scores the match, tracks applications and writes tailored CVs, cover letters and interview preparation (**Jobs**);
3. drafts comments, replies, connection notes and messages that the owner copies and sends themselves, and keeps a small CRM of useful people (**Engagement**);
4. analyses and rewrites the LinkedIn profile, and holds the owner's writing voice and career facts that every writer uses (**Profile**).

It is not a recruiting or marketing-team tool: no candidate pipelines, no team features (the old "Team advocacy" page is hidden).

### 2.2 The rule that never changes

The sidebar footer says it: "Nothing is published without your approval." In the code:

- A post can only be published if an **Approval** exists for its **current version** and the SHA-256 **content hash** of that version (text, hashtags, format, attached files) still matches (`src/services/approvals.ts`, `src/lib/content/hash.ts`).
- The only exception to a human click is **Auto Publish**, for the posts the system writes: the daily posts and the weekly tech news post. The system approves such a post only when it passes all of the owner's rules, and records the decision as a SYSTEM approval (`finishAutomatedPost`, `src/services/content.ts`).
- Comments, replies, messages and invitations are **never** sent by the app. LinkedIn does not offer these APIs to self-serve apps; the app drafts, the owner copies and sends (`src/services/policies.ts`).
- Nothing is reported as published unless LinkedIn confirmed it. An ambiguous outcome is recorded as UNKNOWN and must be resolved by the owner (`src/services/publishing.ts`).

### 2.3 Technology

| Layer | What is used |
|---|---|
| Web framework | Next.js 16 App Router, React Server Components, Server Actions, `cacheComponents` and `partialPrefetching` enabled (`next.config.ts`) |
| Database | PostgreSQL through Prisma 7 (`prisma/schema.prisma`, generated client in `src/generated/prisma`) |
| Authentication | Auth.js (`next-auth`) with a Credentials provider (email + password), JWT sessions (`src/auth.ts`) |
| AI text | Anthropic Claude through `@anthropic-ai/sdk`, structured outputs validated with Zod (`src/lib/ai/*`) |
| AI images | OpenAI Images API (optional) and built-in templates rendered with `next/og` (`src/lib/images/*`) |
| Job search | JSearch on RapidAPI (optional, `src/lib/jobs/jsearch.ts`) |
| Third-party engagement data | Apify (optional, off by default, `src/lib/integrations/apify.ts`) |
| Background jobs | Database job table + dispatcher, run by an external cron calling `/api/cron/dispatch`, by Trigger.dev (optional), or by a local worker (`src/services/dispatcher.ts`) |
| File storage | S3-compatible storage, local disk, or the database (`src/lib/storage/index.ts`) |
| UI | Tailwind CSS, shadcn/ui components (`src/components/ui/*`), `sonner` toasts, `next-themes` dark mode |

### 2.4 Code layout

| Folder | Contents |
|---|---|
| `src/app/(auth)/` | `/login`, `/setup` and their server actions |
| `src/app/(app)/` | Every signed-in page; each folder holds `page.tsx`, client components and an `actions.ts` with Server Actions |
| `src/app/api/` | Route handlers: assets, auth, cron, health, LinkedIn OAuth, exports |
| `src/services/` | Business logic, one file per domain (content, approvals, publishing, career, comments, …) |
| `src/agents/` | AI orchestration per domain (content, engagement, profile, insights, repurposing, workflow) |
| `src/prompts/` | Versioned Claude prompt templates (`definePrompt`) with Zod output schemas |
| `src/lib/` | Infrastructure: AI client, LinkedIn API, humanizer, images, storage, crypto, rate limits, env, audit |
| `src/config/navigation.ts` | The sidebar |
| `src/components/` | Shared UI (app shell, analytics, carousel, engagement, jobs, leads, profile, guide video) |
| `prisma/` | Schema and migrations (`20261119034253_init`, `20261119034342_immutable_records`, `20261122120000_content_workspace_and_career`, `20261123120000_agent_tokens_and_invites`) |
| `scripts/` | Operational scripts (secrets, env check, key rotation, password reset, jobs worker, cron loop) |

### 2.5 How a page and a button work (shared behaviour)

These rules apply to every page in this document, so they are not repeated each time.

- **Route protection.** `src/proxy.ts` (the Next.js 16 "proxy", formerly middleware) only checks that a session cookie (`authjs.session-token` or `__Secure-authjs.session-token`) exists. Without one, pages redirect to `/login?next=<path>` and `/api/*` calls get `401 {"error":"Unauthorized"}`. Public prefixes: `/login`, `/setup`, `/api/auth`, `/api/health`, `/api/cron`, `/_next`, `/favicon` (the MCP and invite work adds its own public prefixes). `/api/assets` is excluded from the proxy so large uploads are not buffered; it authenticates itself.
- **Real authorization** happens close to the data in `src/lib/auth/session.ts`: `requireUser()` (pages: redirect to `/login`) and `requireUserForAction()` (actions and routes: error "Your session has expired. Please sign in again."). A disabled user loses open sessions. Every query is filtered by the owner's `userId`.
- **Server Actions** are wrapped in `runAction` (`src/lib/actions.ts`): it re-checks the session, runs the service, converts errors to a result object and refreshes the page (unless the action passes `refresh: false`).
- **Toasts.** Client components call actions through `useServerAction` (`src/hooks/use-server-action.ts`): a success shows the component's own success text or the action's message; an error shows the error message; a network failure shows "Network or server error. Please try again."
- **Validation errors.** Inputs are validated with Zod in each `actions.ts`. A Zod failure reaches the user only as "Please fix the highlighted fields." (`src/lib/errors.ts`); most forms do not display per-field errors, so the specific Zod messages are rarely visible. Over-long AI inputs give "{Field} is too long (N characters, limit M)." (`src/lib/ai/untrusted.ts`).
- **Loading.** Pages wrap their data in `<Suspense>` with a `PageSkeleton` (grey tiles, `aria-label="Loading"`, `src/components/app/states.tsx`).
- **Errors.** Any page error shows `src/app/(app)/error.tsx`: "This page could not be loaded" / "Your data is safe — drafts, approvals and schedules are stored in the database. (ref …)" and a "Try again" button.
- **Not found.** `src/app/not-found.tsx`: "404" / "This page does not exist or you do not have access to it." / link "Back to Content".
- **Long AI work.** Pages that call Claude export `maxDuration = 300` (seconds).
- **Server Action body limit** is 4 MB (`next.config.ts`), for pasted transcripts and articles. File uploads use `/api/assets` instead.
- **Security headers** on every response: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`; in production also HSTS and `X-Accel-Buffering: no` (for streaming behind Nginx).

---

## 3. First run and sign-in

### 3.1 `/setup` — create the owner account

**Files:** `src/app/(auth)/setup/page.tsx`, `setup-form.tsx`, `src/app/(auth)/actions.ts` (`setupOwnerAction`), `src/services/users.ts` (`createOwnerAccount`).

**Who:** the person installing the app, once.

**What is shown.** A card "Create the owner account" with the description "The first account becomes the owner and setup is then locked. You can invite other people later from Settings → Users: each gets a private workspace and connects their own LinkedIn profile." (The "Users" / invitation part belongs to the multi-user work documented separately.)

States, in order:
1. **Configuration missing.** If `DATABASE_URL` or `AUTH_SECRET` is missing or invalid: "Configuration required before setup:" with the list of variables and their descriptions, then "Fill in .env.local (see docs/ENVIRONMENT_SETUP.md) and restart the app."
2. **Already set up.** If any user exists, the page redirects to `/login`.
3. **The form** otherwise.

**Form fields:**

| Label | Rules |
|---|---|
| "Full name" | 2–100 characters ("Enter your name.") |
| "Email" | valid email, stored lower-case ("Enter a valid email.") |
| "Password" | at least 12 characters with three of: lowercase, uppercase, digits, symbols; at most 256 (help text "At least 12 characters with three of: lowercase, uppercase, digits, symbols.") |
| "Confirm password" | must match ("Passwords do not match.") |
| "Setup token" | **production only**; help text "The SETUP_TOKEN value from your hosting provider's environment settings." |

Button: "Create owner account".

**What happens** (`createOwnerAccount`):
- Password strength is checked (`src/lib/auth/password.ts`): "Password must be at least 12 characters." / "Use at least three of: lowercase, uppercase, digits, symbols."
- In production, `SETUP_TOKEN` must be configured ("SETUP_TOKEN must be configured in production before creating the owner account.") and the typed token must match it in constant time ("Invalid setup token."). This prevents a stranger from claiming a freshly deployed instance.
- In one transaction, protected by a PostgreSQL advisory lock so two setups cannot race: refuses if any user exists ("Setup is already complete. Sign in instead."), creates the `User` (role `OWNER`, password hashed with scrypt N=32768, r=8, p=1), an empty `UserSettings`, an `Organization` "{name}'s workspace" and an `OrganizationMembership` (OWNER). Audit `user.owner_created`.
- Creates the default **policies** (chapter 26).
- Signs the owner in and redirects to `/content?welcome=1` (the `welcome` parameter is not read by the Content page). If the automatic sign-in fails: "Account created. Please sign in."

### 3.2 `/login` — sign in

**Files:** `src/app/(auth)/login/page.tsx`, `login-form.tsx`, `loginAction`; `src/auth.ts`.

- Card "Sign in" / "Use the owner account you created during setup."
- If `DATABASE_URL` or `AUTH_SECRET` is missing: "Missing configuration: … See docs/ENVIRONMENT_SETUP.md."
- If no user exists yet: redirect to `/setup`. If already signed in: redirect to `/content`.
- Fields "Email", "Password"; button "Sign in". A hidden `next` field carries the page the user was going to; only same-site relative paths are accepted (no open redirect), otherwise the target is `/content`.
- Errors: "Invalid email or password." or, after too many attempts, "Too many sign-in attempts. Wait 15 minutes and try again." The limit is **10 attempts per 15 minutes** per (email + IP) pair (`LIMITS.login`, `src/lib/rate-limit.ts`).
- Unknown emails still spend the same scrypt work (`dummyVerify`) so timing does not reveal which emails exist.
- Audit: `auth.login`, `auth.login_failed`, `auth.login_disabled` (a disabled account cannot sign in). `User.lastLoginAt` is updated.
- **Session:** an encrypted JWT valid **7 days**, refreshed daily (`session.maxAge`, `updateAge` in `src/auth.ts`).

### 3.3 Sign out and password change

- **Sign out:** user menu (top right) → "Sign out" (`signOutAction`, redirects to `/login`).
- **Change password:** Settings → "Change password" card (chapter 9.1). Needs the current password ("Current password is incorrect."), applies the same strength rules, audit `auth.password_changed`. Toast "Password changed."
- **Forgotten password:** there is no reset page. An operator runs `npm run user:reset-password` (`scripts/reset-password.ts`) on the server.

### 3.4 Recommended first steps (from `docs/USER_GUIDE.md`, checked against the code)

1. `/setup` (with `SETUP_TOKEN` in production).
2. Settings → "LinkedIn connection" → connect and confirm "this is my personal profile" (chapter 21). Without it, posts can be generated and approved but not published, and Auto Publish cannot be turned on.
3. Profile → "My voice": paste at least three of your own posts (chapter 8.2). Every writer then uses the voice.
4. Profile → "My career facts" (chapter 8.3): real roles, numbers, turning points; posts, CVs and cover letters use them instead of inventing.
5. Jobs → "My CV" if you are looking for a job (chapter 6.2).

---

## 4. The application shell

**Files:** `src/app/(app)/layout.tsx`, `src/components/app/app-sidebar.tsx`, `top-bar.tsx`, `user-menu.tsx`, `notification-bell.tsx`, `src/config/navigation.ts`, `src/app/layout.tsx`.

### 4.1 Sidebar

Header: the LinkedIn-blue logo, "LinkedIn AI Assistant" and "Your career assistant" (links to `/content`). The sidebar collapses to icons (`collapsible="icon"`, with a rail) and moves to the right side in right-to-left mode.

**Main navigation** (`MAIN_NAV`):

| Entry | Link | Description in code | Also highlighted on |
|---|---|---|---|
| Content | `/content` | "Your posts in one place, from idea to publication" | `/studio`, `/carousels`, `/repurpose`, `/planner`, `/calendar`, `/approvals`, `/publishing`, `/overview` |
| Jobs | `/jobs` | "Jobs that match your CV, applications and cover letters" | `/jobs/*` |
| Engagement | `/engagement` | "Comments, replies, people and messages, drafted for you" | `/engagement/*` |
| Profile | `/profile` | "Analyze and improve your LinkedIn profile" | `/profile/*` |

**Footer navigation** (`FOOTER_NAV`):

| Entry | Link | Description | Also highlighted on |
|---|---|---|---|
| Settings | `/settings` | "LinkedIn connection, language, AI budget" | `/integrations`, `/analytics`, `/automations` |
| Video guide | `/guide` | "Every page explained, step by step" | — |

Below the footer: "Nothing is published without your approval." (hidden when collapsed).

### 4.2 Top bar

- Sidebar toggle.
- **Language icon** — "Toggle LTR / RTL interface": flips `<html dir>` between `ltr` and `rtl` (and `lang` between `en` and `ar`) and stores the choice in the browser (`localStorage` key `ui-dir`). A script in the root layout re-applies it before the first paint. This only mirrors the interface; it does not translate it (the UI text is English).
- **Sun/moon icon** — "Toggle light / dark mode" (`next-themes`).
- **Bell** — shows the number of unread notifications (capped at "99+") and links to `/content#notifications` (chapter 25).
- **User menu** — initials avatar and name; menu shows name and email, "Settings" (→ `/settings`) and "Sign out".

Toasts appear bottom-right (bottom-left in RTL).

### 4.3 Redirects

Old addresses keep working (temporary 307 redirects, query string kept), defined in `next.config.ts`:

| From | To |
|---|---|
| `/settings/voice` | `/profile/voice` |
| `/settings/story-bank` | `/profile/facts` |
| `/engagement-assistant?tab=replies` | `/engagement/replies` |
| `/engagement-assistant` | `/engagement` |
| `/leads/:id` | `/engagement/people/:id` |
| `/leads` | `/engagement/people` (filters such as `?status=` and `?followUp=` are kept) |
| `/inbox` | `/engagement/messages` (`?tab=dm` still opens the connection-note form) |

Redirects done inside `page.tsx` files (query strings are **not** kept):

| From | To |
|---|---|
| `/` | `/content` |
| `/studio` | `/content` (so `/studio?idea=…` links lose their idea, see chapter 37) |
| `/approvals` | `/content?filter=review` |
| `/overview` | `/content` |

---

## 5. Content (`/content`) — the home page

**Files:** `src/app/(app)/content/page.tsx`, `generate-box.tsx`, `post-card.tsx`, `auto-publish.tsx`, `actions.ts`; `src/components/app/publish-controls.tsx`; services `src/services/content.ts`, `post-images.ts`, `approvals.ts`, `publishing.ts`, `jobs.ts`, `posts.ts`; agent `src/agents/content-agent.ts`.

**Purpose.** One place for every LinkedIn post, from idea to publication: generate, review, approve, publish or schedule, and turn on daily posts and Auto Publish. `/` redirects here, and the app lands here after sign-in.

**Who it is for.** The owner, every day.

### 5.1 Route and filters

- URL: `/content?filter=<filter>`. Filters (`CONTENT_FILTERS` in `src/services/content.ts`) map to post statuses:

| Filter | Chip label | Post statuses | Order |
|---|---|---|---|
| `review` | "Needs review" | DRAFT, PENDING_APPROVAL, REJECTED | last updated first |
| `ready` | "Ready to publish" | APPROVED | last updated first |
| `scheduled` | "Scheduled" | SCHEDULED, PUBLISHING | soonest first |
| `published` | "Published" | PUBLISHED | newest publication first |
| `failed` | "Failed" | FAILED | last updated first |
| `all` | "All" | all of the above (ARCHIVED posts are never shown) | last updated first |

- An unknown `filter` value falls back to `review`.
- **Without** a `filter`, the page opens the most useful list: "Needs review" if anything needs review, else "Ready to publish", else "Scheduled", else "All".
- Each chip except "All" shows its count. At most **60** posts are listed per filter.
- Links of the form `/content?filter=review#post-<id>` scroll to a specific card (each card has the anchor `post-<id>`).

### 5.2 Header

- Title "Content"; description "Your LinkedIn posts in one place: generate them, review them, publish or schedule them."
- Two controls on the right: the **Daily posts** button (§5.7) and the **Auto Publish** switch (§5.8).

### 5.3 "LinkedIn is not connected yet" alert

Shown when the connection cannot publish (`getConnectionStatus().canPublish` is false, see chapter 21): "LinkedIn is not connected yet" / "You can generate and approve posts now. To publish them, connect your profile in Settings → LinkedIn connection." The link goes to `/integrations`.

### 5.4 The "Today" strip

Four tiles (`getToday` in `src/services/content.ts`), each a link:

| Tile | Value | Hint | Link |
|---|---|---|---|
| "Needs your review" | number of posts in review | "{n} approved, ready to publish" if any approved posts exist, else "Approve, edit or rewrite them"; highlighted (amber border) when the count is above 0 | `/content?filter=review` |
| "Next post" | date and time of the next SCHEDULED post (from one hour ago onward), or "Nothing scheduled" | that post's title; otherwise "Daily posts on, at {time}" or "Turn on Daily posts to fill your week" | `/content?filter=scheduled` |
| "Published this week" | posts published in the last 7 days | "{n} failed — open Failed" if any failed posts exist (highlighted), else "Results show on each post" | `/content?filter=published` |
| "New job matches" | jobs in stage NEW with a match score of 70 or more | "Jobs that fit your CV (70+)" | `/jobs` |

**Notifications card** (anchor `#notifications`, the target of the top-bar bell): the **3 most recent unread** notifications, each with its title (a link when the notification has one), " — {body}" and the date. Errors have a red bell icon. The card is hidden when there are none. A **Mark all read** button under the list marks every notification as read (`markNotificationsReadAction` → `markNotificationsRead`), which empties the card and the bell's unread count.

### 5.5 The "New post" box (Generate)

**Component:** `GenerateBox` (`generate-box.tsx`).

| Element | Behaviour |
|---|---|
| Heading "New post" | — |
| "Write it myself" (top right) | Opens the manual dialog (§5.5.3). |
| Amber notice | Only when `ANTHROPIC_API_KEY` is missing: "Claude is not configured on this server, so AI generation is off. You can still write posts yourself." |
| Idea textarea | Placeholder "What do you want to talk about? A result, a lesson, an opinion… Leave it empty and the AI picks from your plan, ideas or topics." Max 4,000 characters. Right-to-left when the chosen language is Arabic or Darija. |
| "Language" | English / Français / العربية / الدارجة (Darija). Defaults to Settings → "Default content language". |
| "With an image" switch | On by default unless the Daily posts image setting is "No image". |
| Image style (when the switch is on) | "AI picks the best style" (`auto`), "Template (text card)" (`template`), "AI illustration" (`ai`; disabled with "(needs OpenAI key)" when no OpenAI key is configured). Defaults from the Daily posts image setting. |
| "More options" (collapsed) | "Length": Short / Medium (default) / Long. "Type": "Let the AI choose" (default) or one of the 11 post types: Educational, Storytelling, Personal brand, Professional opinion, Industry insight, Case study, Question-based, Lead generation, Promotional, Proof (with a number), Other. |
| Secondary links | "From an article or video" → `/repurpose`; "Carousel (PDF)" → `/carousels`; "Learn from a post I like" → `/studio/hooks`; "Plan my week" → `/planner`. |
| **"Generate post"** | Disabled while working or when Claude is not configured (tooltip "The Claude API key is not configured on this server."). Label changes to "Writing your post… (about a minute)" then "Making the image…". |

The length guide sent to Claude is: Short "roughly 400-700 characters", Medium "900-1,300", Long "1,300-2,000" (`src/prompts/post-writer.ts`).

#### 5.5.1 What "Generate post" does

It makes **two requests** so each stays under the reverse proxy's time limit:

1. **Text** — `generateContentAction` → `generateContentPost` (`src/services/content.ts`) → `generatePostDraft` (`src/agents/content-agent.ts`):
   - **Where the idea comes from.** If the typed idea has at least 5 characters, it is used ("your idea"). Otherwise `pickTopic` chooses, in this order:
     1. a planned **calendar slot** without a post, due between 12 hours ago and 3 days ahead (its angle, theme and CTA suggestion) — source "calendar";
     2. the oldest **NEW idea** in the idea bank that did not come from repurposing — source "idea bank" (the idea is then marked DRAFTED);
     3. the **topics** from Daily posts, rotating with the number of posts already created ("Write about: {topic}. Use a real fact from my career facts if one fits.") — source "your topics";
     4. one of the **positions** in the voice profile, rotating by day ("Share my position: …") — source "your positions";
     5. otherwise the error "Type an idea, or add a few topics in Daily posts so the AI knows what to write about."
   - Policy check `GENERATE_CONTENT` (chapter 26); idea at most 4,000 characters.
   - Claude prompt `post-writer` (feature `POST_WRITER`, effort medium) with the owner's **voice context**: voice.md and its fields, up to 12 career facts (least used first), the default tone and LinkedIn handle (`src/lib/ai/voice-context.ts`). Claude returns a title, **three hooks** from different formulas, the text, a CTA, up to 3 hashtags, a post type, audience, tone, `needsInput` (missing facts as `{{placeholders}}` with a question each), an optional first-comment link and notes.
   - The text goes through the deterministic **humanizer** (chapter 11.6); the opening and closing lines are protected if the humanizer would delete them.
   - A `Post` (origin `AI_GENERATED`) and its version 1 are saved, with the hooks, the humanizer report, the five-check detector report and the **human score**. The post type, tone and audience saved are those chosen by Claude. If facts are missing, the version note becomes "Needs your input: {placeholders}". Audit `post.created`.
   - No **quality score** is computed here: it appears after an audit (post editor → Audit, or automatically for daily posts).
   - Toast: "Draft ready (idea from {source})." or "Draft ready — {n} fact(s) to fill in before approving."
   - The page moves to `/content?filter=review#post-<id>`.
2. **Image** (only if "With an image" is on) — `generateImageAction` → `generatePostImage` (chapter 24). Toast: the note returned (for example "AI images need an OpenAI key: a template image was made instead."), else "AI image added." or "Image added."

Generated posts **always wait for review**, even with Auto Publish on: Auto Publish only applies to the daily posts and the weekly tech news post.

#### 5.5.2 Limits

- Each Claude call and each OpenAI image counts against the AI rate limit (60 calls per hour) and the monthly AI budget (chapter 28).
- If the `GENERATE_CONTENT` policy is Disabled: "Generate content is disabled by your policy."

#### 5.5.3 "Write it myself" dialog

"Write a post yourself" / "Saved as a draft in Content. You can add an image, check it and approve it like any other post."

| Field | Rules |
|---|---|
| "Working title" | max 200; placeholder "Only for you, not published". If empty, the first line of the post (80 characters) is used. |
| "Language" | the four languages |
| "Post" | max 3,000 characters; RTL for Arabic/Darija |

"Save draft" (disabled while the post is empty) → `createManualPostAction` (`src/app/(app)/studio/actions.ts`) → `createPost` (origin `MANUAL`, type Other, source `MANUAL_EDIT`, note "Written manually."). Toast "Draft saved." and the post editor opens (`/studio/posts/<id>`).

### 5.6 The feed and the post cards

**Component:** `PostCard` (`post-card.tsx`), data from `listContentFeed`.

**Card contents, top to bottom:**
- The **image** (square), if the post has one, streamed from `/api/assets/<assetId>`.
- **Status pill**:

| Post status | Pill |
|---|---|
| DRAFT, PENDING_APPROVAL | "Needs review" |
| REJECTED | "Rejected — rework it" |
| APPROVED | "Approved — ready" |
| SCHEDULED | "Scheduled" |
| PUBLISHING | "Publishing…" |
| PUBLISHED | "Published" (LinkedIn blue) |
| FAILED | "Failed" |

- Badges: "Auto Publish" (a pending publish job was created by Auto Publish), "AI image" or "Template image".
- Date: "Publishes {date time}" when scheduled, the publication date when published, otherwise "Updated {date}".
- Title, then the text (RTL for Arabic/Darija). Texts longer than 420 characters are clamped to 9 lines with "Show all" / "Show less".
- Amber warning when the text contains placeholders: "Missing facts to fill in before approving: {{…}}, …". A placeholder is any `{{…}}` of 1–60 characters.
- Red error for FAILED posts: the last publishing attempt's error message, or "Publishing failed."
- Scores: "Quality {n}/100" (after an audit), "Human score {n}", and the latest imported metrics: "{n} impressions", "{n} reactions", "{n} comments" (from `PostMetricSnapshot`, filled by CSV import or manual entry, chapter 18).

**Primary action** (bottom left, depends on the status):

| Status | Primary action |
|---|---|
| DRAFT, PENDING_APPROVAL, REJECTED | **"Approve"** — disabled while placeholders remain (tooltip "Fill in the missing facts first (Edit).") |
| APPROVED, FAILED | **"Publish now"** and **"Schedule"** (`PublishControls`, §5.6.2) |
| SCHEDULED | **"Unschedule"** |
| PUBLISHED | **"View on LinkedIn"** (when LinkedIn returned a URL) |
| PUBLISHING | none |

**Secondary actions** (bottom right):
- **"Edit"** (pencil) → the post editor `/studio/posts/<id>` (chapter 11). Hidden for PUBLISHED and PUBLISHING posts.
- **"…" menu** ("More actions"):
  - "Rewrite the text" — not for published posts (below);
  - "Add a template image" / "New template image";
  - "Add an AI image" / "New AI image" (disabled with "(needs OpenAI key)" without a key);
  - "Remove the image" (only when there is one);
  - "View on LinkedIn" (when a URL exists);
  - "Delete" (red; not for published posts).

#### 5.6.1 What each card action does

| Action | Server path | Effect | Toast |
|---|---|---|---|
| **Approve** | `approveNowAction` → `approveNow` (`src/services/content.ts`) | Checks that the version shown is still the current one ("This post changed since you opened it. Review the latest version, then approve."); creates the approval request if needed (`requestApproval`, which refuses placeholders: "Fill in the missing facts first: …"); then approves it bound to the version and its content hash (`approve`). Post → APPROVED. Audit `approval.requested`, `approval.approved`. | "Approved. Publish it now or schedule it." |
| **Rewrite the text** | `regenerateAction` → `regeneratePost` (`src/agents/content-agent.ts`) | Calls `post-writer` again with the **original brief** stored with version 1 (or "Rewrite this post with a stronger hook, same facts: …" when there is none), runs the humanizer and saves a **new version** (source `AI_REGENERATION`, note "Regenerated from the original brief."). Any approval is invalidated and any schedule cancelled; the post goes back to DRAFT. The image is kept. | "New text (version {n})." |
| **Template image / AI image** | `generateImageAction` → `generatePostImage` | Replaces the image and records a new version (chapter 24). | note, or "AI image added." / "New image added." |
| **Remove the image** | `removeImageAction` → `removePostImage` | Soft-deletes the image, format back to TEXT, new version ("Image removed."). | "Image removed." |
| **Unschedule** | `cancelScheduleAction` (`src/app/(app)/publishing/actions.ts`) → `cancelScheduledPost` | Pending publish jobs cancelled ("Cancelled by owner."), post back to APPROVED. Audit `schedule.cancelled`. | "Unscheduled. The post stays approved." |
| **Delete** | browser confirmation "Delete this post? It is archived and leaves the feed. Nothing on LinkedIn changes." → `archiveContentAction` → `archivePost` | Post ARCHIVED (soft delete), approvals invalidated, pending publish jobs cancelled, calendar slot freed. Audit `post.archived`. Refused while publishing. | "Post deleted." |

#### 5.6.2 "Publish now" and "Schedule" (`PublishControls`)

Both buttons are disabled when LinkedIn cannot publish (tooltip "Connect LinkedIn and confirm ownership in Integrations first").

**Publish now:**
1. Opens the dialog "Publish to your LinkedIn profile now?" / "This posts the approved version publicly through the official LinkedIn API. It cannot be undone from this app (you can delete it on LinkedIn)."
2. Runs the **pre-publish checks** live ("Running pre-publish checks…"), each with a green or red mark and a detail line: "Account connection", "Provider permission", "Current approval", "Content version", "Workflow configuration", "Idempotency" (chapter 22.3).
3. "Yes, publish now" is enabled only when every check passes; "Cancel" closes. Publishing requires this explicit confirmation (the action only accepts `confirm: true`).
4. Toast "Published on LinkedIn." or "Already published."

**Schedule:** a popover "Publish at (your local time)" with a date-time field, the button "Schedule this approved version" and the note "Editing the post later cancels the schedule and requires a new approval." → `scheduleAction` → `schedulePost` (chapter 22.2). Toast "Scheduled for {date time}." Errors: "Choose a time in the future.", "Only approved posts can be scheduled. Approve the current version first.", "LinkedIn publishing is not available: …".

#### 5.6.3 Empty states

- Needs review: "Nothing to review" / "Generate a post above, or turn on Daily posts and the AI prepares one on each posting day."
- Other filters: "No {filter} posts" (for example "No scheduled posts") / "Posts move here as you approve, schedule and publish them."

#### 5.6.4 "Calendar view"

A link at the right of the filter chips → `/calendar` (chapter 13).

### 5.7 "Daily posts" dialog

**Button label:** "Daily posts: {n}/week" when daily generation is on, "Daily posts: off" otherwise. **Component:** `DailySettingsButton` (`auto-publish.tsx`).

Dialog "Daily posts" / "On each posting day the AI writes one post (and its image) about two hours before your posting time."

| Field | Default | Rules |
|---|---|---|
| "Generate a post on each posting day" (switch) | off | When turned on, at least one topic is required unless the idea bank has NEW or PLANNED ideas: "Add at least one topic so the daily posts have something to talk about." |
| "Posting days" (Sun … Sat toggles) | Tue, Wed, Thu | 0 = Sunday … 6 = Saturday, in the Settings time zone. Hint: "3 to 4 posts a week works well. Tuesday to Thursday mornings are a good default." |
| "Posting time ({timezone})" | 08:30 | `HH:MM` ("Posting time must look like 08:30.") |
| "Image" | "AI picks the style" | "AI picks the style", "Template", "AI illustration" (needs an OpenAI key), "No image" |
| "Topics (one per line)" | none | up to 20 topics of 160 characters. Placeholder examples: "What you learned this year in your job", "A mistake that taught you something", "Your view on a trend in your industry". Hint: "Used when your plan and idea bank are empty. Real facts come from Profile → My career facts." |
| "Auto Publish rules" → "Minimum quality (0-100)" | 80 | clamped to 0–100 |
| "Auto Publish rules" → "Minimum human score (0-100)" | 70 | clamped to 0–100 |

"Save" → `updateDailySettingsAction` → `updateDailySettings`. Toast "Daily posts settings saved." Audit `settings.daily_content_updated`. Stored on `UserSettings` (`dailyGeneration`, `postingDays`, `postingTime`, `contentTopics`, `imageMode`, `autoPublishMinQuality`, `autoPublishMinHuman`).

How the daily post is produced is described in chapter 23.

### 5.7.1 "Weekly tech news" dialog

**Button label:** "Weekly tech news: {Mon} {10:00}" when on, "Weekly tech news: off" otherwise. It sits next to "Daily posts" in the "Up next" card. **Component:** `WeeklyNewsButton` (`weekly-news.tsx`).

At the top of the "Up next" card, under the Auto Publish switch, a line "Weekly tech news" shows the next run: "Next: {date and time} · published automatically" (Auto Publish on) or "· waits for your review". When the feature is off it says "Off. Turn it on with the Weekly tech news button below." The date comes from `nextWeeklyNewsAt` (`src/lib/news/schedule.ts`): the next chosen weekday at the chosen time that is still ahead and not already run.

Dialog "Weekly tech news" / "Once a week the app reads the week's top stories, picks the 3 to 5 that matter for your topics, and writes one post with the source links and an image card." It then adds " Auto Publish is on: when the post passes its rules it is published at your time." or " Auto Publish is off: the post waits for your review."

| Field | Default | Rules |
|---|---|---|
| "Write a news post every week" (switch) | off | |
| "Day" | Monday | Sunday … Saturday (0–6), in the Settings time zone |
| "Time ({timezone})" | 10:00 | `HH:MM` ("Time must look like 10:00.") |
| "Sources" (checkboxes) | all three | "Hacker News" (news.ycombinator.com, most discussed stories), "DEV Community" (dev.to through the Forem API, top articles for your tags), "The Hacker News" (thehackernews.com, security news). At least one ("Choose at least one news source."). |
| "Topics (DEV tags, comma separated)" | java, springboot, angular, postgres, devops, ai, security, kubernetes | Up to 12, normalized to lowercase letters and digits. Hint: "They also tell the AI which Hacker News stories matter to your audience." |

- "Save" → `updateWeeklyNewsAction` → `updateWeeklyNewsSettings`. Toast "Weekly tech news settings saved." Audit `settings.weekly_news_updated`.
- "Write this week's post now" → `generateWeeklyNewsNowAction`. It writes the post now as a draft for review (never auto-approved), then opens "Needs review". Toast "Draft ready: {n} stories.", plus " Check: {failed checks}." when a check failed.
- "Last automatic run: {date}" appears once the weekly run has happened.

How the weekly post is produced is described in §23.4.

### 5.8 The Auto Publish switch

**Component:** `AutoPublishSwitch` (`auto-publish.tsx`); service `setAutoPublish` (`src/services/content.ts`).

- Label "Auto Publish: ON" / "Auto Publish: OFF".
- Help text: ON → "Daily posts with quality ≥ {min quality} and human score ≥ {min human} are published at {posting time}."; OFF with LinkedIn ready → "Every post waits for your approval."; OFF without LinkedIn → "Connect LinkedIn (Settings) to use it." (the switch is then disabled).
- **Turning it on** asks for confirmation: "Turn Auto Publish on?" — "Your daily posts will be approved and scheduled for {time} automatically when they pass all of these rules: quality score of at least {n}/100; human score of at least {n}; no missing facts ({{…}}) in the text; LinkedIn connected and allowed to publish. Posts that don't pass wait in "Needs review". Posts you generate yourself always wait for you. Turn it off any time: automatic schedules are then cancelled." Buttons "Cancel" / "Turn on".
  - Server: refuses if LinkedIn cannot publish ("Connect LinkedIn first (Settings → LinkedIn connection). …"); sets the **`PUBLISH_POST` policy to Automatic**; sets `autoPublish = true` and `autoPublishEnabledAt`. Audit `policy.updated`, `content.auto_publish_on`.
- **Turning it off** (no confirmation): `autoPublish = false`, `PUBLISH_POST` policy back to "Approval required", and every pending publish job that Auto Publish had created is cancelled (those posts go back to APPROVED and stay approved). Audit `content.auto_publish_off` with the number cancelled. Toast "Auto Publish is off. {n} automatic schedule(s) cancelled — those posts stay approved." (no toast when nothing was cancelled).

### 5.9 Data read and written

- **Reads:** `Post`, `PostVersion`, `PostAsset` (kind IMAGE), `Approval` (pending), `PublishingAttempt` (latest), `PostMetricSnapshot` (latest), `ScheduledJob` (pending publish jobs), `Notification` (unread), `JobOpportunity` (count), `ConnectedAccount` (connection status), `UserSettings`, `ContentCalendarItem`, `ContentIdea`, `VoiceProfile`, `StoryBankEntry`.
- **Writes:** `Post`, `PostVersion`, `PostAsset` (+ `AssetBlob` when stored in the database), `Approval`, `ScheduledJob`, `UserSettings`, `ActionPolicy`, `ContentIdea` (status DRAFTED), `ContentCalendarItem` (linked post and status), `AIUsage`, `AuditLog`.

### 5.10 Notifications and audit entries produced from this page

- No notification is created by the owner's own clicks, except the publishing results ("Post published on LinkedIn", "Publishing failed", "Publishing outcome unknown — please verify").
- Audit: `post.created`, `post.version_created`, `post.image_generated`, `post.archived`, `approval.requested`, `approval.approved`, `approval.invalidated`, `schedule.created`, `schedule.cancelled`, `publishing.attempt_started`, `publishing.succeeded` / `publishing.failed` / `publishing.outcome_unknown`, `settings.daily_content_updated`, `policy.updated`, `content.auto_publish_on`, `content.auto_publish_off`.

---

## 6. Jobs (`/jobs`, `/jobs/cv`, `/jobs/[id]`)

**Files:** `src/app/(app)/jobs/*` (`layout.tsx`, `jobs-nav.tsx`, `page.tsx`, `jobs-content.tsx`, `job-list.tsx`, `find-jobs-panel.tsx`, `add-job-dialog.tsx`, `actions.ts`, `cv/*`, `[id]/*`); `src/components/jobs/*`; services `src/services/career.ts`, `src/services/job-search.ts`; libraries `src/lib/jobs/jsearch.ts`, `src/lib/jobs/shared.ts`; prompts `src/prompts/cv-analysis.ts`, `job-match.ts`, `career-docs.ts`, `interview-prep.ts`.

**Purpose.** For a job seeker: read the CV once, find jobs (JSearch) or add any ad by pasting it, score each job against the CV, track applications, and write a tailored CV, a cover letter and interview preparation for each job — built only from real facts. Nothing is ever sent to an employer or to LinkedIn.

**Tabs** (a pill switch in each page title, no shared layout): "Pipeline" (`/jobs`, also active on `/jobs/<id>`) and "My CV" (`/jobs/cv`).

**General rules for this section:**
- Every AI call uses the policy `GENERATE_CONTENT`, the AI rate limit (60/hour) and the monthly budget (chapter 28). All calls are user clicks, so "Manual only" does not block them; "Disabled" does.
- Everything runs synchronously in Server Actions (pages allow up to 300 seconds); nothing runs in the background.
- **No notification** is created by Jobs.
- Zod messages written for these forms (for example "Type a job title or keywords.") are shown only as the generic "Please fix the highlighted fields." (§2.5).

### 6.1 `/jobs` — "Pipeline"

Header "Jobs" — "Find jobs that match your CV, see why each one fits (or not), and track your applications. Nothing is ever sent to an employer or to LinkedIn: you apply yourself."

**Query parameters:** `stage` = ALL (default), NEW, SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED; `sort` = `score` (default) or `newest`. Unknown values fall back to the defaults. At most **200** jobs are listed.

**What is shown, top to bottom:**
1. **No CV yet** → alert "Start with your CV": "Every match score, tailored CV and cover letter is built only from the facts in your CV. Add it once; you can still add jobs without it." Button "Add my CV" → `/jobs/cv`.
2. **JSearch configured** (`JSEARCH_API_KEY`) → the "Find jobs" panel (§6.1.1) with an "Add a job" button inside it.
   **Not configured** → alert "Automatic job search is off": "Automatic search is off. Add JSEARCH_API_KEY in your hosting settings to search automatically. You can still add any job by pasting the ad or its link." and "Found a job on LinkedIn or a company site? Copy the ad and add it: Claude reads it, then scores it against your CV.", with the "Add a job" button.
3. **"Your jobs"** — "Saved → Applied → Interview → Offer or Rejected. Dismiss the ones you do not want."
   - **"Score {N} unscored job(s)"** (or "Score 10 of {N} unscored jobs" when more than 10) — shown only when unscored jobs exist, a CV exists and Claude is configured (§6.1.3).
   - Stage chips with counts: "All" (every stage except Dismissed), "New", "Saved", "Applied", "Interview", "Offer", "Rejected", "Dismissed".
   - Sort: "Best match" (score, unscored last) / "Newest".
   - **Job cards:** score badge ("Not scored" or "{score}/100", tooltip with the band), verdict ("Worth applying", "Consider it", "Probably skip"), title (link to `/jobs/<id>`), stage badge, "Added by you" for manual jobs, company · location · work mode · contract · salary, the match summary (2 lines), and "Applied {date}" / "Posted {date}" / "Added {date}". Actions: **"Open"**; for NEW jobs **"Save"** (→ Saved) and **"Dismiss"**; for other stages a stage select (Saved, Applied, Interview, Offer, Rejected, Dismissed). Toasts "Moved to {Stage}." / "Dismissed. Find it again under “Dismissed”." Dismissed cards are faded.
   - **Empty:** "No jobs yet" — with search on: "Use “Find jobs” above, or add a job you found yourself by pasting the ad."; with search off: "Add a job you found by pasting the ad (or a public link). Claude reads it and scores it against your CV." For an empty filter: "No {stage} jobs" / "Pick another filter above."

#### 6.1.1 "Find jobs" (JSearch)

Card "Find jobs" — "Searches live job postings (Google for Jobs, through JSearch): up to 10 jobs per search." (+ "New jobs get a match score against your CV." when a CV and Claude are available).

| Field | Default | Options / rules |
|---|---|---|
| "Job title or keywords" (placeholder "e.g. Data analyst") | first target role, else a role suggested from the CV, else the CV's current title | 2–200 characters; chips with up to 6 role suggestions |
| "City or region" (placeholder "e.g. Casablanca") | first target location, else a CV location | ≤ 200; chips when there are several target locations; typing a city re-guesses the country (only if the country was never set) |
| "Country" | guessed from the location, else United States | 23 countries: Morocco, France, Belgium, Switzerland, Canada, United States, United Kingdom, Ireland, Germany, Netherlands, Spain, Portugal, Italy, Luxembourg, United Arab Emirates, Saudi Arabia, Qatar, Egypt, Tunisia, Senegal, Australia, India, Singapore |
| "Work mode" | the target work mode | "Any work mode", "Remote", "Hybrid", "On-site" |
| "Experience" | the target level | "Any level", "Entry level (no experience yet)", "Junior (under 3 years)", "Mid-level (3-6 years)", "Senior (6+ years)", "Lead / manager" |
| "Posted" | "Past week" | "Any time", "Past month", "Past week", "Past 3 days", "Today" |
| "Contract" | "Any contract" | "Any contract", "Full-time", "Part-time", "Contract", "Internship" |
| "Minimum salary per year" (placeholder "Any") + currency (placeholder "EUR", 3 letters) | the target salary | 0 or blank = none |

Help: "Minimum salary: jobs that state a lower salary are hidden; jobs that state none are kept (most ads do not). "Hybrid" is added to the search words; "On-site" hides remote jobs." Under the button: "Each search uses one JSearch request." (while running: "Searching, then scoring new jobs. This can take up to a minute.").

**"Find jobs"** → `findJobsAction` → `findJobs` (`src/services/job-search.ts`):
1. Requires the key (otherwise the "Automatic search is off" message) and a query of at least 2 characters.
2. Rate limit **30 searches per hour** (`jsearch:<user>`), counted before the call.
3. **One** request to `https://jsearch.p.rapidapi.com/search` (20-second timeout): query text "{role}[ hybrid][ in {location}]", page 1 only (so at most **10 jobs**), country, date posted, `work_from_home` for Remote, employment types, and experience requirements by level.
4. Each result is mapped: title, company, location, description (first 30,000 characters), work mode (Remote when JSearch says so; Hybrid when "hybrid" appears in the title or description; **On-site when a city is present** — inferred, not stated by the ad; otherwise unknown), contract type, salary min/max/currency/period, apply link, Google link, posted date. Duplicates in the response are removed.
5. Local filters: On-site hides remote jobs; the minimum salary is compared with the annualised stated salary (month × 12, week × 52, day × 260, hour × 2,080); jobs without a salary are kept.
6. Saved by (user, JSEARCH, external id): an existing job gets its ad fields refreshed (stage, notes, score and documents are kept); a job the owner **deleted is never brought back**; new jobs are created in stage **NEW**.
7. The first **10 new jobs** are scored (2 Claude calls of 5 jobs) when a CV exists and Claude is configured; otherwise a note: "Add your CV to get a match score for each job." / "Matching needs ANTHROPIC_API_KEY."
8. Audit `career.jobs_searched` (query, country, filters, received, kept, added, updated, scored).

Feedback: toast "Search done: {n new job(s)}, {m} already in your list[, {k} scored]."; notes "JSearch found no job for this search. Try a broader title, another city, or an older date range." and "{n job(s)} hidden because the stated salary is below your minimum, or the job is remote while you asked for on-site." JSearch errors are explained in plain words (timeout, network, "JSearch refused the request (HTTP n). Check JSEARCH_API_KEY and that your RapidAPI account is subscribed to the JSearch API.", quota 429, unavailable 5xx).

#### 6.1.2 "Add a job" dialog

"Add a job" — "Claude reads the ad and fills in the title, company, location, work mode and salary (only what the ad states), then scores it against your CV." Two tabs:

- **"Paste the ad"** — "Job ad" (80–30,000 characters, counter), placeholder "Paste the whole ad: title, company, missions, requirements, location, salary if any.", help "Works for any site, LinkedIn included: open the job, select the description, copy, paste."
- **"From a link"** — "Link to the job ad" (placeholder "https://careers.example.com/jobs/123"), help "Public career pages and job boards work. LinkedIn and other sites that need you to sign in cannot be read: paste the text of the ad instead."

Buttons "Cancel" / "Add this job" (the dialog cannot be closed while working). Without Claude: "Adding a job needs ANTHROPIC_API_KEY (Claude reads the ad)."

**Paste flow** (`addJobFromText`): too short → "That is too short for a job ad. Paste the whole description (title, missions, requirements)."; policy check; the ad is treated as **untrusted** text; prompt `job-extract` (feature `JOB_MATCH`, effort low) returns whether it is a job ad and the title, company, location, work mode, contract, salary and apply link. Not an ad → "This does not look like a single job ad, so nothing was added. {reason}"; no title → "No job title was found in that text. Paste the full ad, including the title." The job is created with source MANUAL and stage **SAVED**; audit `career.job_added`; then it is scored if a CV exists. Pasted text is not checked for duplicates.

**Link flow** (`addJobFromUrl`): the server **does fetch the page**, with protections: http(s) only, ports 80/443, no credentials, no private, local or reserved addresses (SSRF guard), up to 5 redirects re-checked, 15-second timeout, 2 MB cap, HTML or text only. `linkedin.com` and `lnkd.in` are refused immediately: "LinkedIn only shows the full job to signed-in members, so the app cannot read the link. Open the job, copy the description and paste it here instead." Login-walled pages are detected. Duplicates by URL are refused (toast "“{title}” is already in your list."). Rate limit **30 page fetches per hour** (`fetch:<user>`, shared with the Repurposer). Then the same extraction as the paste flow.

Success toast: "Added “{title}”." (+ " Match score ready."); a scoring note appears as a warning; the job page opens.

#### 6.1.3 Scoring (match score)

- **"Score N unscored jobs"** scores the newest 10 unscored jobs not Dismissed or Rejected ("Every job in your list already has a score." when none). Toast "{scored} of {requested} jobs scored." (warning with the error on partial failure).
- **Requirements:** a CV ("Add your CV first (Jobs → My CV). Matching and documents use only the facts in your CV.").
- **How** (`scoreJobs`, `src/services/career.ts`): batches of 5 jobs (descriptions cut to 6,000 characters) sent to the prompt `job-match` (feature `JOB_MATCH`, effort low) with the **career context**: the CV text (first 20,000 characters), the CV reading, the targets and the voice context (voice + career facts). Job ads are untrusted text; "Never assume experience the CV does not mention."
- Claude's scale: 85–100 nearly every must-have; 70–84 strong; 50–69 partial; 30–49 weak; 0–29 different profession; deductions for seniority, missing must-haves, location/work mode outside the targets, stated salary below the minimum; "Do not deduct for facts the ad does not state."
- The code clamps the score to 0–100, derives the verdict when missing (≥ 70 Apply, < 45 Skip, else Consider), keeps up to 4 strengths, 4 gaps and 8 missing keywords, and stores `matchScore` and `matchAnalysis` (summary, strengths, gaps, keywords, verdict, recommendation, time). Audit `career.jobs_scored`.
- Badge band (display only): ≥ 75 "Strong match", ≥ 55 "Partial match", otherwise "Weak match".
- The Content page's "New job matches" tile counts NEW jobs scoring 70 or more.

#### 6.1.2 "Also search on" (job boards, added 2026-11-24)

Under the search bar, a row of links opens other job sites in a new tab with the same keywords and place: LinkedIn Jobs, Indeed Maroc, ReKrute, Emploi.ma, MarocAnnonces, WeTech, Indeed France, Welcome to the Jungle, HelloWork, Glassdoor, OPEN careers, DXC careers and AIApply. Moroccan boards come first unless the place is in France. ReKrute and MarocAnnonces filter by numeric ids, so Casablanca and Rabat are mapped to them. DXC (form search) and AIApply (a sign-in tool, not a board) open their home page. The app never reads these sites; the owner adds the ads they like with "Add a job" (`src/lib/jobs/boards.ts`, `src/components/jobs/job-boards.tsx`). The row is also shown when JSearch is not configured.

JSearch itself now calls `GET /search-v2` (cursor pagination) and falls back to the legacy `GET /search` when a RapidAPI plan answers "Endpoint does not exist"; both response shapes (a list, or `{ jobs, cursor }`) are read.

### 6.2 `/jobs/cv` — "My CV"

Header "My CV" — "Upload or paste your CV once. Claude reads it (skills, experience, level, strengths and gaps) and every job score, tailored CV and cover letter uses only these facts. The file itself is not kept: only its text."

**When a CV is stored:** "{file name or "CV pasted as text"} · {n} characters kept · read on {date}" with **"Replace my CV"** and **"Find jobs"**.

**Uploader** ("Add my CV" / "Replace my CV") — "A PDF (up to 3.5 MB), a .txt file, or the text pasted. Tip: LinkedIn's "More → Save to PDF" on your profile works too."
- Tab **"Upload a file"**: "Choose a file". PDF up to **3.5 MB** ("This PDF is {size}. PDFs up to 3.5 MB can be read: export a lighter PDF, or paste the text."); `.txt`/`.md` are loaded into the paste box; anything else, **including Word files**: "Use a PDF or a .txt file. For a Word document, save it as PDF first, or paste the text."
- Tab **"Paste the text"**: "Your CV", 200–30,000 characters.
- **"Analyze my CV"** (and "Cancel" when replacing). Hints: "Reading a CV needs ANTHROPIC_API_KEY.", "Reading your CV. A PDF can take up to a minute.", "Paste at least 200 characters.", "Your previous CV and its reading are replaced; your jobs and targets are kept."

**What "Analyze my CV" does** (`analyzeCvAction` → `analyzeCv`): the PDF is sent through the Server Action (checked to really be a PDF, never stored as a file) and given to Claude as a **document attachment** — no PDF or Word parsing library is used; Claude transcribes the text. Prompt `cv-analysis` (feature `CV_ANALYSIS`, effort low): "Report only what the CV says." It returns whether this is a CV, the transcription, a summary, current title, seniority, years of experience (internships count half), skills (≤ 30), roles with highlights (≤ 20), education, industries, languages, locations, strengths, gaps, suggested roles and notes. Not a CV → "This does not look like a CV, so nothing was saved. …"; too little text → "Not enough text could be read from this PDF, so nothing was saved. Paste the text of your CV instead." On the first analysis, empty targets are prefilled (first 3 suggested roles, the seniority). Stored in `CareerProfile` (text up to 30,000). Audit `career.cv_analyzed`. Toast "CV read: {n} skills found, level {level}." (+ " Your targets were prefilled below: check them.").

**"What Claude read in your CV"** — "Only what your CV says. If something is wrong or missing, fix it in the CV and analyze it again." Shows the summary (RTL for Arabic/Darija), "Current title", "Level", "Experience" ("About N years" / "Not clear from the dates"), "Industries", "Languages", "Locations" ("Not stated" when missing), "Skills (N)", "Strengths an employer will notice", "Gaps to work on", "Experience (N roles)", "Education", "Roles this CV is competitive for today", "Notes".

**"What you are looking for"** (targets) — "Used to prefill job searches and to score each job against what you want, not only what you can do."

| Field | Rules |
|---|---|
| "Target roles (one per line)" with "Suggested:" chips | max 10 kept (silently), 100 characters each |
| "Target locations (one per line)" | same |
| "Work mode" | Any, Remote, Hybrid, On-site |
| "Minimum salary per year" + currency (placeholder "MAD") | currency must be 3 letters ("Use a three-letter currency code, e.g. MAD, EUR or USD.") |
| "Experience level" | Not set + the 5 levels |

"Save targets" → `saveCareerTargets`. Audit `career.targets_saved`. Toast "Targets saved. They are used for job search and match scores." The target roles also drive the Profile keyword check (chapter 8).

**PDF CV card** (side column, added 2026-11-24): an optional photo (JPEG or PNG up to 2 MB, checked by its content) with "Add a photo" / "Replace photo" / "Remove", and **"Download my CV (PDF)"** (`GET /api/cv/pdf`, also as a "PDF" button next to "Replace my CV"). The photo is stored on the career profile (`cvPhoto`, `cvPhotoMime`); audit `career.cv_photo_saved` / `career.cv_photo_removed`.

### 6.3 `/jobs/[id]` — one job

A job that does not exist, is not the owner's or was deleted shows the 404 page.

**Header:** "All jobs" back link, title, stage badge, company, location, work mode, contract, salary, "Posted {date} · Found by job search / Added by you on {date}", **"Apply on their site"** and **"Open the ad"** (external links).

**"How well it matches your CV"** — "Judged only from your CV, your career facts and your targets. Facts the ad does not state are not held against it."
- Scored: "{score} / 100 · {band}", verdict, **"Score again"**, summary, "What you bring", "What is missing", "Keywords of the ad missing from your CV" ("Add one to your CV only if it is true for you."), "Advice: …", "Scored {date}".
- Not scored: **"Score this job"** with "Add your CV first: the score uses only its facts." / "Scoring needs ANTHROPIC_API_KEY." / "A score from 0 to 100 with what fits, what is missing and the keywords to check." Toast "Match score updated."

**"Application tracker"** — "Only for you: nothing is sent to the employer."
- **"Stage"** buttons: "Saved", "Applied", "Interview", "Offer", "Rejected"; **"Dismiss this job"** (on a dismissed job: "This job is dismissed. Pick a stage to bring it back."). **Any change is allowed** (no fixed order). Moving to Applied, Interview or Offer sets the applied date if it is empty. Audit `career.job_stage_changed`. Toasts "Moved to {Stage}." / "Dismissed. It stays under “Dismissed” in your list."
- **"Applied on"** (date, not more than 36 hours in the future: "The applied date cannot be in the future.") and **"Notes"** (≤ 10,000, placeholder "Contact person, interview dates, what you sent…"); **"Save notes"** ("Saved."; not audited).
- **"Delete this job"** → "Delete this job?" / "Its score, notes and documents are removed from your list. A search will not bring it back." → soft delete, audit `career.job_deleted`, "Job deleted.", back to `/jobs`.

**"Your application documents"** — "Written from your CV, your career facts and your voice only. Anything Claude does not know becomes a {{placeholder}} for you to fill in: nothing is invented." Blocked without a CV ("Add your CV first") or without Claude. Tabs **"Tailored CV"**, **"Cover letter"**, **"Interview"** and a **"Language"** select (English, Français, العربية, الدارجة (Darija); default from Settings).

| Document | Button | Prompt (feature) | What it writes |
|---|---|---|---|
| Tailored CV | "Tailor my CV" | `tailored-cv` (`CAREER_DOCS`, medium) | "A version of your CV for this job: the experience and skills the ad asks for come first, nothing is added that your CV does not show." Audit `career.cv_tailored`. |
| Cover letter | "Write cover letter" | `cover-letter` (`CAREER_DOCS`, medium) | "A short letter (250-380 words) that names this role and backs the two or three requirements that matter most with real evidence from your CV." Audit `career.cover_letter_written`. |
| Interview | "Prepare interview" | `interview-prep` (`INTERVIEW_PREP`, medium) | "The 8 to 12 questions this employer is most likely to ask, each with a suggested answer built from your real stories (your career facts and CV), plus questions to ask them." Up to 15 questions kept, 6 questions to ask, 6 tips. Audit `career.interview_prepared`. |

- Each uses the career context (CV, CV reading, targets, voice and career facts), the job ad (≤ 15,000 characters, untrusted) and the match analysis when present.
- **Safeguards** (`CAREER_FACT_RULES`, `src/prompts/career-docs.ts`): every employer, title, date, degree, tool, language and number must come from the CV or career facts; never upgrade a fact ("no "led" when the CV says "took part in""); never claim a requirement the owner does not meet; unknowns become placeholders such as `{{number of users}}`, `{{email}}`, `{{phone}}`, `{{hiring manager name}}`. Interview: "When no real story fits, write an honest frame with placeholders and set basedOn to null. Never invent an event."
- CV and letter: a "Fill in before sending" alert listing each `{{placeholder}}`; notes for this session only; an editable text box; **"Copy"**, **"Download .md"**, **"Save edits"** (≤ 40,000; "Your edits are saved."; not audited) and **"Write again"** (asks "Write a new version? Your unsaved edits will be lost." when there are unsaved edits). Toasts "Tailored CV written." / "Cover letter written." (+ " Fill in N placeholder(s) before sending.").
- Interview: each question with a category (Motivation, Behavioral, Technical, Role fit, Company, Salary and logistics), "Based on: …" or "No real story fits yet: fill in the placeholders", "Why they ask: …" and the answer; "Questions to ask them"; "Tips"; **"Copy all"**, **"Download .md"**, **"Prepare again"**. Not editable. Toast "Interview preparation ready."
- **Downloads:** Markdown, made in the browser (`{title-company}-cv.md`, `-cover-letter.md`, `-interview-prep.md`), and, for the tailored CV, **"Download PDF"** (`GET /api/jobs/{id}/cv-pdf`). The PDF uses the saved version, in the language chosen when it was written (French or English section titles), and the owner's photo when one is saved. With unsaved edits the button asks to save first.
- **PDF CV layout** (`src/lib/cv/cv-pdf.ts`, added 2026-11-24): a simple, standard A4 layout modelled on the owner's own CV. The header has the name, a headline in capitals, a contact line with small icons, and an optional photo at the top right. Section titles are in capitals with a thin rule. Experience entries show the company and role on the left and the place and dates in italics on the right, with bold bullet labels. Education has the year in a left column. Languages are in three columns and personal skills in two. The text is real and selectable, so copy-paste and applicant tracking systems read it (each word keeps a real space). Fonts are the standard Helvetica family, limited to Windows-1252 characters (French and English).
- **CV Markdown format** (`src/prompts/cv-format.ts`, `src/lib/cv/cv-markdown.ts`): `# Name`, a headline line, a contact line `phone | email | site | linkedin.com/in/handle`, then `## Section` titles. Entries are written `### COMPANY | Role | Place | Dates` (education: `### YEAR | Degree (School)`), with `- **Label:** text` bullets. The tailored-CV prompt (v2.0.0) writes in this format; the CV reading prompt (v1.1.0) transcribes uploaded PDFs into it. Older `### Title, Company (dates)` headings still render.

**"The job ad"**: the full description, collapsed after 1,200 characters ("Show the whole ad" / "Show less").

### 6.4 Data

- `CareerProfile` (one per user): CV file name, CV text, analysis, analysed date, target roles and locations, work-mode preference, minimum salary and currency, experience level, last search time.
- `JobOpportunity`: source (MANUAL / JSEARCH), external id (unique per user and source), URL, apply URL, title, company, location, work mode (REMOTE / HYBRID / ONSITE / UNKNOWN), contract, salary min/max/currency/period, description, posted date, **stage** (NEW, SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED), match score and analysis, tailored CV, cover letter, interview prep, applied date, notes, soft delete.
- Audit: `career.cv_analyzed`, `career.targets_saved`, `career.jobs_searched`, `career.job_added`, `career.jobs_scored`, `career.job_stage_changed`, `career.job_deleted`, `career.cv_tailored`, `career.cover_letter_written`, `career.interview_prepared`. Not audited: notes, applied date, document edits.

---

## 7. Engagement (`/engagement`, `/engagement/replies`, `/engagement/people`, `/engagement/messages`)

**Files:** `src/app/(app)/engagement/**`; components `src/components/engagement/*`, `src/components/leads/*`, `src/components/integrations/apify-card.tsx`; services `src/services/comments.ts`, `replies.ts`, `inbox.ts`, `messages.ts`, `leads.ts`, `engagement-monitor.ts`; agents `src/agents/engagement-agent.ts`, `insights-agent.ts`; libraries `src/lib/engagement/formats.ts`, `src/lib/linkedin/comments-api.ts`, `src/lib/integrations/apify.ts`; prompts `comment-writer.ts`, `reply-writer.ts`, `dm-writer.ts`, `inbox-triage.ts`, `engagement-analysis.ts`, `lead-summary.ts`.

**Purpose.** Drafts for everything social that LinkedIn does not let apps do — comments on other people's posts, replies under your own posts, connection notes and messages — plus a small private list of useful people. **Every draft is sent by the owner.** Nothing is posted, sent, liked or followed from here (one dormant exception: §7.1.5).

**Tabs** (layout): "Comments" (`/engagement`), "Replies", "People" (also active on `/engagement/<import id>`), "Messages".

**Rules for the whole section:**
- AI calls: policy `GENERATE_CONTENT` for drafts, `GENERATE_ANALYTICS` for person summaries and engager analysis; the AI rate limit and budget (chapter 28); the owner's voice context.
- Third-party text (posts, comments, messages) is always treated as **untrusted** (prompt-injection safe, §28.6).
- Every suggestion goes through the deterministic **humanizer** and gets a **five-check score** (§11.6), shown in a collapsed "Human score {x} {verdict} · show checks" panel. The `HUMANIZE_CONTENT` policy is not consulted here.
- Placeholders the AI could not fill appear as "Fill these in before posting (never invented):" with `{{placeholder}}` and a question.
- **No notification** is created by Engagement.
- Old addresses `/engagement-assistant`, `/leads`, `/leads/:id` and `/inbox` redirect here (§4.3).

### 7.1 Comments (`/engagement`)

Header "Comments" — "Paste a post you want to comment on and get suggestions in your voice. Copy one, post it on LinkedIn yourself, then press “I posted it”."

**Query parameters:** `focus=<draft id>` opens one draft under "Your suggestions"; `round=<batch id>` opens an engagement round.

#### 7.1.1 "Suggest comments on a post"

"Paste someone else's post. You get two or three different comments in your voice, each checked for AI tells, and the one worth posting. LinkedIn does not let apps comment for you: you post it yourself." (Without Claude: "Claude is not configured" / "Add ANTHROPIC_API_KEY to .env.local to draft comments.")

Mode toggle **"One post"** / **"Several posts at once"**.

**One post:**

| Field | Rules / help |
|---|---|
| "The post" | 20–6,000 characters; "Paste the text itself: the app cannot open a LinkedIn link or read your feed." |
| "Author name" (e.g. "Sarah Chen") | ≤ 120 |
| "Author role" (e.g. "Engineering Manager at Acme") | ≤ 200 |
| "Post URL (optional)" | ≤ 2,000; must be a linkedin.com post URL; "Kept with the suggestion so you can open the post again. Never fetched." |
| "Your angle (optional)" | ≤ 2,000; "A real number, something you tried, where you disagree… Without it, Claude will not invent your experience." |
| "Language" | the four languages |
| "Options" | "2 options (li-comment default)" or "3 options" |

**"Suggest comments"** → `draftComment`: prompt `comment-writer` (feature `COMMENT_WRITER`, effort medium). Claude reads the post (summary, closing question, what it skipped, whether a like is enough) and writes options of **different comment types**: "Add a datum", "Add the missing case", "Respectful disagree", "Extend one line", "Ask the real question", "The receipt", "The correction", "The reframe", "The one-liner". Fewer than two distinct types → "Claude returned fewer than two different comment types. Please retry." Each option is humanized and **linted** (flags: "Invisible opener" such as "Great post", "Name + exclamation opener", "Emoji opener", "Hashtag in a comment", "Link in a comment", "One-liner too long", "Too long" over 500 characters, "More than four sentences", "Too short"). Saved as a `CommentDraft` (status DRAFT). Audit `comment.drafted`. Toast "{n} comment suggestions ready. Copy one, post it on LinkedIn, then press “I posted it”."

**Several posts at once (engagement round):** "Posts for this round" (≤ 80,000; posts separated by a `---` line, optional first lines `Author: Name — Role` and `URL: …`), "Your angle for this round (optional)", "Language". A live preview lists the detected posts and skipped blocks. **"Draft one comment per post"** (2 to **10** posts) → prompt `comment-batch`: one comment per post, with the option pre-selected; warnings for authors already commented on this week or twice in the round. Audit `comment.batch_drafted`. Toasts "{n} comments drafted ({m} post(s) skipped by Claude)." and "{k} author(s) you already commented on this week. Check the warnings." The page shows "Engagement round · {n} comments" with the warnings.

#### 7.1.2 The comment card

- Header: "{author} · {role}" (or "Follow-up to {name}", "Post by an unnamed author"), status (Draft, Approved, "Posted by you", Published, Discarded), "Batch · post N", the comment type, "Repeat author".
- Body: the post (collapsed, with "Open on LinkedIn"), "The post says: …", "Closing question: …", "What it skipped: …"; a **"Worth a like?"** hint ("A like is enough here." / "A like may be enough this time." / "Worth a comment.", always ending "You like posts on LinkedIn yourself: the app cannot."); repeat-author notes.
- Each option: type, "Recommended", "Selected", text, reason, flags, five-check panel, **"Copy"** (clipboard only) and **"Use this"** ("Option selected.").
- Selected comment: "Your comment (edit before posting)", counter n/1,250 (warning above 500), **"Copy comment"**, **"Save edit"** (1–1,250: "LinkedIn comments are limited to 1,250 characters (currently N)."; re-scored; "Comment updated.").
- Footer (Draft or Approved): **"I posted it"** (needs a selected text; status → **POSTED_MANUALLY**; "Marked as posted by you.") and **"Discard"** (→ DISCARDED; "Draft discarded.").
- **"Someone replied? Draft a follow-up"** (after posting, up to depth 2): "Paste the reply to your comment", "Who replied (name)", "Their reply…" → **"Draft follow-up"** → prompt `comment-follow-up` (may answer that a like is enough: "Their reply closes the conversation."). More than two follow-ups in one thread → "You already followed up twice in this thread. A third reply under one comment reads as thread spam: a like is enough." Audit `comment.follow_up_drafted`.
- There is no "copied" status: copying only uses the clipboard.

#### 7.1.3 Sidebar

- **"Drafts only"** — "Post it yourself — API commenting needs the w_member_social_feed permission (Community Management API). Copy the comment, post it on LinkedIn, then mark it as posted manually."
- **"People you commented on this week"** — "Last 7 days. Commenting on the same three people every day is visible." Up to 12 authors with "{n} drafted · {m} posted" and a warning at 3+ ("{names}: three or more this week. Spread your attention."). Empty: "Nobody yet. Name the author when you paste a post, and repeats are flagged here."

#### 7.1.4 History

"Earlier comments" (last 30, with follow-ups nested). Empty: "No comments yet" — "Paste a post above. The comments you get, post or skip are listed here, with follow-ups under each one." An unknown round shows "Engagement round not found".

#### 7.1.5 Optional API comment publishing (dormant)

The code can publish a comment through `POST /rest/socialActions/<post urn>/comments` **only if** the LinkedIn token carries the partner-only scope `w_member_social_feed`, which is not requested by default. Then the card shows "API commenting is available" and three steps: **"Request approval to publish via API"** → **"Approve this exact text"** (an `Approval` with action `PUBLISH_COMMENT` bound to a hash of the text, post URN and parent comment) → **"Publish via LinkedIn API"** with the dialog "Publish this comment on LinkedIn?" (explicit confirmation). Checks: scope, `PUBLISH_COMMENT` policy (never automated), connection and ownership, a post URL, the approval and hash; rate limit **20 per 24 hours**; never retried; an ambiguous result invalidates the approval and asks the owner to check LinkedIn. Audit `comment.publish_started`, `comment.published`, `comment.publish_failed`, `comment.publish_outcome_unknown`.

### 7.2 Replies (`/engagement/replies`)

Header "Replies" — "Paste the comments under one of your posts. They are sorted by which ones deserve an answer first, with replies in your voice. You paste each reply on LinkedIn yourself." Query parameter `batch=<id>`.

**"Handle the replies under your post"** — "Paste the comments. They are sorted into OPPORTUNITY, SUBSTANCE, PEER, SUPPORT and NOISE, with two replies in your voice for each one worth answering, in the order to answer them. LinkedIn does not let apps reply for you: you paste each reply yourself."

| Field | Rules |
|---|---|
| "Your post" | "Not linked — I'll paste it" or one of your last 50 posts ("Linking uses the post's current text as context.") |
| "Language of the replies" | four languages |
| "Your post text" / "(optional override)" | ≤ 6,000; required (10+ characters) when no post is linked: "Paste your post, or pick one of your posts, so replies have context." |
| "Thread URL (optional)" | linkedin.com URL |
| "Paste comments" / "Add one by one" | Paste: one block per comment, first line `Name — Role`, separated by a blank line or `---` (≤ 200,000). Rows: "Name", "Role (optional)", "The comment" (≤ 3,000). At most **60** comments per run |

**"Sort {n} comment(s) and suggest replies"** → `triageReplies`: prompt `reply-triage` (feature `REPLY_HANDLER`, effort medium). Rules applied by the code: the owner's own comments → NOISE ("Your own comment: never reply to yourself."); comments that read like instructions to an AI → NOISE; comments Claude skipped get a fallback bucket marked "Not classified — review it"; only the first three SUPPORT comments get replies (the rest "Like it on LinkedIn…"); NOISE gets no reply; others get up to 2 humanized suggestions. One `ReplyDraft` per comment. Audit `reply.batch_triaged`. Toast "{total} comments sorted: {L} opportunity, {S} substance, {P} peer, {Su} support, {N} noise."

**Batch view:** "REPLIES · N comments" with bucket counts; "On {post} · Answer in this order and stop when the value stops. Nothing is posted until you paste it."; "Thread summary"; "Follow-up suggestions"; one section per bucket with its guidance:
- OPPORTUNITY: "A real answer in full, then one sentence of open door. Reply today."
- SUBSTANCE: "Adds data, disagrees or extends: the longest reply on the thread."
- PEER: "A name worth being seen next to: give them something."
- SUPPORT: "A like, and 3-8 words at most. Reply to the first three only."
- NOISE: "Pitch, spam or bad faith: no reply. Replying gives it reach."

**Reply card:** "#priority", name, role, "Commented before", "Addresses an AI — ignored", "Near-duplicate of comment N."; suggestions with **"Copy"** / **"Use this"**; "Your reply (edit before pasting)" (n/1,250, warning above 300), **"Copy reply"**, **"Save edit"** ("Reply updated."); "Next step: …". Footer: **"Mark as replied manually"** (→ POSTED_MANUALLY; stores the first suggestion when none was chosen; "Marked as replied."), **"Skip"** / **"Dismiss"** (→ DISCARDED; "Skipped."), and for OPPORTUNITY **"Save to People"** ("{name} saved to People."; source "Replies") or "In People: {name}".

"Earlier threads" lists the last 20 batches. Empty: "No comments sorted yet".

Audit: `reply.batch_triaged`, `reply.selected`, `reply.edited`, `reply.replied_manually`, `reply.discarded`, `reply.lead_created`, `lead.created`.

### 7.3 People (`/engagement/people`)

Header "People" — "Recruiters, hiring managers, peers and mentors worth staying in touch with: notes, follow-up dates and connection notes you send yourself." (This is the former "Leads & CRM", reframed for a career.)

**Query parameters:** `status`, `source`, `followUp` (due, upcoming, none), `tag`, and `tab` (engagers, threads, apify) for the lower section.

#### 7.3.1 The list

- Buttons **"Add a person"**, **"Import CSV"**, **"Tags"**, and: "LinkedIn does not let apps search people, send invitations or send messages. Add the people you meet, import LinkedIn's connections export (CSV), or save the people who engaged with your posts (below)."
- Empty: "Nobody saved yet" — "Add a recruiter, a hiring manager, a peer or a mentor you are really in touch with. Set a follow-up date and the app reminds you here."
- "{n} follow-up(s) due · show who to get back to today"; tiles "People", "Follow-ups due", "In conversation", "Opportunities".
- **Filters:** status (New, Worth contacting, Contacted, Replied, In conversation, Opportunity, Not now), tag, source (Added by you, CSV import, Replies, Messages, Engaged with your post, Content plan, Other), follow-up ("Follow-up due", "Next 7 days", "No follow-up set"), "Clear", and **"Export CSV"** (§7.3.5).
- **Table** (25 per page, client-side search "Search name, title, company…"): Name (with LinkedIn link), Status, Tags, Source, Last interaction, Follow-up ("· due" in amber). Row actions: "Write connection note" (→ `/engagement/messages?tab=dm&person=<id>`), edit, remove ("Remove {name} from People?" — "They are hidden from your list (nothing is deleted on LinkedIn). Linked drafts keep their history. Adding the same LinkedIn URL again brings them back."). At most 1,000 people are loaded.

**"Add a person" / "Edit person"** — "A private record for your own follow-up: a recruiter, a hiring manager, a peer or a mentor. Nothing is sent to LinkedIn and no invitation or message goes out from here." Fields: "Full name" (1–200), "LinkedIn profile URL" (linkedin.com only; "Used to avoid duplicates."), "Company", "Job title", "Industry", "Location", "Status", "Where you met", "Last interaction", "Follow-up date", "Tags" (≤ 20), "Notes" (≤ 10,000). A duplicate URL → "{name} already has this LinkedIn URL in People."; a previously removed person with that URL is restored. Policy `IMPORT_LEAD` (default "Manual only"). Toasts "Person saved" / "Person updated". Audit `lead.created`, `lead.updated`, `lead.restored`.

**"Import people from a CSV"** — "Works with this app's export and LinkedIn's connections export (Settings → Data privacy → Get a copy of your data). Rows are de-duplicated by LinkedIn URL; invalid rows are reported and skipped. Importing never contacts anyone." Recognised columns: Name (or First name + Last name), LinkedIn URL, Company, Job title, Industry, Location, Source, Status, Tags, Notes, Follow-up, Last interaction. Max **2 MB / 2,000 rows**. Date order Month/Day/Year or Day/Month/Year. **"Validate"** is a dry run ("Validation result — nothing has been saved yet": will create, will restore, skipped, errors); **"Import {n} people"** → "Imported N people, restored M." Audit `lead.csv_imported`.

**"Tags"** — create (≤ 40 characters, 12 colours, up to 200 tags), rename, recolour, delete ("Delete the tag "X"? It is removed from N people; they stay in your list.").

#### 7.3.2 "Find people from your posts"

"Paste who liked or commented on one of your posts: you see who fits the people you want to reach, which comments still need your reply, and you save the ones worth keeping with one click." with 30-day counts. Alert "Where this data comes from": "LinkedIn does not let this app read who engaged with your posts. Paste what you see on LinkedIn. The optional Apify import is third-party data, not the official LinkedIn API, and it is off until you turn it on."

Tabs:
- **"Who engaged"** — toggle "Likers & commenters list" / "Comment thread"; "Your post URL (optional)" ("Stored for reference only. Nothing is fetched from LinkedIn."); what unprefixed lines are (Likers, Commenters, Reposters, Mixed); "Your name as shown on LinkedIn" (thread mode); "Your post text (optional, improves the analysis)"; the pasted list or thread (≤ 100,000; LinkedIn UI noise such as "View profile", "• 2nd", "Like", "Reply" is ignored; up to 500 people). **"Save and review"** (no AI yet) → `/engagement/<id>` (§7.5). Audit `engagement.imported`. "Recent posts you checked" lists earlier imports.
- **"Threads you joined"** — "Did the author answer a comment you left on their post? Paste both: you get the right moment to follow up and a reply you post yourself." Fields: "Post author", "Author headline (optional)", "Post URL (optional)", "Post text (optional context)", "My comment", "When I commented", "My replies already under my comment" (0–20), "The author's reply (leave empty if none yet)", "When they replied", "Draft language", "The author deleted their reply". **"Check thread"**: the app computes the **stage** — CLOSED (reply deleted, or you already replied twice), DORMANT (over 72 h), WATCH (no reply, under 6 h: check back in 3 h), COLD (no reply, 6–24 h), HOT (respond within 90 minutes), WARM (within 2 hours), COOL (within 4 hours). Only for HOT, WARM or COOL with a reply, Claude drafts 1–3 options (prompt `thread-follow-up`). "Timing windows are heuristics from linkedin-skills/linkedin-thread-monitor (the skill author's observations), not LinkedIn data." Audit `engagement.thread_checked`.
- **"Apify (optional)"** — §7.6.

#### 7.3.3 Person page (`/engagement/people/[id]`)

Back link "All people"; name, status, title · company, "LinkedIn profile". Actions: **"Write connection note"**, status select ("Status updated"), **"Edit"**, remove.
- **"AI summary & suggested follow-ups"** — "Built only from this record: your notes, logged interactions and linked replies, messages and conversations. Suggestions are things you do yourself: nothing is sent." **"Summarize with AI"** / **"Refresh summary"** → prompt `lead-summary` (feature `LEAD_SUMMARY`, policy `GENERATE_ANALYTICS`): summary, relationship stage, a suggested status ("change it yourself if it fits"), up to 4 actions (reply to their comment, comment on their post, write a message yourself, schedule a follow-up, update status, add missing info, wait, close the loop) with timing and "Based on: …", and missing information. Audit `lead.ai_summary_generated`. Empty: "No summary yet. Add notes or log an interaction first: the AI only uses facts recorded here and never invents details."
- **"What you exchanged"** — tabs "Replies", "Messages", "Conversations" linked to this person.
- **"Details"** and **"Notes"**.
- **"Log an interaction"** — "Adds a dated line to the notes and updates “last interaction”." "What happened?" (≤ 2,000), "Date (default: today)" (not more than one day ahead). "The notes are full. Shorten older notes first." when notes would exceed 10,000. Audit `lead.interaction_logged`.

#### 7.3.4 Statuses and sources

- **Status** (`LeadStatus`, UI labels): New, Worth contacting, Contacted, Replied, In conversation, Opportunity, Not now. Changes are audited (`lead.status_changed`).
- **Source:** Added by you, CSV import, Replies, Messages, Engaged with your post, Content plan, Other.

#### 7.3.5 CSV export

`GET /api/leads/export` with the current filters (status, source, followUp, tag; also `q`): up to 5,000 rows, UTF-8 with BOM, file `leads-YYYY-MM-DD.csv`. Columns: "Full name", "LinkedIn URL", "Company", "Job title", "Industry", "Location", "Source", "Status", "Tags" ("; "-joined), "Notes", "Last interaction", "Follow-up", "Created", "AI summary". Cells starting with a formula character are prefixed with `'` (spreadsheet-injection protection). Audit `lead.exported`.

### 7.4 Messages (`/engagement/messages`)

Header "Messages" — "Paste your LinkedIn conversations to see which deserve a reply first, with replies in your voice. Need to reach someone new? Write a connection note. You send everything yourself." Notice: "LinkedIn's messaging API is restricted to approved partners — this works on conversations you paste or upload." / "The app never logs into LinkedIn, reads your inbox or sends a message. Paste conversations (or upload a .txt export), get them sorted, and send the replies yourself."

**Query parameters:** `tab=dm` (or `person=<id>`) opens the connection-note tab, otherwise "Sort my messages"; `batch=<id>`; `focus=<draft id>`.

#### 7.4.1 "Sort my messages"

"Sort your messages" — "Paste a few LinkedIn conversations. They are sorted into OPPORTUNITY, RECRUITER, PEER, ASK and SPAM, with a reply in your voice only where one is worth sending. You send every reply yourself."
- **"Paste or upload"**: "Conversations" (≤ 400,000; each conversation starts with `=== Name — Role`; lines `Name: text`, yours `Me: …`; optional `[2026-11-17 09:12]` timestamps) or **"Upload .txt"** (≤ 300 KB, plain text). At most **40** conversations per import.
- **"Message by message"**: "Their name", "Their role (optional)", message rows (sender "Them"/"Me", time, message ≤ 4,000; up to 80 rows).
- "Language for summaries and replies".
- **"Sort {n} conversation(s)"** → conversations are saved first (`ConversationImport`, status NEW, audit `inbox.imported`), then prompt `inbox-triage` (feature `INBOX_ASSISTANT`). For each: bucket, rank, why, summary, **sequence tells** (signs of an automated sequence), reply kind ("Full answer", "Ask the missing questions", "One-line decline", "Warm decline + the one answer", "Human reply"), a suggested reply (none for spam), a follow-up date (default OPPORTUNITY 3 days, RECRUITER 5, PEER 7), and an injection flag. Status → TRIAGED. If the AI part fails: "Conversations saved, but sorting failed: {error} Retry from the import below."

Batch view: "INBOX · N items", summary, **"Retry triage ({n} not triaged)"**, **"Archive all spam ({n})"**, a section per bucket with guidance (RECRUITER: "Reply if the role is real (ask comp band, level, in-office); one line if not."; ASK: "Do it if it is cheap and specific; otherwise decline in one warm sentence plus the one answer."; SPAM: "Archive, no reply. The tells show which script it came from.").

Conversation card: priority, name, role, bucket, "Follow up {date}", "Tries to instruct an AI", "Problem described: …", "Sequence tells:", the conversation, the editable suggested reply with **"Copy reply"** and **"Save edit"**; buttons **"Mark replied"** (refused for spam: "Spam gets no reply; archive it instead."), **"Archive"**, **"Reopen"**, **"Save to People"** (source "Messages"), and a trash icon (no confirmation). Audit `inbox.triaged`, `inbox.replied`, `inbox.archived`, `inbox.reopened`, `inbox.spam_archived`, `inbox.reply_edited`, `inbox.deleted`, `inbox.lead_created`.

#### 7.4.2 "Write connection note"

Notice "You send every message yourself" — "There is no supported API for member messages or connection invitations, so nothing here is sent for you. Policies: Send DM is Disabled, Send invitation is Disabled (both locked). Keep it under 20 invites a day: beyond that LinkedIn throttles the account."

"Write a connection note" — "The invite note (200 characters max), a first message and two follow-ups (+4 and +10 days), in your voice and never a pitch."

| Field | Rules |
|---|---|
| "From People (optional)" | fills Name, Role and Company from a saved person (also via `?person=`) |
| "Name", "Role", "Company" | ≤ 120 / 200 / 200 |
| "The specific reason to reach out now" | ≤ 1,500; a live warning when it is missing or generic, then "the drafts use a {{specific reason}} placeholder: nothing is invented" |
| "What you want (honest, internal)" | ≤ 1,500 |
| "Purpose" | Networking (default), Job, Referral, Other |
| "Language" | four languages |

**"Write connection note"** → prompt `dm-writer` (feature `DM_ASSISTANT`): invite note, first message, follow-up 1 and 2. An invite note over 200 characters is re-asked once with `dm-invite-shorten`, then trimmed with a note. Calendar links are removed from the first message. Toast "Connection note ready ({n}/200 characters), with a first message and two follow-ups. Copy it and send it on LinkedIn yourself."

Draft card: four fields, each with **"Copy"**, **"Save edit"** and a five-check panel — "Invite note" ("With the connection request. No ask.", n/200), "First message" ("A day after they accept. 2-4 sentences, no calendar link."), "Follow-up 1" ("+4 days, only if there is something new to add."), "Follow-up 2" ("+10 days: close the loop, then stop."). Footer **"I sent these myself"** (→ POSTED_MANUALLY) and **"Discard"**; "Sending is manual: nothing is sent from this app." Audit `message.drafted`, `message.edited`, `message.marked_sent`, `message.discarded`.

### 7.5 Engagement import (`/engagement/[id]`)

The review page of a "Who engaged" import (thread checks are not shown here). Title "Engagers on your post" or "Comment thread on your post"; **"Delete import"** ("Delete this import and its analysis? People you already saved are kept."). Apify imports carry the alert "Third-party data (Apify), not official LinkedIn API".

- **"Fit with who you want to reach"** — "Opportunity, peer, senior / mentor or other: judged only from each person's headline and comment against who you want to reach. No DMs or outreach lists are produced." Field "Who you want to reach" (defaults to the target audience in My voice or the profile; without one: "Describe your ICP first…"). **"Group N people by fit"** → prompt `engagement-analysis` (feature `ENGAGEMENT_ANALYSIS`, policy `GENERATE_ANALYTICS`; up to 300 people in batches of 75). Result: tiles Opportunity / Peer / Senior / mentor / Other with percentages, summary, "Comment themes", warnings. Audit `engagement.analysed`.
- **"Comments and replies"** (thread imports): counts and "Awaiting your reply" badges; "Reply on LinkedIn yourself; the Replies tab drafts replies for you."
- **"People (N)"** — ""Save to People" adds someone to your People list only when you click it. Nobody is messaged, invited or followed automatically." Table with fit, reason and suggested follow-up ("Reply to their comment", "Comment on their next post", "Worth saving to People", "No follow-up"); **"Save to People"** (source "Engaged with your post", tag by tier; audit `engagement.added_to_crm`) or "View person".

### 7.6 Apify (optional third-party data)

Shown on People → "Apify (optional)" and on `/integrations`. **Off by default**; it needs all three: the `APIFY_TOKEN` environment variable, a recorded **compliance review** (checkbox "I reviewed the data access, cost, privacy implications and compliance of using Apify for my own account." and notes of at least 20 characters), and the switch **"Enable Apify fetches"**. The card lists the actors and their cost ("about $0.25 for 50 engagers and $1.00 for 200"), and states "Nothing fetched is ever used to message, invite or follow anyone automatically."

**"Import engagement through Apify"** — "Third-party data, not the official LinkedIn API. Only for your own posts." Toggle likers & commenters / comment thread, "Your post URL" (https linkedin.com), "Max results" (default 50; max 200 engagers or 100 comments), estimated cost (about $5 per 1,000 results), required checkbox "This is my own post. I won't use this to build outreach lists from someone else's audience." **"Fetch via Apify"**: rate limit **10 per hour**, 150-second timeout, never retried; keeps only name, headline, profile URL and comment text; stored as an `EngagementImport` with source APIFY. Errors: "Apify rejected the token. Check APIFY_TOKEN.", "Apify reports insufficient credit for this run." Audit `engagement.fetched_third_party`, `integration.apify.*`.

### 7.7 Data

`CommentDraft` (status DRAFT → APPROVED → PUBLISHED, or POSTED_MANUALLY / DISCARDED), `ReplyDraft`, `ConversationImport` (NEW, TRIAGED, REPLIED, ARCHIVED), `MessageDraft`, `Lead`, `LeadTag`, `EngagementImport` (kinds ENGAGERS, COMMENT_THREAD, MY_COMMENTS; source MANUAL or APIFY), `Integration` (Apify), `Approval` (comment path), `AIUsage`.

---

## 8. Profile (`/profile`, `/profile/voice`, `/profile/facts`)

**Files:** `src/app/(app)/profile/*` (`layout.tsx`, `profile-tabs.tsx`, `page.tsx`, `profile-content.tsx`, `profile-workspace.tsx`, `actions.ts`, `voice/voice-editor.tsx`, `facts/career-facts.tsx`); `src/components/profile/*`; services `src/services/profile.ts`, `src/services/settings.ts` (voice and facts); agent `src/agents/profile-agent.ts`; prompts `src/prompts/profile-optimizer.ts`, `profile-pdf-reader.ts`, `voice-profile.ts`, `story-bank.ts`; rubric `src/lib/skills-data/linkedin-agent-skill/rubric.json`.

**Tabs:** "Analyze" (`/profile`), "My voice" (`/profile/voice`), "My career facts" (`/profile/facts`). Old addresses `/settings/voice` and `/settings/story-bank` redirect here.

**General rules:** AI calls use the policy `GENERATE_CONTENT`, the AI rate limit and the budget; no notification is created; LinkedIn has **no API to read or edit a full profile**, so the app works from a PDF export or pasted text and gives copy-ready text.

### 8.1 `/profile` — "Analyze my profile"

Header "Analyze my profile" — "Upload LinkedIn's PDF of your profile or paste its sections. You get an honest score out of 100, the keywords missing for the role you want, and copy-ready rewrites next to what you have now."

Query parameter `analysis=<id>` shows an earlier analysis (an invalid id falls back to the latest).

**Alert** "LinkedIn has no API to edit your profile" — "Nothing here changes your LinkedIn profile. You get copy-ready text: copy each suggestion and paste it on LinkedIn yourself. "Accept" only updates the copy stored in this app."

#### 8.1.1 "Your profile as it is now"

When collapsed: "{filled} of 15 sections filled[ · unsaved changes]." and **"Update my profile text"**. It starts open when there is no analysis. Toggle **"LinkedIn PDF"** / **"Paste sections"**.

**LinkedIn PDF import:** steps "On LinkedIn, open your own profile." → "Click Resources (or More), then Save to PDF." → "Upload that file here. Claude copies your headline, About, experience and skills into the form below; nothing is rewritten yet." Button **"Upload LinkedIn PDF"** ("Uploading…", "Reading your PDF…"); note "The file is deleted as soon as it has been read."
- PDF only, up to **24 MB** ("Upload the PDF that LinkedIn's Save to PDF gives you." / "PDFs up to 24 MB can be read.").
- The file is uploaded to `/api/assets` (kind DOCUMENT, title "LinkedIn profile export", upload limits of chapter 30), then `readProfilePdf`: prompt `profile-pdf-reader` (feature `PROFILE_OPTIMIZER`, effort low) with the PDF attached and treated as untrusted ("Copy, never write…"; a missing section is null). It extracts headline, About, current role, experience, skills, contact info and profile URL. Not a LinkedIn export → "This PDF does not look like LinkedIn's profile export. On your LinkedIn profile, open More (or Resources), choose Save to PDF, then upload that file."; nothing readable → "No profile section could be read from this PDF. Paste your sections instead." Audit `profile.pdf_read`. **The file is always deleted afterwards** (data and record).
- The sections only **fill the form** (unsaved). Toast "Read N section(s) from your PDF. Check them, then analyze." A box explains: "LinkedIn's PDF has no banner, photo, Featured, recommendations or activity. Describe them in the sections below for a complete score (optional)."

**Paste sections** — 15 fields in five groups:

| Group | Field | Help text | Limit |
|---|---|---|---|
| Top card ("What people see in the first four seconds.") | Headline | "Exactly as it appears under your name." | counter /220, max 400 |
| | Profile URL | "Optional. Used only to check for a custom URL; never fetched." | 300 |
| | Banner | "Describe it: default blue gradient, a stock skyline, or what it says." | 1,000 |
| | Photo | "Describe it: how recent, how much of the frame your face fills, background." | 1,000 |
| About ("Paste the whole section; the first two lines matter most.") | About | "Everything after line 2 hides behind "see more" on mobile." | counter /2,600, max 4,000 |
| Experience ("Your current role and the last two previous roles.") | Current role | "Title, company, dates and the description as written." | 5,000 |
| | Previous experience | "The last two roles in full; older ones can be one line each." | 15,000 |
| Featured, skills and proof | Featured | "What is pinned now (or "empty")." | 4,000 |
| | Skills | "Your listed skills, top three first." | 4,000 |
| | Recommendations | "How many, how recent, and what they say." | 10,000 |
| | Recent activity | "When you last posted or commented, and how often." | 3,000 |
| | Contact info | "Custom URL, email or booking link, other handles." | 1,000 |
| Positioning and goals | Positioning | "What you want to be known for, in your words." | 1,000 |
| | Target audience | "Who should message you after reading the profile." | 1,000 |
| | Goal | "Clients, job seeking or authority, plus anything specific." | 2,000 |

**Target role line:** "Missing keywords are checked for {roles} (target roles from your CV in Jobs)." or "No target role yet: keywords are checked for the role your profile points at. Add your CV in Jobs to choose the roles you want." (the roles are the saved Jobs targets, `CareerProfile.targetRoles`, first 5).

**Sticky bar:** **"Analyze My Profile"** (disabled without Claude, without a headline or About, or while busy), a language select, **"Save without analyzing"** (with unsaved changes). Hints: "Add ANTHROPIC_API_KEY to analyze with Claude.", "Upload your PDF or paste at least your headline and About.", "Scoring 12 items, writing the rewrites and re-scoring: up to a minute.", "Your changes are saved first."

- **Save** → `saveProfile`: trims fields; per-field limits ("{field} is too long (n characters, limit m)."); the URL must start with https ("The profile URL must start with https://"). Stored in `UserProfile`. Audit `profile.saved` (changed field names). Toast "Profile text saved (in this app only)."
- **Analyze My Profile** saves first, then `optimizeProfile`: needs a headline **or** an About (message: "Paste and save at least your headline and about section before scoring."); all fields together ≤ 40,000 characters; prompt `profile-optimizer` (version 1.1.0, feature `PROFILE_OPTIMIZER`, effort medium) with each section (or "NOT PROVIDED"), the goals, the target roles and the voice context. Honesty rules in the prompt: "Most first-pass profiles land in the 30s and 40s"; "Only score what you were shown… Never infer content from a URL, a name or a job title"; outcomes use the owner's numbers or a placeholder such as `{{% reduction}}`; "If the rewrite gets to 88, say 88, not 98". A `ProfileAnalysis` is saved (input, score, breakdown, rewrites, re-score, summary, AI metadata). Audit `profile.analyzed`. Toast "Scored {score}/100. Honest estimate after the rewrites: {rescore}/100[, N keyword(s) missing]." and the page shows `/profile?analysis=<id>`.

#### 8.1.2 Scoring rules (the 12-part rubric)

| Item | Points | Full marks when… | Scored from |
|---|---|---|---|
| Headline | 12 | it states who you help and what changes for them, carries one proof, is not the job title, uses the 220 characters | headline |
| About — first two lines | 10 | they name the reader's problem; no "passionate about", no third-person bio, no opening with your name | about |
| About — body | 10 | written to one person in second person: their problem, what you do, one number as proof, what to do next; under 1,400 characters | about |
| Featured | 8 | three items: best post, a proof asset, the way to contact you | featured |
| Banner | 6 | one line of positioning and one way to reach you; not the default gradient | banner |
| Photo | 6 | face about 60 % of the frame, eyes visible, last two years, calm background | photo |
| Current role | 10 | one line of scope, then 2–3 outcome bullets with numbers | current role |
| Experience depth | 8 | last two roles detailed, older than ten years one line each | experience |
| Skills | 6 | top three are the three you want to be hired for, endorsed | skills |
| Recommendations | 8 | at least three in the last two years, each naming an outcome | recommendations |
| Activity | 10 | posted or commented in the last seven days | activity |
| Contact | 6 | custom URL, working e-mail or booking link, same handle as other platforms | contact, profile URL |

- Claude gives the per-item marks; **the app** clamps each to its points, **forces items with no source text to 0** ("Not provided, so it scores 0 until you paste or describe it.") and computes the total.
- **Fix order:** by points lost.
- **Honest re-score:** for rewritable items Claude's estimate (never below the current mark); banner, photo, recommendations, activity and contact **cannot be improved by a rewrite** and keep their score with a fixed reason. Computed in the same call (re-run "Analyze My Profile" to re-score).
- **Keywords:** Claude's present and missing keywords for the target role are **checked against the actual text** (whole words, case-insensitive): a "missing" keyword that is present moves to "present", a "present" keyword not found is dropped; up to 12 missing.

#### 8.1.3 Results

- **"Profile score"** — "Scored {date} against the 12-part, 100-point rubric. The total is computed by the app from Claude's per-item marks." "Now" {score}/100 and "Honest estimate after the rewrites" {rescore}/100 (+delta); a note for items not provided; rows in fix order with "-N pts", "score/points" (green, amber, red, grey) and "Full marks: …".
- **"Keywords recruiters search for"** — "Target role: {role} (from your CV in Jobs)." or "(read from your profile)…"; "Missing from your profile (N)" with **Copy**, or "No obvious gap for this role."; "Add one only if it is true for you, in your headline, About or Skills. Each one was checked against the text you gave: none of them appears in it."; "Already on your profile (N)".
- **"Current vs suggested, in fix-first order"** — "Ordered by points lost. Each suggestion is humanized and copy-ready: copy it, then paste it into LinkedIn yourself, one section at a time. Accepting a version only updates the copy stored here, so the next analysis reflects it." Eight cards (Headline, About, Featured, Current role, Experience, Banner, Skills, "Positioning and audience"), each with **"Now on your profile"** and **"Suggested"** and **Copy** buttons:
  - Headline: 3 options to choose from, with "{chars}/220" and automatic checks (over 220, under 60, starts with "Helping…", filler words, all caps, contains a placeholder).
  - About: "First two lines (before “see more”)" (amber over 275 characters), "Body (second person)" ("n/1,400"), checks (more than 2 lines, filler, opens with your first name or a greeting, ends with "Let's connect!", no "you"), **"Copy the full about"**, and a five-check panel.
  - Featured: three slots "Best post", "Proof", "Contact".
  - Current role, Previous roles, Banner text (with guidance for a 1584×396 image), Skills ("Pin these three:"; nothing you listed is dropped), Positioning statement, Target audience and personal-brand pillars.
  - Every suggestion passes through the deterministic humanizer. "Contains {{placeholders}}: replace them with true numbers before pasting. Nothing was invented."
  - **Before / after** (per section): "Click a change to reject it. Accepting saves the result to your stored profile in this app only; paste it on LinkedIn yourself." with "Accept all", "Reject all" and **"Accept into my stored profile"** → `acceptProfileSection` (headline ≤ 220: "That headline is n characters; LinkedIn allows 220. Trim it first."; About ≤ 2,600). Audit `profile.section_accepted`. Toast "Saved to your stored profile. LinkedIn is unchanged: paste it there yourself."
- **"Honest re-score: {before} → {total}/100"** — "Estimated if you paste the rewrites. Recommendations, a real banner image, your photo, posting activity and contact details cannot be created by a rewrite, so they keep their current score." Lists "What the rewrites change" and "What the remaining N points need"; a **"Recommendation request (send it yourself)"** template with Copy when recommendations are short; "Facts only you can supply".
- **"Earlier analyses (N)"**: the last 30 analyses with date, score, estimate and change versus the previous one; each opens `/profile?analysis=<id>`.
- An old-format analysis shows "Rewrites unavailable" — "This analysis was stored in an older format. Analyze your profile again for copy-ready rewrites."

### 8.2 `/profile/voice` — "My voice"

Header "My voice" — "Every AI writer (posts, comments, replies, messages) reads this. Paste three of your own posts and Claude writes your voice profile, then edit it freely." In the code the voice context is also used by Jobs matching and documents, the Profile Optimizer, the planner, carousels and engagement analysis (§28.5).

**"Build from your own posts"** — "Paste at least three LinkedIn posts you wrote yourself (the ones that sound most like you). Claude infers your voice — it never invents biography or numbers."
- "Your post 1…N" (3 boxes, up to 8 with **"Add another post"**, ≤ 6,000 each).
- Answers: "What you do, in one sentence", "Who you write for", "Professional background", "Personal branding objectives", "Language preferences" (e.g. "English, French, Moroccan Darija").
- **"Write my voice.md from these"** / **"Regenerate voice.md"** (needs Claude and 3 non-empty posts) → `generateVoiceProfile`: "Paste at least three of your own LinkedIn posts (the original guide requires three)."; prompt `voice-profile` (feature `VOICE_PROFILE`, effort medium): "Infer only from the samples and the owner's answers. Do not invent biography, clients, numbers or positions. Leave unknown fields as "(fill in)" and list them in gaps." It writes voice.md, tone, sentence length, words used and avoided, positions, emoji, contractions and swearing; replaces the stored samples; increments the version. Audit `voice.generated`. Toast "voice.md generated (version N). Review it below."
- Alert **"What your samples don't reveal"** lists the gaps.

**"voice.md · version N"** — "Compatible with the original Claude Code path `~/.claude/linkedin/voice.md` — download it to use the same profile with the installed skills. The app itself reads the copy stored in the database."
- The voice.md text (≤ 20,000; starts from a template when no voice exists) and fields: "Preferred tone", "Sentence length", "Words you actually use", "Words to avoid", "Emoji", "Contractions", "Target audience", "What you do or offer", "Professional background", "Branding objectives", "Language preferences", "Off limits" ("topics, clients or claims never to mention"), "Positions you hold (one per line)", "Proof you can use publicly (one per line)" ("Real numbers and outcomes. If empty, drafts come back with {{your number}}.").
- **"Save voice profile"** (version +1 on every save; audit `voice.updated`; "Voice profile saved.") and **"Download voice.md"** (browser download).
- Stored in `VoiceProfile` and `VoiceSample`.

### 8.3 `/profile/facts` — "My career facts" (story bank)

Header "My career facts" — "Real roles, results, turning points, setbacks and opinions, in your own words. The AI writers may use these facts as they are; nothing is invented when this list is empty."

**Kinds:** Role ("What you do and have done"), Receipt ("A real result with a real number"), Turning point ("What changed your mind, and what it cost"), Scar ("Something that went wrong"), Position ("A view your peers disagree with").

- **List** grouped by kind; each fact with title, body, numbers and a trash button "Delete this fact" (**no confirmation**, soft delete, not audited, "Career fact removed."). There is no edit screen. Empty: "No career facts yet" — "Add them by hand or answer a short interview. Writers ask for missing facts instead of inventing them."
- **"Interview me"** — "One question at a time. Soft answers get pressed once (by how much? which month?). Say "I'd rather not say" to put a topic off limits." **"Start interview"** / **"Next question"** → prompt `story-interview-question` (feature `STORY_INTERVIEW`): exactly one question, never re-asking what is already in the bank, avoiding off-limits topics. Answer box ("Answer in your own words…"), **"Save answer"** / **"Skip"** → prompt `story-interview-capture`: "Use ONLY what the owner said… Never fill a gap with a plausible detail"; saves each extracted fact (audit `story.created`); a refused topic is added to the voice profile's "Off limits"; a soft answer gets one follow-up ("Pressing once for a usable specific."). Toast "Saved N career fact(s)." or "Noted." The transcript is lost on reload.
- **"Add manually"**: "Type" (default Receipt), "Short title" (≤ 200), "What happened, in your words" (≤ 4,000), "Numbers (exactly as true), optional" (≤ 500). **"Save fact"** (audit `story.created`, "Career fact saved.").
- Footer: "Your career facts are used by the post writer, the repurposer and daily generation (least-used first)." In the code, up to **12** facts go into every writer's voice context (§28.5), including Jobs and Profile; the "used" counter is never incremented, so in practice the most recently updated facts come first.

### 8.4 Data and audit

- Models: `UserProfile` (the 15 sections), `ProfileAnalysis`, `VoiceProfile`, `VoiceSample`, `StoryBankEntry`, `CareerProfile` (target roles, read), `PostAsset` (temporary PDF).
- Audit: `profile.pdf_read`, `profile.saved`, `profile.analyzed`, `profile.section_accepted`, `asset.uploaded`, `voice.generated`, `voice.updated`, `story.created`. Not audited: fact deletion, PDF disposal.

---

## 9. Settings (`/settings`, `/integrations`, `/settings/policies`, `/settings/system`)

**Files:** `src/app/(app)/settings/*` (`layout.tsx`, `settings-nav.tsx`, `page.tsx`, `general-forms.tsx`, `actions.ts`, `policies/*`, `system/page.tsx`, `advocacy/*`); `src/app/(app)/integrations/*`; services `src/services/settings.ts`, `policies.ts`, `integrations.ts`, `sandbox-test.ts`, `linkedin-connection.ts`.

**Settings tabs** (`settings-nav.tsx`): "General" (`/settings`), "API keys" (`/settings/keys`, see §9.6 and `docs/API_KEYS.md`), "LinkedIn connection" (`/integrations`), "AI agents (MCP)" (`/settings/agents`) and "Users" (`/settings/users`) — these two belong to the work documented separately —, "Advanced: policies" (`/settings/policies`), "Advanced: system & audit" (`/settings/system`). The `/integrations` page is outside the settings layout, so the tabs are not shown there. The footer entry "Settings" also lights up on `/analytics` and `/automations`.

### 9.1 General (`/settings`)

Header "Settings" — "Preferences, AI model and budget, publishing behaviour and your account."

**"Preferences"** card — "Language and time zone for your posts, and a monthly limit on AI spending."

| Field | Default | What it does |
|---|---|---|
| "Timezone" (all IANA zones) | UTC | "Plans and schedules use this timezone (your audience's timezone if different)." Used by daily posts, the planner, the calendar and the content audit. Invalid → "Unknown timezone." |
| "Default content language" | English | Default language of Generate, Jobs documents, Profile analysis, Engagement drafts |
| "Default tone" (e.g. "Direct") | — | Sent to writers in the voice context (≤ 80) |
| "Your LinkedIn handle (shown on images)" ("@yourname") | — | Printed on template images and carousel slides (≤ 80) |
| "Monthly AI budget (USD)" ("No limit") | none | "AI calls stop when the estimated monthly cost reaches this amount." (0–100,000; §28.3) |

**"Advanced (technical)"** (collapsed):

| Field | Default | What it does |
|---|---|---|
| "Claude model" | "Use ANTHROPIC_MODEL ({model})" | Options Claude Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2 with prices. "Default is Claude Opus 5.5. Cheaper models are your decision; quality may differ." Stored, **but not read by any AI call** (chapter 37). |
| "Default effort" | medium | low, medium, high, xhigh, max. Stored, **not used** (each prompt has its own effort). |
| "Max publications per day" | 5 | 1–20; the daily publishing cap (§22.6) |
| "Publishing API" | "Posts API (/rest/posts) — recommended" | or "Legacy ugcPosts API (text only)" |
| UGC fallback switch | on | "If the Posts API denies a text post (403), retry once through the ugcPosts API documented for Share on LinkedIn. A 403 means nothing was created, so this cannot double-post." |

**"Save preferences"** → `updateSettings`. Toast "Settings saved." Audit `settings.updated` (names of changed fields).

Side panel: name, e-mail, "Role: owner · single-owner workspace", and **"Change password"** ("Current password", "New password (12+ characters)", "Confirm new password", **"Update password"**; §3.3).

Daily posts, topics, posting time and Auto Publish are set on the Content page (§5.7, §5.8), not here.

### 9.2 LinkedIn connection (`/integrations`)

Header "LinkedIn connection" — "Connect your personal LinkedIn profile (official LinkedIn sign-in). Connecting never posts anything. Secrets are never displayed."

**Result banners** after the OAuth round trip (`?linkedin=`): `connected` "LinkedIn connected" / "Your tokens are stored encrypted. Nothing has been posted."; `confirm_ownership` "One more step: confirm this is your personal profile" / "Publishing stays disabled until you confirm the authorized LinkedIn member below is you."; `cancelled` "Connection cancelled" / "You declined on LinkedIn. Nothing was stored."; `error` "LinkedIn connection failed" with the message; `confirmation_required` "Confirmation required" / "Use the Connect button and confirm the dialog."

**"LinkedIn — personal profile"** card — "Official OAuth 2.0 authorization code flow · products: Share on LinkedIn + Sign In with LinkedIn using OpenID Connect."
- Configuration problems, when any ("Configuration needed in .env.local": missing client id, secret, redirect URI or encryption key).
- When connected: photo, name, e-mail, member URN, "Authorization expires {date} ({n} days)", last health check. Otherwise "No LinkedIn account connected."
- **"Is this your personal LinkedIn profile?"** — "The app never assumes the authorized member is the owner. Confirm only if the identity above is yours." → **"Yes, this is my personal profile"** ("Ownership confirmed — publishing can be used after approvals.").
- "Granted scopes": openid, profile, email, w_member_social, w_member_social_feed (✓ or ✗), with "w_member_social_feed (Community Management API) is not granted, so comments and replies are drafted for you to post manually."
- Issues (§21.4); the **redirect URL to register** in the LinkedIn Developer Portal with **"Copy redirect URL"**; the API-version message.
- **"Connect LinkedIn"** / **"Reconnect"** → dialog "Connect your personal LinkedIn profile?" / "Renew the LinkedIn authorization?" — "You will be redirected to LinkedIn to approve access for your developer app. Nothing is posted by connecting." It lists the exact permissions requested and warns: "Sign in with the LinkedIn account you want to publish as (your personal profile, not your Company Page). Tokens last 60 days; you will be reminded to reconnect." **"Continue to LinkedIn"** (§21.3).
- **"Check connection"** → live token introspection ("Token status: {detail}").
- **"Disconnect"** → "Disconnect LinkedIn?" — "Tokens are deleted from this app and scheduled publications are cancelled. LinkedIn documents no revocation endpoint: to fully revoke access, also remove the app in LinkedIn → Settings & Privacy → Data privacy → Permitted services." ("Disconnected. Tokens deleted from this app."; §21.5).

**"Verify publishing (manual test)"** — "LinkedIn has no sandbox for members. This publishes one short connections-only test post on your profile, then lets you delete it. Only when you click and confirm."
- **"Publish a test post…"** (needs `canPublish`) → type **PUBLISH TEST POST** to confirm → a **connections-only** post "Test post from my LinkedIn assistant (connections only). It will be deleted in a moment." through the configured API (with the UGC fallback). Rate limit **3 per 24 hours**. Not subject to the approval flow or the `PUBLISH_POST` policy. Audit `sandbox.test_post_published` / `sandbox.test_post_failed`.
- "Last test ({api} API, {date}): open on LinkedIn" and **"Delete the test post"** (deletes it on LinkedIn; audit `sandbox.test_post_deleted`).

**"Technical services (AI, images, job search, background jobs, storage) — for troubleshooting"** (collapsed): status cards for "OpenAI GPT Image (optional)", "JSearch (job discovery) (optional)", "Anthropic Claude API" (with **"Check API key"**, which only retrieves the model information, no tokens generated; audit `integration.checked`), "Trigger.dev (background jobs) (optional)", "Object storage (S3-compatible) (optional)" ("Not configured — files are stored locally in development and in the database (≤4 MB) in production."), "Publora (optional third-party publisher)" ("Kept disabled to avoid a second, unofficial publishing path."), and the **Apify** card (§7.6). Provider keys come only from environment variables; the page only says configured or missing.

### 9.3 Advanced: policies (`/settings/policies`)

Header "Automation policies" — "What may happen automatically, what needs your approval, and what is disabled. External actions always require an approved content version; DMs, invitations and likes are never automated."

Table "Action" (with an "External action" badge), "What it means" (description and locked reason) and "Behaviour": a select of the allowed modes ("Automatic", "Approval required", "Manual only", "Disabled") or a lock icon for single-mode policies. Changing a mode → `setPolicyMode` ("Policy updated."; refused modes: "Mode X is not allowed for …" or the locked reason). Audit `policy.updated`. The full matrix is in chapter 26. The Auto Publish switch on Content changes the "Publish post" row.

### 9.4 Advanced: system & audit (`/settings/system`)

Header "System & audit" — "Configuration status (never the values), AI spend and the immutable audit trail."
- **"Configuration"** — "Read from the server environment (.env.local locally, hosting provider settings in production)…" Every variable of chapter 33 grouped, with a mark: configured, "(default: …)", "= value" (non-secret only), "(configured)" (secret), "(invalid: …)", "(required, missing)" or "(optional, not set)".
- **"AI usage this month"** — "Estimated from the token counts returned by the API and the cached price table. Verify billing in the Anthropic Console." Calls, input tokens (and from cache), output tokens, estimated cost, and a per-feature breakdown "{calls} · ${cost}".
- **"Audit trail"** — "Append-only at the database level (updates and deletes are rejected). Latest 100 events." Columns When / Actor / Action / Entity.

### 9.6 API keys & apps (`/settings/keys`)

Added 2026-11-24 so nobody needs the server's environment file. One card per provider: Claude, LinkedIn app, Google (Gmail), OpenAI images, JSearch and Apify. Each card shows:

- the status ("Ready", "Not set up" or "Optional") and where the key in use comes from (your own, shared by your admin, or the server);
- for LinkedIn and Google, the redirect URL to register, with a copy button;
- a scope switch, "For everyone" or "Just for me", for owners and admins only (members save personal keys);
- one input per field: write-only, with a hint of the last 4 characters;
- "Save for everyone" or "Save for me", "Remove" (with a confirmation dialog), "Check the key" (Claude, OpenAI and Apify: a free, read-only call), and "Get a key" with the steps.
- **"Make it private (only me)"**: shown to an owner or admin in the "For everyone" view when the provider has shared values.
  - It opens a confirmation dialog: "Make the {provider} key yours only? … The other accounts stop using it right away: for them, {what happens without it} They can add their own key here."
  - It runs `makePrivateAction` → `makeProviderPrivate`. Each shared value is decrypted and stored again, encrypted, as the actor's personal value, and the shared row is deleted.
  - A personal value the actor already has wins and is kept. A shared value that can't be decrypted is left untouched.
  - Audit `credential.made_private` with `{provider, moved, kept}`. Toast "Done: only you use these keys now." The card then switches to "Just for me".

Resolution order, security and code: `docs/API_KEYS.md`.

### 9.5 Team advocacy (`/settings/advocacy`) — hidden

Reachable only by typing the URL (removed from the UI by the redesign as out of scope). "Team advocacy (planning)" — "Plan an employee advocacy program: 14-day launch, operating model, cadence, KPIs and governance (linkedin-employee-advocacy). V1 manages only your own profile — multi-account publishing is disabled; the data model is ready for teams." Form "New plan" ("Advisory output only; nothing is posted for anyone."): "Organization", "Team size" (1–1,000), "Goal", "Current state", "Brand or compliance constraints" → **"Generate plan"** (prompt `employee-advocacy`, feature `EMPLOYEE_ADVOCACY`, policy `GENERATE_CONTENT`; saves an `AdvocacyPlan`; audit `advocacy.plan_generated`; "Plan generated."). Plans are listed (launch, cadence, governance, KPIs, anti-patterns, caveats); they cannot be edited or deleted.

---

## 10. Video guide (`/guide`)

**Files:** `src/app/(app)/guide/page.tsx`, `src/components/guide-video/*` (`guide-video.tsx`, `stage.tsx`, `page-scene.tsx`, `title-scenes.tsx`, `timeline.json`, `timeline.ts`, `anim.ts`).

Header "Video guide" — "Every section in about nine minutes: Content, Jobs, Engagement, Profile and Settings. French voice-over, Arabic or French subtitles. The video is rendered live by the app from its own screens, so there is no file to download."

**How it works.** There is no MP4: the player draws each frame in the browser (a 1920×1080 stage scaled to the page) from the app's own screens with demo data, following `timeline.json`. The narration audio of the current chapter is the clock; the next chapter's audio is pre-loaded. If the audio cannot play: "The narration could not be loaded: the guide plays silently, with subtitles." Voice: Kokoro TTS (ff_siwis, SIWIS corpus, CC BY 4.0).

**Chapters** (French title / Arabic title, about 8 min 57 s in total):

| # | Chapter | Approx. length |
|---|---|---|
| 1 | Votre assistant de carrière LinkedIn / مساعدك المهني على LinkedIn | 0:24 |
| 2 | Premiers pas / الخطوات الأولى | 0:55 |
| 3 | Content : de l'idée à la publication | 2:32 |
| 4 | Posts quotidiens et Auto Publish | 0:57 |
| 5 | Jobs : trouver le bon poste | 1:27 |
| 6 | Engagement : des brouillons que vous envoyez | 1:08 |
| 7 | Profile : un profil qui attire | 0:35 |
| 8 | Settings et interface | 0:33 |
| 9 | À retenir / للتذكير | 0:26 |

**Controls:**
- Poster with **"Play the guide"** (after the end: **"Watch again"**) and "{duration} · French voice-over · Arabic subtitles (switch to French or off with ⧉)".
- Progress bar ("Position in the guide") with chapter marks; Play/Pause; time "m:ss / m:ss"; current chapter title.
- **Subtitles**: "عربي" (default), "FR", "Off" — the choice is remembered in the browser (`guide-subtitles`).
- **Speed**: 1×, 1.25×, 1.5×. **Mute**. **Full screen**.
- **Keyboard** (when the player has focus): `Space` or `K` play/pause, `←`/`→` 5 seconds, `F` full screen, `M` mute, `C` cycle subtitles (Arabic → French → off).
- **"Chapters"** list (start time, French and Arabic titles) — click to jump.
- **Transcript** below the player, highlighting the current line; click a line to jump.
- **Deep link:** `/guide?t=95` opens the guide at 1:35.

No data is read or written; no AI, notification or audit.

---

## 11. Post editor (`/studio/posts/[id]`)

**Files:** `src/app/(app)/studio/posts/[id]/page.tsx`, `editor-content.tsx`, `post-editor.tsx`, `actions.ts`; components `src/components/app/diff-review.tsx`, `detector-panel.tsx`, `form-controls.tsx`; services `src/services/posts.ts`, `src/agents/content-agent.ts`; libraries `src/lib/humanizer/*`, `src/lib/content/hash.ts`.

**Purpose.** The full editor of one post: hooks, text, hashtags, details, preview, humanizer, quality audit, media and version history. Opened with "Edit" on a Content card or after "Write it myself". Page title "Edit post".

**States.** Loading: skeleton. A post that does not exist, belongs to someone else or was deleted (archived) shows the 404 page. Posts in PUBLISHING or PUBLISHED are **locked**: "This post is {status}" / "Published content is frozen. Duplicate it to write a new version."

**Data loaded** (`getPost`): the `Post` with its current version, every version, the last 20 approvals and publishing attempts, attached files, calendar slot and pending jobs; plus the LinkedIn connection status and whether Claude is configured.

### 11.1 Header

- Back link "← Content".
- Title; status badge; "v{n}"; origin (for example "Ai generated"); "#{first 10 characters of the content hash}" with the tooltip "SHA-256 of the publishable content (bound to approvals)".
- Badges "Awaiting approval" (a pending approval exists for the current version) or "Approved version".
- **"View on LinkedIn"** when the post was published.
- **"Approve"** (shown when the post is not locked and the current version has no pending or valid approval). Disabled with unsaved edits ("Save your changes first"), with placeholders ("Fill in the missing facts first") or without a version. Same server path as on Content (`approveNowAction`, §5.6.1).
- When an approval exists, a link replaces "Approve": "Publish or schedule" (or "Back to Content" when LinkedIn cannot publish) → `/content?filter=ready#post-<id>`; with a pending approval: "Approve in Content" → `/content?filter=review#post-<id>`.
- **"More"** menu: "Duplicate", "Export Markdown", "Export text", "Export JSON (with versions)", "Archive" (hidden when locked).
- The editor itself has **no** Publish/Schedule buttons: publishing happens from Content or `/publishing`.

**"Missing facts" alert** (red), whenever the text contains a `{{…}}` placeholder: "Missing facts" / "Replace {list} with real information before requesting approval. Nothing is invented on your behalf." It also lists Claude's questions for each placeholder ("`{{placeholder}}`: question") when the version was AI-generated.

### 11.2 "Content" card

Description: "Line 1 is the hook (survives truncation at ~140 chars on mobile). Save creates a new immutable version; any approval of an older version is invalidated."

- **"Hook options"**: the three AI hooks, each with "#{formula id} {formula name}", the hook text, why it works, and "in use" on the selected one. Clicking one replaces **line 1** of the text (not saved until "Save new version").
- **"Post text"**: max 3,000 characters, counter "n/3,000" (amber above 1,300, red above 3,000), RTL for Arabic/Darija.
- **"Hashtags (max 3)"**: placeholder "sales, proposals"; help "Added at the bottom only if not already in the text. Clickable on LinkedIn." Split on commas or spaces; a leading `#` is removed. The server keeps only the first 3 (silently) and refuses more than 10.
- **"Call to action"**: stored with the version as metadata; it is **not** added to the published text.
- "Suggested first comment (links in the body reduce reach): …" when Claude proposed one.
- Buttons: **"Save new version"** (disabled when nothing changed or locked), **"Discard changes"** (only with unsaved edits), **"Copy post"** (copies text + all hashtags; "Copied to clipboard").

**Save new version** → `saveVersionAction` → `createVersion` (source `MANUAL_EDIT`, note "Edited in the editor."). Toasts: "Saved version {n} — previous approval invalidated.", "Saved version {n}." or "No changes to save.".

### 11.3 "Details" card

"Working title" (1–200), "Post type" (11 types), "Language" (English / Français / العربية / الدارجة (Darija)), "Tone" (≤ 80), "Target audience" (≤ 200). "Save details" → `updatePostMeta`: updates the post only, **no new version and no approval change**. Audit `post.meta_updated`. Toast "Details updated." This card stays editable even on published posts.

### 11.4 "Preview" card

How the feed truncates before "see more": the first 210 characters, "… see more", then the rest; hashtags in blue.

### 11.5 Versioning rules (how editing invalidates an approval)

Implemented in `createVersion` (`src/services/posts.ts`), inside a transaction that locks the post row:

1. Refuses PUBLISHING/PUBLISHED posts: "This post is being published or already published; duplicate it to make changes."
2. Computes the **content hash** over the text (newlines normalised), the normalised hashtags, the post format and the ids of the attached files.
3. If the hash is unchanged and the source is a manual edit, nothing is written ("No changes to save."). Other sources (humanizer, restore, regeneration) always create a version.
4. Creates version N+1 and makes it current. The CTA, hooks and selected hook are carried over when not supplied; the AI metadata, humanizer, detector and audit reports are not.
5. If the post was PENDING_APPROVAL, APPROVED, SCHEDULED, REJECTED or FAILED, it goes back to **DRAFT** and its scheduled time is cleared. The quality and human scores are reset (a manual save clears both).
6. Every PENDING or APPROVED approval not bound to the new version becomes **INVALIDATED** ("Content changed (version N).", audit `approval.invalidated`), and every pending publish job is **cancelled** (audit `schedule.cancelled`).
7. The linked calendar slot goes back to DRAFTED. Audit `post.version_created`.

Because files and format are part of the hash, adding, replacing or removing an image or file, or changing the format, also creates a new version and invalidates the approval (`recordMediaChange`).

**Limits:** the text must not be empty ("Post content cannot be empty.") and must be at most 3,000 characters ("LinkedIn posts are limited to 3,000 characters (currently N)."). The hashtags are appended when publishing, after this check (chapter 37).

### 11.6 Side tab "Humanize"

"Strips invisible characters, typography and stock AI phrases (port of li-human), then scores five checks. Optional: Claude rewrites the flagged structures. You accept or reject each change."

- A "Current version" panel shows the five-check score of the current version when available.
- Switch **"Also rewrite flagged lines with Claude"** (disabled without Claude).
- **"Run humanizer"** (disabled when locked, without a version, or with unsaved edits: "Save your edits first.") → `proposeHumanizeAction` → `proposeHumanization`: policy `HUMANIZE_CONTENT`; runs the deterministic humanizer on the current version; if the Claude option is on **and** something was flagged (or the verdict is not "Pass"), calls the prompt `humanizer-rewrite` (feature `HUMANIZER`) with the voice context and re-runs the deterministic pass on Claude's output. **Nothing is saved.**
- **"Review changes"** card: "{n} artefacts removed{, m structural rewrites}. Click a change to toggle it." Each change starts accepted; "{a}/{t} changes accepted", "Accept all", "Reject all", click a change to toggle it. Lists "Structural tells flagged" ("{name} ({count}) — {fix}") and two panels "Before" and "After (all changes)". With no change: "No changes proposed — the draft is already clean."
- **"Apply accepted changes"** → `applyHumanized`: refuses if the post changed meanwhile ("The post changed while you were reviewing. Re-run the humanizer on the latest version."); saves a new version (source `HUMANIZER`, note "Humanizer: accepted {a}/{t} changes.") with the new human score. Toast "Humanized version {n} saved." Applying with every change rejected still creates a version (and invalidates an approval).

**The deterministic humanizer** (`src/lib/humanizer/humanize.ts`, data from `src/lib/skills-data/linkedin-agent-skill/slop.json`) protects URLs and e-mails, then runs three passes:
1. **Invisible characters**: deletes zero-width characters, soft hyphens, tag characters and other format characters; turns non-breaking and thin spaces into normal spaces. Bidi marks (U+061C, U+200E, U+200F) are kept for Arabic/Darija.
2. **Typography**: em dash → ", ", en dash → "-" or ", ", curly quotes → straight, "…" → "...", bullets and arrows → ASCII.
3. **Stock phrases**: 81 words and 32 phrases replaced or removed (for example "delve" → "look", "leverage" → "use"; "here's the thing", "let that sink in" deleted).

It **reports but never rewrites** 11 structural patterns ("not just…", "not only…", "isn't about…", "the result?", "here's what…", triads, emoji rockets, hashtag walls of 5+, "as an AI", "in summary", engagement bait) and uniform sentence length.

**The five-check detector** (`src/lib/humanizer/detect.ts`) scores 0–100 each: **Burstiness** (variation of sentence length), **Specificity** (numbers and names per 100 words), **Slop density** (stock phrases; English only), **Fingerprint** (invisible characters, em dashes, curly quotes, ellipses, hard spaces), **Voice** (contractions, pronouns, structural tells; English only). Overall = 60 % of the mean + 40 % of the lowest applicable check. Verdict: **Pass** when overall ≥ 70 and every check ≥ 55; **Review** when overall ≥ 50; otherwise **Flagged**. The **human score** stored on a post is the rounded overall. Disclaimer shown: "Local heuristics modelled on signals public AI detectors measure. Not GPTZero, Originality, Copyleaks, Winston or Turnitin; no external detector is called. A score never proves text is human-written or undetectable."

### 11.7 Side tab "Audit" (quality score)

"12-criteria writing-quality review of the current version. It does not predict reach or virality."

- **"Run audit"** / **"Re-run audit"** (disabled without Claude, with unsaved edits or without a version) → `auditAction` → `auditPost`: policy `AUDIT_CONTENT`; prompt `post-audit` (feature `POST_AUDIT`) on the text + hashtags, language, audience, type and voice context. The report is attached to the **same version** (no new version) and the post's **quality score** (`overallScore`, given by Claude) and human score are updated. Toast "Audit complete: {score}/100."
- Result: "Quality {n}/100", summary, the 12 criteria with "{score}/10" and a finding — Hook strength, Clarity, Readability, Relevance, Audience fit, Originality, Structure, Call to action, Tone, Unsubstantiated claims, Spam characteristics, Formatting quality (`src/lib/content/audit-criteria.ts`); "Unsubstantiated claims" ("“claim” — why it is risky"); "Suggestions" with severity high / medium / low; disclaimer "Writing-quality review only. It does not predict reach or virality and is not a LinkedIn algorithm score."
- Any new version starts without an audit; the tab is empty until it is re-run.

### 11.8 Side tab "Media"

- **"Post format"**: "Text only", "Image (JPG, PNG, GIF)", "Video (MP4, 75 KB–500 MB)", "Document / carousel (PDF, ≤100 MB)". Help: "Media posts use the LinkedIn Images/Videos/Documents APIs (person-owned uploads are documented; verify with a test post)." Changing it creates a new version ("Format updated.").
- **"Upload file"** (when the format is not Text) → `POST /api/assets` (multipart): signed-in and same-origin only; **60 uploads per hour**; the file type is detected from its **magic bytes**, not the declared type. Allowed: images JPEG/PNG/GIF up to 20 MB, video MP4 up to 500 MB, documents PDF up to 100 MB (errors 415 "Unsupported file type for {kind} (allowed: …)." and 413 "File too large (max N MB)."). Refused for published posts (409). Saves the file (chapter 30), audit `asset.uploaded`, new version. Toast "File attached (approval reset for the new version)."
- File list: the name links to `/api/assets/<id>` (owner only), size in MB, and a trash icon → "Remove this file?" / "A new version is created and any approval of the previous version is invalidated." → "Remove" (soft delete, audit `asset.removed`, new version, "File removed."). Empty: "No file attached yet."
- LinkedIn's own limits (checked when publishing, `src/lib/linkedin/media.ts`): images JPG/PNG/GIF up to 36,152,320 pixels; videos MP4 75 KB–500 MB (3 s to 30 min); documents under 100 MB.

### 11.9 Side tab "History"

- **"Versions"**: every version "v{n} · {source}" (Manual edit, Humanizer, Ai generation, Ai regeneration, Restore, Duplicate, Import) with date, note and an excerpt. **"Restore as new version"** on older versions (not when locked) → a new version (source `RESTORE`, note "Restored from version N"). Toast "Restored as version {n}."
- **"Approvals & publishing"**: each approval (status, "v{n} · date", invalidation reason, "Note: …") and each publishing attempt ("Publish: {status}", date, error, "Open" link). Empty: "No approval requested yet."

### 11.10 More menu actions

| Action | Effect | Toast |
|---|---|---|
| "Duplicate" | New post "{title} (copy)" with the same text, hashtags, CTA and hooks, format Text (files are not copied); origin Manual if the source was manual, else AI-assisted. Audit `post.created`. Opens the copy. | "Duplicated." |
| "Export Markdown" / "Export text" / "Export JSON (with versions)" | `GET /api/posts/<id>/export?format=md|txt|json` (owner only; any other format means md). md = "# title" + text + hashtags; txt = text + hashtags; json = post fields, current version (with hooks and content hash) and every version. Files are named after the title (60 characters). No audit entry. | download |
| "Archive" | Same as Delete on Content (no confirmation here). Then goes to `/studio`, which redirects to `/content`. | "Post archived." |

### 11.11 Rules summary for the editor

- Rate limits: AI calls 60/hour; uploads 60/hour. No limit on saving versions.
- Policies: `GENERATE_CONTENT` (regenerate), `HUMANIZE_CONTENT` (proposal), `AUDIT_CONTENT` (audit). Saving, approving and uploading by the owner are not policy-checked.
- Audit entries: `post.version_created`, `post.meta_updated`, `post.created`, `post.archived`, `asset.uploaded`, `asset.removed`, `approval.*`, `schedule.cancelled`. Humanizer proposals and audits are not audited (their AI cost is in `AIUsage`).
- Notifications: none.

---

## 12. Hook Extractor (`/studio/hooks`)

**Files:** `src/app/(app)/studio/hooks/*`; `src/services/hook-templates.ts`; `extractHook` in `src/agents/engagement-agent.ts`; prompt `src/prompts/hook-extractor.ts`; data `src/lib/skills-data/hooks.ts`.

**Purpose.** "Learn from a post I like" (link on Content): paste a post that worked, get which hook formula it uses, why it works, and a blank template to reuse with your own true story. Page title "Hook Extractor"; description "Reverse-engineer why a post's opening works: the matching hook formula, its structure, the tells not to copy, and a blank reusable template (linkedin-hook-extractor, mapped to li-post's 21 formulas)."

**Form "Extract a hook"** — "Paste a post that worked. You get which of the 21 hook formulas it uses (or the closest linkedin-skills family), why it works, and a blank template with {slots} for your own true story." Without Claude: "Claude is not configured" / "Add ANTHROPIC_API_KEY to .env.local to extract hooks."

| Field | Rules |
|---|---|
| "The post" | 40–6,000 characters; placeholder "Paste the full post text…"; help "Learn the structure, not the words: the template never carries the original's specifics." |
| "Source URL (optional)" | max 2,000; must be a linkedin.com post URL or empty ("Paste a linkedin.com post URL (…/posts/…-activity-…, /feed/update/urn:li:…) or leave it empty. Short lnkd.in links cannot be resolved without opening them.") |
| "Language of the analysis" | defaults to the Settings language |

**"Extract hook and template"** → `extractHookAction` → `extractHook`: policy `GENERATE_CONTENT`; the post is treated as **untrusted** text (prompt-injection safe, chapter 28.6); prompt `hook-extractor` (feature `HOOK_EXTRACTOR`, no voice context). The result names formula "#N" (one of the 21) or the closest of 20 "linkedin-skills" families (F1–F20), a confidence, a secondary formula, the hook lines, structure, closing pattern, devices, why it works, the template with `{slots}`, and cautions. The source post also gets a five-check audit. Saved as a `HookTemplate`; audit `hook_template.saved`. Toast "Saved to your swipe file: {ref} {name}." and the page opens with `?focus=<id>`.

**The 21 hook formulas** (`src/lib/skills-data/hooks.ts`): Contrarian Take, Number Reveal, Mistake Confession, Before / After, The List Promise, Insider Secret, The Callout, Question Trap, Story Cold Open, The Receipt, Myth Bust, The Comparison, Permission Slip, Pattern Interrupt, The Warning, Good vs Great, Time Anchor, The Unpopular Rule, Curiosity Gap, The Walk-Away, The Direct Value.

**Swipe file.** "Just extracted" (the focused template, open) and "Swipe file ({count})" (up to 100, newest first). Empty: "Your swipe file is empty" / "Extract the hook of a post that worked; its blank template is saved here for later." Each card: formula badge (or "No formula"), name, "confidence N%", "also {ref} (N%)", date and first line. Expanded: "Blank template", **"Copy template"**, **"Edit"** → "Save template" / "Cancel" (1–6,000 characters; audit `hook_template.edited`; "Template updated."), **"Use in Studio"** (links to `/studio?idea=…`, which redirects to `/content` and **loses the idea**, chapter 37), "Slots", "Why it works", "Structure", "Devices", "Do not copy these from the source", the source post and its five-check panel, and **"Delete"** → "Delete this template?" / "It is removed from your swipe file permanently." (hard delete, audit `hook_template.deleted`, "Removed from your swipe file.").

---

## 13. Calendar (`/calendar`)

**Files:** `src/app/(app)/calendar/*`; actions in `src/app/(app)/planner/actions.ts`; `src/services/planner.ts`.

**Purpose.** The "Calendar view" of Content: planned slots and posts by day. Title "Calendar" — "Drag slots between days to reschedule them (the local time is kept). Scheduled and published posts are locked here — reschedule them from Publishing."

**Query parameter:** `month=YYYY-MM` (default: the current month in the Settings time zone).

**What is shown:**
- Header: previous/next month links (Month view) or previous/next week (Week view, client-side only), the month or "Week of YYYY-MM-DD", "({timezone})", toggle "Month" / "Week".
- A Monday-first grid (42 days in Month view). Each day has a hover "+" button ("Add slot on {date}").
- **Entries:** calendar **slots** (`ContentCalendarItem`, from the planner or added here) and **posts** that are scheduled or published in the window without a slot. Each shows "{HH:MM} {type or POST}" and the angle or title, with a coloured border by type: PROOF emerald, OPINION violet, TEACH sky, STORY amber, OFFER rose, ENGAGE slate, posts LinkedIn blue. A lock marks scheduled/published items. Legend at the bottom. No empty state (blank days).

**Interactions:**
- **Drag and drop** a slot to another day (the local time is kept) → `moveSlotAction` → `updateCalendarItem` ("Moved."). Locked items (post SCHEDULED, PUBLISHING or PUBLISHED) cannot be moved ("This slot's post is already scheduled or published. Reschedule it from Publishing."). Audit `calendar.item_moved`.
- **Click an entry** or **"+"** → side sheet "Edit slot" / "Post" / "New slot" ("Times are {timezone}." or, when locked, "This post is scheduled or published; manage it from Publishing."). Fields: "Date", "Time", "Type" (PROOF, OPINION, TEACH, STORY, OFFER, ENGAGE), "Angle" (1–600), "Theme" (≤ 200), "Hook formula" ("Any" or one of the 21), "Call to action" (≤ 300, existing slots). "Open post" when the slot has a post; badge "From a content plan".
- **"Save"** → create ("Slot added.", audit `calendar.item_created`) or update ("Slot updated.", audit `calendar.item_updated` or `calendar.item_moved`).
- **"Draft post"** (slot without a post, needs Claude) → `draftCalendarItem` → `generatePostDraft` (prompt `post-writer`) with the angle, theme and the plan's context; the post is linked to the slot (slot → DRAFTED). It does not request approval. Toast "Draft written." Language: the plan's language, else **English** (the Settings language is not used here).
- **"Delete"** (slot without a post, no confirmation) → hard delete, audit `calendar.item_deleted`, "Slot removed."

**Note:** a slot keeps its own time; scheduling its post at another time on Content does not move the slot (chapter 37).

---

## 14. Content Planner (`/planner`)

**Files:** `src/app/(app)/planner/*`; `src/services/planner.ts`; prompts `src/prompts/content-planner.ts`, `content-ideas` in `src/prompts/post-writer.ts`.

**Purpose.** "Plan my week" (link on Content). Title "Content Planner" — "The weekly control room (li-plan): what to post, which angle and hook, and who to engage with. Posting times come from your settings or the documented li-plan default — never invented." Query parameter `plan=<id>` (default: the newest plan).

### 14.1 "Plan the week (or month)"

"Four posts a week beats seven. Mix Proof, Opinion, Teach, Story and Offer — never two of the same type back to back."

| Field | Default | Rules |
|---|---|---|
| "Period" | "Week (7 days)" | or "Month (4 weeks)" |
| "Start date ({timezone})" | today | YYYY-MM-DD |
| "Posts per week" | 4 | 1–7 |
| "Language" | Settings language | four languages |
| "What you sell, and to whom" | My voice → "What you do or offer" | ≤ 1,000 |
| "3–4 themes you want to be known for" | the first 4 voice positions | comma-separated, ≤ 10 |
| "What actually happened this week" | — | ≤ 8,000; "A client call, a number, a mistake, something you built, an argument you had. This is where posts come from." |
| "People or companies worth being visible to (one per line)" | — | ≤ 30; "The engagement list (5 reach / 3 peers / 2 buyers) is chosen only from these names — never invented." |
| "Preferred posting time (optional)" | — | "Empty = li-plan default (Tue–Thu ~8:00 audience-local). The hook matters more than the hour." |

**"Generate plan"** → `generatePlan`: policy **`GENERATE_PLAN`**; prompt `content-planner` (feature `CONTENT_PLANNER`, effort medium) with the voice context and the themes used in the last 14 days. Claude returns a summary, up to 24 slots (day, type PROOF/OPINION/TEACH/STORY/OFFER, theme, angle, hook formula, format, post type, audience, CTA idea), engagement targets (reach, peers, buyers — only from the names given) and warnings. **Times are set by the code, not by Claude:** the preferred time for every slot, or the li-plan default (Tue–Thu 08:00, Mon 14:00, Fri 08:30, weekend 16:00). A non-story post on a weekend gets a warning. Saves a `ContentPlan` ("Week of …" / "Month of …") and its `ContentCalendarItem` slots. Audit `plan.generated`. Toast "Plan created with {n} slots."

### 14.2 "Idea bank"

"Specific angles, not topics." Number of ideas (1–20, default 7), optional "what happened recently" (≤ 4,000), **"Generate ideas"** → prompt `content-ideas` (feature `CONTENT_PLANNER`, policy `GENERATE_CONTENT`) → `ContentIdea` rows (status NEW). Toast "{n} ideas added." Each idea: **"Write"** (links to `/studio?idea=…`, which redirects to Content and **loses the idea**) and **"Discard"**. Empty: "No open ideas." The idea bank is one of the sources of "Generate post" with an empty idea and of daily posts (§5.5.1).

### 14.3 Plan view

Plan pills "{title} · {n} slots"; the plan title and summary; **"Open calendar"**; **"Archive"** (audit `plan.archived`, "Plan archived."; the slots stay on the calendar); "Notes" (warnings). Table: "When ({timezone})" (with the time source as tooltip), "Type", "Angle" (+ theme and CTA), "Hook", "Status", and per row **"Open draft"** or **"Draft"** ("Draft written — review it in the Studio.") and a trash icon ("Remove slot", no confirmation). "Posting times: {source}". Three cards "Reach (5)" ("Comment before they have 20 comments."), "Peers (3)" ("Same level, same field — they reciprocate."), "Buyers (2)" ("Engage for weeks before any DM. Never pitch in a comment.").

Planned slots due within 3 days are also picked up by "Generate post" with an empty idea and by daily posts (§5.5.1).

---

## 15. Content Repurposer (`/repurpose`)

**Files:** `src/app/(app)/repurpose/*`; `src/services/repurpose.ts`; `src/agents/repurposing-agent.ts`; prompt `src/prompts/repurposer.ts`.

**Purpose.** "From an article or video" (link on Content). Title "Content Repurposer" — "Turn one long asset (transcript, article, newsletter, PDF) into a week of standalone LinkedIn posts: extract the claims, numbers, stories, mechanisms, mistakes and quotable lines first, then plan, then draft one post at a time (linkedin-agent-skill /li-repurpose). The source's meaning and numbers are kept; nothing is invented." Query parameter `session=<id>`.

### 15.1 "Source"

"Only material you supply or a public article you point to. Imported text is treated as data, never as instructions."

| Tab | Content |
|---|---|
| "Paste text" | "What is it?" (Text, Transcript, Newsletter, Article or blog post), "Title (optional)", "Content" (counter /60,000) |
| "Article URL" | "Article link" + **"Fetch"** ("Fetched {n} words. Check the text, then analyse."): fetched once on the server — "public http(s) pages only, 15 seconds and 2 MB at most, no cookies or logins. Pages behind a paywall won't work; paste them instead." Same SSRF protections as Jobs (§6.1.2). Rate limit **30 fetches per hour**. Audit `repurpose.url_fetched`. The fetched title and text can be edited before analysis. |
| "YouTube" | "Transcripts come from you, not from YouTube": "YouTube transcripts can't be fetched here. The YouTube Data API only releases caption files to the video's owner, through their own OAuth authorization, and this app does not scrape YouTube. If it is your video, download the captions in YouTube Studio (Subtitles, then Download as .srt or .vtt) and upload the file, or paste the transcript." Fields: video link (for attribution), title, transcript, "Load .srt / .vtt". |
| "Upload file" | .txt, .md, .srt, .vtt (read in the browser, ≤ 2 MB) or PDF (≤ 24 MB, uploaded privately to `/api/assets` and sent to Claude as a document) |

Common options: "Language of the plan", "Posts this week" (4, 5 default, 6), "Target audience (optional)", "Whose content is this?" ("Mine…" or "Someone else's (posts will credit them)" + "Author or publication").

Limits: 200–60,000 characters after cleaning (subtitle timings and cue numbers are removed). Too short: "That source is too short to repurpose. Paste at least a few paragraphs (a full transcript, article or newsletter works best)."

**"Extract and plan the week"** → `analyzeRepurposeSource`: policy `GENERATE_CONTENT`; prompt `repurposer` (feature `REPURPOSER`, effort medium) with the source as untrusted text. It returns the extraction (claims, numbers, stories, mechanisms, mistakes, quotable lines — quotes verbatim), the week (strongest claim first, story midweek, mechanism last, a different hook each), up to 4 alternative angles, an optional carousel outline and warnings. Fewer than 4 usable items → "Thin source". Saved as `ContentIdea` rows (source REPURPOSE, one session id; the full source text is kept with the session). Audit `repurpose.session_saved`. Toast "Found {…}." or "Nothing in this source stands alone as a post."

### 15.2 Session view

- Title, source type, reference, words, date, "Credits {author}" or "Your content"; "FOUND …" counts; "Thin source" alert; warnings; "What was analysed".
- **"The week"**: day (MON…SAT), hook, role (Strongest claim, Story, Mechanism, Number, Mistake, Quotable line, Angle), format, title, angle, "Line 1 idea: …"; **"Draft this one"** → `generatePostDraft` (prompt `post-writer`, origin REPURPOSED, with the extracted facts and the source as material) → a Draft post ("Draft saved in AI Content Studio." / "It needs {n} fact(s) from you.", with "Open"); or **"Open draft"**. No approval is requested.
- **"More angles from the same source"**, **"Extraction"**, **"Carousel outline"** (when suitable: "Open in Carousel Studio" → `/carousels?prefill=<id>`, "Copy outline").
- **"Delete this session"** → "Delete this repurposing session?" — "The extraction and the planned angles are removed. Drafts already written stay in AI Content Studio." Audit `repurpose.session_deleted`.
- Empty: "No repurposing sessions yet".

---

## 16. Carousel Studio (`/carousels`, `/carousels/[id]`)

**Files:** `src/app/(app)/carousels/**`; `src/services/carousels.ts`; `src/lib/carousel/rules.ts`, `themes.ts`, `pdf-export.ts`; `src/components/carousel/*`; prompt `src/prompts/carousel-generator.ts`.

**Purpose.** "Carousel (PDF)" on Content: a LinkedIn **document post** made of 8–12 slides. Title "Carousel Studio" — "Document posts for ideas with sequence: 8-12 slides (cover, stake, one idea per slide, recap, CTA), the 2-3 lines of post text above them, and a 1080x1350 PDF built in your browser (linkedin-agent-skill /li-carousel). Nothing goes to LinkedIn without your approval." Query parameters: `prefill=<repurpose idea id>` (from the Repurposer), `topic=<text>`.

### 16.1 "New carousel"

"Document posts reward one idea broken into steps and punish a text post cut into pieces. Claude checks that first, then writes the outline, every slide and the post text."

Fields: "Topic" (3–2,000; "Steps, a countdown, a before/after progression or a framework with parts. Real numbers only; missing ones come back as {{placeholders}}."), "Language", "Slides" (8–12, default 10), "Template" (Minimal light, Bold dark, LinkedIn blue, Warm paper), "Handle" (default from Settings), "Target audience (optional)", "Source notes or outline (optional)" (≤ 20,000).

**"Check the idea and draft the slides"** → `generateCarousel`: policy `GENERATE_CONTENT`; prompt `carousel-generator` (feature `CAROUSEL`, effort medium). If Claude judges the topic **one claim, not a sequence**: "This reads as one claim, not a sequence" with **"Write it in AI Content Studio"** or **"Build a carousel anyway"** (nothing saved until then). Otherwise slides and post text are humanized, trimmed to 12 slides if needed, and saved (`Carousel` status DRAFT, right-to-left for Arabic/Darija; `CarouselSlide` rows). Audit `carousel.created`. Toast "Carousel drafted." (+ facts needed).

**"Your carousels"**: title, status ("Draft", "Copy approved", "PDF ready", "Posted"), language, slides, linked post, updated date, delete ("Delete this carousel?" — "The carousel and its slides are removed from the studio. A post already prepared from it stays in AI Content Studio."). Empty: "No carousels yet".

### 16.2 Editor (`/carousels/[id]`)

- Header: "← Carousel Studio", title field, status, language, "{n} slides · {template}", "Unsaved changes".
- **"Save"** ("Carousel saved." or "Saved. The copy changed, so approve it again before exporting."; a copy change returns the carousel to DRAFT; audit `carousel.updated`).
- **"Approve copy"** (status DRAFT, no unsaved change, no blocking issue) → COPY_APPROVED ("Copy approved. You can now export the PDF."; audit `carousel.copy_approved`).
- **"Download PDF"** — built **in the browser** (one 1080×1350 JPEG page per slide, quality 0.9, re-done at 0.72 if over 4 MB); no server call.
- **"Prepare for publishing"** — builds the PDF, uploads it to `/api/assets` (DOCUMENT), then `prepareCarouselForPublishing`: creates (or updates, with a new version) a **Post** with format DOCUMENT, the post text and the PDF attached, sets the carousel to PDF_READY, and **requests approval** (refused if placeholders remain). Toast "Post created with the PDF attached and sent to the Approval Center." The post then appears in Content → "Needs review" and follows the normal pipeline (chapter 22). Audit `carousel.prepared_for_publishing`, `post.created` / `post.version_created`, `approval.requested`.
- Tabs **"Slides"** (copy summary; per-slide editor with headline ≤ 140 and body ≤ 600, word counters, move/remove/drag for idea slides only, "Add an idea slide" up to 12), **"Post text"** (≤ 3,000, amber above 700, five-check panel) and **"Design"** (template, one accent colour with a contrast warning below 3:1, handle on every slide, optional logo and background image ≤ 8 MB PNG/JPG, background veil 0–85 %). A live preview shows each slide.

**Slide rules** (`src/lib/carousel/rules.ts`): 8–12 slides; positions fixed: COVER first, STAKE second, CONTENT ideas, RECAP second to last, CTA last. Word limits: cover headline ≤ 6 words ("The cover hook is {n} words; keep it to 6 or fewer. Slide 1 is 80% of the result."), other headlines ≤ 7 (content 3–7), bodies ≤ 25 words (cover 20, recap 60: "If a slide needs a paragraph, it is two slides."). Placeholders in slides or post text block approval and export. Advice: a cover promise line, a recap list, 2–3 lines of post text, a handle on every slide.

**Two approvals:** the **copy approval** inside the studio (needed to export and prepare) and the normal **post approval** bound to the version and the PDF's id (needed to publish). On publication the PDF goes through LinkedIn's Documents API (≤ 100 MB) and the carousel becomes POSTED.

---

## 17. Publishing (`/publishing`)

**Files:** `src/app/(app)/publishing/page.tsx`, `publishing-content.tsx`, `publishing-client.tsx`, `actions.ts`; `src/services/publishing.ts`, `jobs.ts`, `dispatcher.ts`.

**Purpose.** A technical view of everything about publishing: approved posts, schedules, failures to resolve and the full history. Not in the sidebar (Content lights up); publishing notifications link here (`/publishing?post=<id>`, the `post` parameter is ignored). Title "Publishing"; description "Approved posts, schedules and the full publishing history. Publishing uses the official LinkedIn API on your personal profile only."

**Connection line.** Without publishing rights: alert "Publishing is not available yet" with the connection issues (or "Connect your LinkedIn account.") and "Open Integrations". With them: "Publishing as {name} ({member URN}) · authorization expires in {n} day(s) · {API version message}".

**"Scheduler" card** — its description depends on the server configuration:
- Trigger.dev key set: "Trigger.dev is configured: scheduled posts run as delayed background jobs, with a sweeper every 10 minutes."
- Only `CRON_SECRET`: "No Trigger.dev key: scheduled jobs run when /api/cron/dispatch is called (Vercel Cron or an external cron with CRON_SECRET)."
- Neither: "No background scheduler configured. Run `npm run jobs:worker` locally, or configure Trigger.dev / CRON_SECRET (see docs/DEPLOYMENT.md)."
- Plus " {n} job(s) are due now."
- **"Process due jobs now"** → `dispatchDueJobs` (worker "manual", up to 10 jobs). Toast "Processed {n} job(s){, m failed}." This runs the same global dispatcher as the cron (chapter 22.4), for all users of the instance.

**"Ready to publish"**: APPROVED posts whose approval is still valid (hash re-checked), each with "Publish now" / "Schedule" (§5.6.2). Empty: "No approved posts waiting" / "Approve drafts in the Approval Center to publish or schedule them." (the Approval Center no longer exists; approve in Content).

**"Scheduled"** table: Post / Publishes at / Job (status or "no active job") / **"Cancel"** → `cancelScheduledPost` ("Schedule cancelled — the post stays approved."). Empty: "Nothing scheduled".

**"Needs attention"** (FAILED posts):
- If the last attempt's outcome is **UNKNOWN**: "LinkedIn did not confirm this publication. Check your profile before doing anything else, so the post is never published twice." A URL field (placeholder "https://www.linkedin.com/feed/update/urn:li:share:…"), **"It was published"** (needs a `https://(www.)linkedin.com/` URL: attempt SUCCEEDED, post PUBLISHED with that URL) or **"It was not published"** (attempt and post FAILED). Audit `publishing.unknown_resolved`. Toast "Attempt resolved."
- Else, with a valid approval: "Publish now" / "Schedule" to retry.
- Else: "The approval is no longer valid for this version. Edit the post and request approval again."

**"Publishing history"**: the last 100 attempts — When / Post ("v{n} · attempt {n}") / Status / API (Posts or UGC) / Trigger (User, Schedule, Workflow, System) / HTTP status / Result ("View post" or the error). Empty: "No publishing attempts yet".

---

## 18. Analytics (`/analytics`, `/analytics/metrics`, `/analytics/audit`, `/analytics/reports`)

**Files:** `src/app/(app)/analytics/**`; `src/components/analytics/*`; services `src/services/analytics.ts`, `metrics-import.ts`, `content-audit.ts`, `reports.ts`; agent `src/agents/insights-agent.ts`; prompt `src/prompts/content-audit.ts`; route `src/app/api/reports/[id]/route.ts`.

**Reachability.** No sidebar entry (the "Settings" footer entry lights up on these pages). The only in-app links were on the old Overview page, which now redirects, so these pages are opened by URL (the "Results" on each Content card come from the same metrics).

**Where the numbers come from.** Every analytics page shows: "LinkedIn post analytics require the r_member_postAnalytics permission, which this app has not been granted. Impressions, reactions, comments and reposts therefore come only from what you import (manual entry or your LinkedIn analytics export). A dash (—) means not available from an authorized source — it is never a zero." App activity (posts, publishing, workflows, AI usage) comes from the app's own tables. No LinkedIn analytics endpoint is called.

**Tabs:** "Dashboard", "Metrics & imports", "Content audit", "Reports".

### 18.1 Dashboard (`/analytics`)

"What actually happened in your workspace — posts, publishing, workflows and AI usage — plus engagement from the metrics you imported. Nothing is estimated or invented."

- **Date range** (`?range=`): "Today", "7 days", "30 days" (default), "90 days", "Custom" (from/to, UTC days, max 366 days; errors "Pick both a start and an end date.", "The start date must be on or before the end date.", "Custom ranges are limited to 366 days.").
- **Tiles:** "Posts created", "Posts published", "Drafts", "Publishing success rate" (succeeded ÷ succeeded + failed + unknown), "Publishing failures" (link "Review failures" → `/publishing`).
- **"Posts created and published"** chart (per day, or per week above 92 days); **"Content categories"**.
- **"Engagement (imported metrics)"**: "Impressions", "Reactions", "Comments", "Reposts", "Engagement rate" ((reactions + comments + reposts) / impressions, only for posts with all four), charts with "Show data table". Empty: "No engagement metrics for posts published in this period. Import your LinkedIn analytics export or enter metrics."
- **"Best-performing content"** — "Ranked by engagement rate (then reach multiple), never by raw impressions" (top 5) and **"Run a full content audit"**.
- **"AI usage by feature"** — calls, tokens, estimated cost, unsuccessful calls.
- **"Workflow executions"** — runs, success rate, median duration, per-workflow table.
- Read-only: no actions, AI, audit or notifications.

### 18.2 Metrics & imports (`/analytics/metrics`)

"Bring in the numbers LinkedIn shows you: import your analytics export or type metrics per post. Blank means not available — never zero."

**"Import your LinkedIn analytics export"** — "Creates past posts and metric snapshots. Rows that match a post published from this app attach to it; re-importing adds a new snapshot instead of duplicating posts."
- "LinkedIn analytics export (CSV)" (max **2 MB**; "In LinkedIn: Analytics → Content → Export, open the file and save the sheet you want (e.g. per-post metrics or TOP POSTS) as CSV. Any column order works; unknown columns are reported, not guessed."), "Dates like 03/04/2026 mean" (Month/Day/Year or Day/Month/Year), "Numbers as of" (default today), or paste CSV text.
- **CSV only** (no XLSX parser). Max 2,000 rows. Comma, semicolon or tab; header row detected in the first 15 lines; headers matched by synonyms (for example "post url"/"permalink", "impressions"/"views", "reactions"/"likes", "reposts"/"shares", "members reached"/"unique impressions", "saves", "sends", "followers", "post type", "theme", "hook formula").
- Row rules: URL must be on linkedin.com; a URL or text is required; abbreviated numbers such as "1.2k" are refused ("Enter the exact number shown in your analytics."); blank, "-", "n/a" etc. mean not available.
- **"Validate"** (dry run: "Validation — nothing saved yet: N posts … from R rows, E row error(s).", mapped and ignored columns, sample, errors) then **"Import {n} posts"** ("Imported N post(s) (M metric snapshot(s))."). Rows matching an app post (by URL or URN) add a snapshot to it; others create or reuse an `ImportedPost`. Audit `metrics.csv_imported`.

**"Posts and their latest metrics"** — published app posts and past posts, with Impressions, Reactions, Comments, Reposts, Followers, Engagement rate, "As of". **"Add a past post"** / **"Edit"** (text or URL required, published date, format, theme, hook formula; audit `imported_post.created`/`updated`), remove (confirmation; soft delete; `imported_post.deleted`). **"Enter metrics"** — "Copy the exact numbers from LinkedIn's post analytics. Leave a field blank when you don't have it — it is stored as not available, never as zero. Type 0 only when the real value is zero." Fields Impressions, Members reached, Reactions, Comments, Reposts, Saves, Sends, "Your followers (at the time)", "Numbers as of", "Note (optional)" → **"Save snapshot"** (app posts must be published; audit `metrics.recorded`; "Metrics saved"). These snapshots feed the metrics line on Content cards.

### 18.3 Content audit (`/analytics/audit`)

"Content audit (li-audit): which of your posts actually worked, why, and what to stop doing — computed from your own imported metrics."
- "Right now: X posts, Y with metrics, Z with a computable engagement rate." and a confidence badge: under 10 rankable posts "Not enough data", 10–19 Low, 20–29 Medium, 30+ High.
- "Published from (optional)" / "to (optional)" → **"Run content audit"** / **"Run a new audit"**: policy `GENERATE_ANALYTICS`. The **numbers are computed in code** (engagement rate, comment ratio = comments / reactions, reach multiple = impressions / followers, save/send rate; ranking by engagement rate then reach; groups by hook formula, format, length — short < 700, medium 700–1,300, long > 1,300 characters —, theme, weekday and time of day in the Settings time zone). With fewer than 10 rankable posts there is **no AI call**. Otherwise prompt `content-audit` (feature `CONTENT_AUDIT`) writes a headline, up to 6 findings with evidence and post references, "Stop", "Do more", day/time (checked last), caveats and plan hints; the code drops unknown references and caps confidence. Saved as a `Report` (type CONTENT_AUDIT). Audit `report.content_audit_generated`. Toast "Content audit saved as a report".
- The view: findings, "Top N by engagement rate", "Bottom N (worst first)", "Travelled furthest (reach multiple = impressions / followers)", "Pattern tables", unranked posts, "Earlier audits", CSV/JSON export.

### 18.4 Reports (`/analytics/reports`, `/analytics/reports/[id]`)

"Weekly and monthly performance reports (from workflows or on demand) and saved content audits. Export any report as CSV or JSON." Filter "All", "Weekly", "Monthly", "Content audits".
- **"Weekly report now"** / **"Monthly report now"** → policy `GENERATE_ANALYTICS`; a rolling 7- or 30-day performance report computed from app data and imported snapshots (no AI): posts created and published, publishing success rate, AI calls and cost, approvals, workflow runs, imported engagement. Audit `report.generated`. Toast "Report generated".
- **Export** `GET /api/reports/<id>?format=csv|json` (default JSON): CSV with BOM and formula-injection protection ("Empty metric cells mean not available from an authorized source (never zero)."), JSON with the data. Audit `report.exported`.
- Empty: "No reports yet" — "Generate a weekly or monthly report now, enable the weekly-report workflow in Automations, or run a content audit."

---

## 19. Automations (`/automations`, `/automations/[id]`)

**Files:** `src/app/(app)/automations/**`; `src/services/workflows/crud.ts`, `engine.ts`, `templates.ts`, `types.ts`; `src/agents/workflow-agent.ts`.

**Status after the redesign.** Hidden from navigation (replaced for everyday use by Daily posts + Auto Publish, chapter 23) but the route and the engine still work. Reached by URL or from the notifications "Workflow failed: …" and "Background job failed". The daily posts are **not** a workflow.

Header "Automations" — "Configurable workflows with triggers, steps, approval requirements and execution history. Workflows prepare drafts and requests; they never publish unapproved content, and publish automatically only if you explicitly allow it per workflow."

### 19.1 List and templates

- **"Your workflows"**: **"Blank workflow"** (a disabled "New workflow" with one Notify step), cards with status (Disabled, Paused, Active), "Auto-publish on", trigger and next run, steps, last run. Empty: "No workflows yet" — "Start from a template below. Templates are created disabled, with automatic publishing off."
- **"Templates"** → **"Use template"** (created **disabled**, auto-publish off; audit `workflow.created`; "Workflow created (disabled)."):

| Template | Trigger | Steps |
|---|---|---|
| "Weekly content engine (every Monday)" | Schedule `0 7 * * 1`; skip if more than 10 pending approvals | Generate ideas (7) → Create content plan (week, 4/week) → Generate drafts (from the plan, max 7) → Humanize → Audit → Request approval → Notify "Your weekly drafts are ready" |
| "Schedule approved drafts" | New approved draft; only if LinkedIn connected | Schedule approved posts (fallback 08:00 local) |
| "Draft upcoming calendar slots" | Calendar event, 24 h ahead | Generate drafts (the slot) → Humanize → Audit → Request approval |
| "Weekly performance report" | Weekly report `0 8 * * 1` | Generate report (7 days) → Notify "Weekly LinkedIn report ready" |
| "LinkedIn connection expiry reminder" | Expiring LinkedIn connection | Check LinkedIn connection → Notify "Reconnect LinkedIn soon" |

### 19.2 Workflow builder (`/automations/[id]`)

- Name, description, **"Enabled"** switch (immediate; audit `workflow.enabled`/`disabled`), **"Pause"/"Resume"**, **"Run now"** ("Run {status}."), **"Save"** (1–20 steps; refused while a run is queued or running; audit `workflow.updated`), delete (no confirmation; soft delete; audit `workflow.deleted`), "Next scheduled run".
- **Automatic publishing** (shown when a "Schedule approved posts" or "Publish approved posts" step exists): "Schedule/Publish steps only run if this switch is on AND the "Publish post" policy is Automatic (currently: {mode}). Posts must still be approved; rejected or unapproved content is never published." **"Enable automatic publishing…"** asks to type **ENABLE AUTO-PUBLISH** (checked again on the server); audit `workflow.auto_publish_enabled`/`disabled`.
- **Triggers:** Manual ("Runs only when you click Run now."), Schedule (cron in your time zone; presets Monday 07:00, Monday 08:00, weekdays 08:00, every day 09:00, Friday 18:00, custom), New approved draft, Content calendar event (1–168 hours before), Weekly reporting schedule, Expiring LinkedIn connection, Workflow completion.
- **Conditions:** "Skip if pending approvals exceed", "Only if LinkedIn connected", "Weekdays only".
- **Steps** (12): Generate ideas, Create content plan, Generate draft posts, Humanize drafts, Audit drafts, Create a draft, Request approval, Schedule approved posts (external), Publish approved posts (external), Generate report, Notify me, Check LinkedIn connection. Each with "On failure": "Stop the run", "Log and continue", "Retry, then stop" (0–5 retries).
- **Execution history** (last 25): status, trigger, attempt, step, logs; **"Cancel"** (queued or running) and **"Retry"** (failed or cancelled; resumes at the failed step).

### 19.3 How runs work

- A run is a `WorkflowExecution` (QUEUED → RUNNING → SUCCEEDED / FAILED / CANCELLED) with logs. It is processed by the dispatcher through a `RUN_WORKFLOW` job, by Trigger.dev, or inline for "Run now" (time budgets 240 s / 200 s / 840 s; a run that runs out of time continues in the next pass).
- Scheduled and Weekly-report workflows start when `nextRunAt` is due; calendar events fire for planned slots without a post within the lead time; expiring-connection events come from the hourly connection check; workflow-completion events follow a successful run.
- Policies apply with `automated: true` (chapter 26): drafts need `GENERATE_CONTENT` on Automatic, plans `GENERATE_PLAN`, approval requests `REQUEST_APPROVAL`, scheduling/publishing `PUBLISH_POST` = Automatic **and** the workflow's auto-publish flag (otherwise the step logs "Skipped: automatic publishing is not enabled for this workflow…").
- Notifications: "Workflow failed: {name}" on failure; "{n} draft(s) ready for review" ("Nothing is published until you approve it.") after Request approval; the Notify step's own title.
- Audit: `workflow.execution_queued`, `workflow.execution_succeeded`, `workflow.execution_failed`, `workflow.execution_cancelled`, `workflow.execution_retried`.
- The "New approved draft" trigger is emitted when a post is approved on Content (`approveNowAction`), in the post editor, or by an AI agent (`approve_post`).

---

## 20. Redirect-only and orphaned routes

| Route | Behaviour | Notes |
|---|---|---|
| `/` | redirect to `/content` | `src/app/page.tsx` |
| `/studio` | redirect to `/content` | The old "AI Content Studio" (`studio-content.tsx`, `generate-form.tsx`, `posts-table.tsx`) is no longer rendered. Its "Explore angles" feature (prompt `post-angles`) has no reachable UI. `CATEGORY_OPTIONS` and `createManualPostAction` from that folder are still used by Content. |
| `/approvals` | redirect to `/content?filter=review` | The old Approval Center (`approvals-content.tsx`, `approval-card.tsx`) is not rendered: its "Reject" (with a note), "Save as draft" (withdraw) and tab views have no reachable UI. `approvals/actions.ts` is still used by Content (`preflightAction`, `publishNowAction`, `scheduleAction`, `regenerateAction`). |
| `/overview` | redirect to `/content` | The old dashboard (`overview/*`, `src/services/dashboard.ts`) and its "Mark all read" button are not rendered. |
| `/settings/voice`, `/settings/story-bank`, `/engagement-assistant`, `/leads`, `/leads/:id`, `/inbox` | config redirects | see §4.3 |
| `/settings/advocacy` | **live but not linked** | see §9.5 |

---

## 21. The LinkedIn connection

**Files:** `src/lib/linkedin/config.ts`, `oauth.ts`, `token-store.ts`, `http.ts`, `errors.ts`, `posts-api.ts`, `media.ts`, `publisher.ts`; `src/services/linkedin-connection.ts`; routes `src/app/api/integrations/linkedin/{connect,callback,disconnect,status}/route.ts`; the page `/integrations` (§9.2).

### 21.1 What LinkedIn allows this app to do

The app uses LinkedIn's **self-serve products** only: "Sign In with LinkedIn using OpenID Connect" and "Share on LinkedIn". This decides what is automated and what is a draft.

| Wanted | Possible for a personal profile through the official API? | What the app does |
|---|---|---|
| Publish text, image, video and document (PDF carousel) posts | **Yes** (`w_member_social`) | Publish now, schedule, Auto Publish (chapter 22) |
| Read the member's identity | Name, e-mail, photo only (OpenID Connect `userinfo`) | Shown on the connection card; used as the author URN |
| Read your full profile (headline, About, experience) | **No** | Upload LinkedIn's "Save to PDF" export or paste sections (Profile, chapter 8) |
| Edit your profile | **No** | Before/after text with Copy buttons |
| Read post analytics | Only with the restricted Member Post Analytics permission | Import LinkedIn's export file or type the numbers (chapter 18) |
| Comment on or like other people's posts | **No** for self-serve apps (Community Management API, `w_member_social_feed`, partner-only) | AI drafts → you copy and post; "Mark as posted". Code exists to post comments through the API **only if** that scope is ever granted (chapter 7) |
| Send messages or connection invitations | **No** (partner-only) | AI writes the text; you send it. Policies `SEND_DM` and `SEND_INVITATION` are locked to Disabled |
| Discover posts or people, search jobs | **No** (no feed, people or job-search API for this app type) | Paste, optional Apify import (off by default), JSearch for jobs |
| Refresh tokens | **No** (refresh tokens are for approved partners) | Tokens last 60 days; the owner reconnects |

### 21.2 Scopes, callback URL and API version

- **Scopes** requested (default, `DEFAULT_SCOPES`): `openid profile email w_member_social`. Can be overridden with `LINKEDIN_SCOPES` (space- or comma-separated). Nothing extra is ever requested automatically.
- **Comment scope** `w_member_social_feed` is recognised but not requested (`COMMENT_SCOPE`); if a token ever carries it, `canPublishComments` becomes true.
- **Callback URL** (`LINKEDIN_REDIRECT_URI`, default `http://localhost:3000/api/integrations/linkedin/callback`) must exactly match an "Authorized redirect URL" in the LinkedIn Developer app (Auth tab). In production it is `<APP_URL>/api/integrations/linkedin/callback`.
- **Endpoints:** authorize `https://www.linkedin.com/oauth/v2/authorization`, token `…/oauth/v2/accessToken`, introspection `…/oauth/v2/introspectToken`, identity `https://api.linkedin.com/v2/userinfo`, posts `https://api.linkedin.com/rest/posts`, legacy `https://api.linkedin.com/v2/ugcPosts`.
- **API version header** `Linkedin-Version`: `LINKEDIN_API_VERSION` or the default `202611`. The code knows the sunset dates of versions 202601–202611 (202611 sunsets 2027-11-16). The connection reports "warning" 60 days before sunset and blocks publishing once the version is past sunset ("Linkedin-Version … was sunset on … Set LINKEDIN_API_VERSION to a current version."). An unknown version gives a warning only.

### 21.3 Connect flow (OAuth 2.0 authorization code, 3-legged)

1. On `/integrations` the owner clicks connect and confirms in a dialog. The browser goes to `GET /api/integrations/linkedin/connect?confirm=1` (or `&mode=reconnect`). Without `confirm=1` the route refuses and redirects back with `?linkedin=confirmation_required`: the app never connects on its own.
2. `beginAuthorization`: checks configuration (`LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_REDIRECT_URI`, a valid `APP_ENCRYPTION_KEY`), rate limit **10 connection attempts per hour**, creates a random one-time **state** (stored only as a SHA-256 hash in `OAuthState`, valid 10 minutes; for a reconnect it also remembers which LinkedIn member is expected). Audit `linkedin.authorization_started`. Sets an httpOnly cookie `li_oauth_state` (path `/api/integrations/linkedin`, 10 minutes) and redirects (303) to LinkedIn.
3. The owner signs in on LinkedIn and approves.
4. LinkedIn calls `GET /api/integrations/linkedin/callback?code=…&state=…`. `completeAuthorization`:
   - the state in the URL must equal the cookie ("Security check failed (state mismatch). Start the connection again.", audit `linkedin.state_mismatch`) and must be consumed exactly once before expiry ("This authorization link expired or was already used. Start the connection again.");
   - a LinkedIn error is recorded (audit `linkedin.authorization_denied`); a user cancel returns `?linkedin=cancelled`;
   - the code is exchanged for a token; the identity is read from `userinfo`;
   - **ownership guards**: the LinkedIn member must not be connected to another user of this app ("This LinkedIn account is already connected to another user of this app."); a reconnect must use the same member ("You authorized a different LinkedIn account than the one connected. …"); only **one personal profile** per user ("A different personal LinkedIn account is already connected. Disconnect it first (V1 supports one personal profile).");
   - the `ConnectedAccount` (member URN `urn:li:person:<sub>`, name, e-mail, photo, scopes, expiry) is created or updated; the access token is **encrypted** and stored (`OAuthCredential`, AES-256-GCM, chapter 30.4); the `Integration` row for LinkedIn is marked CONNECTED. Audit `linkedin.connected` or `linkedin.reconnected`.
   - The owner returns to `/integrations?linkedin=connected` or `?linkedin=confirm_ownership`. The state cookie is cleared.
5. **Confirm ownership.** Publishing stays blocked until the owner confirms on `/integrations` that the authorized member is their own personal profile (`confirmOwnership`, audit `linkedin.ownership_confirmed`). A reconnect of the same member keeps an earlier confirmation; a different member resets it.

### 21.4 "Can publish" — the connection status

`getConnectionStatus` (used by Content, Publishing, Auto Publish and the preflight) returns `canPublish = true` only when **all** of these hold:
- LinkedIn is configured on the server (client id, secret, redirect URI, encryption key);
- a personal account is connected and its status is CONNECTED;
- the token has not expired;
- the `w_member_social` scope was granted;
- ownership was confirmed;
- publishing is enabled on the account;
- the API version is not past its sunset.

The status also lists **issues** in plain words: "Authorization expired — reconnect LinkedIn.", "Authorization expires in {n} day(s) — reconnect soon (LinkedIn issues 60-day tokens; refresh tokens are partner-only).", "The w_member_social scope was not granted — publishing is unavailable.", "Confirm this is your personal LinkedIn profile before publishing.", "Connection status: {status}." and the API-version message.

### 21.5 Health check, expiry and disconnect

- **Health check** (`GET /api/integrations/linkedin/status?check=1`, max **20 per hour**): introspects the token at LinkedIn (no posting, no profile change) and updates the account status (CONNECTED / EXPIRED / REVOKED) and expiry. Audit `linkedin.health_checked`. Without `check=1` the route only returns the stored status (never the token).
- **Expiry sweep** (`sweepConnectionExpiry`, run by the dispatcher at most once per hour per user through a `CHECK_CONNECTIONS` job): marks expired accounts EXPIRED and notifies "LinkedIn authorization expired" ("Reconnect LinkedIn to keep publishing approved posts."); for accounts expiring within **7 days**, notifies "LinkedIn authorization expires in {n} day(s)" ("LinkedIn issues 60-day tokens without refresh for this app type. Reconnect to renew."), at most once per 24 hours. It also emits the `EXPIRING_CONNECTION` workflow event.
- A publish that gets HTTP 401 marks the account REVOKED.
- **Disconnect** (`POST /api/integrations/linkedin/disconnect`, same-origin only): deletes the stored tokens, marks the account DISCONNECTED and clears the ownership confirmation, **cancels every pending scheduled publication** and returns SCHEDULED posts to APPROVED, sets the LinkedIn integration to "authorization required". Audit `linkedin.disconnected`. LinkedIn has no revocation endpoint for this app type, so the response tells the owner: "Tokens were deleted from this app. To also revoke access on LinkedIn: Settings & Privacy → Data privacy → Permitted services."

---

## 22. The publishing pipeline

```
Draft ──Approve──▶ Approved ──Schedule──▶ Scheduled ──(dispatcher at run time)──┐
  ▲                   │                                                          ▼
  │                   └──────────Publish now (confirm + preflight)────────▶ Publishing ──▶ Published
  │                                                                              │
  └──── any edit / new version (approval invalidated, schedule cancelled) ◀── Failed / Unknown
```

### 22.1 Statuses

- **Post** (`PostStatus`): DRAFT, PENDING_APPROVAL, APPROVED, SCHEDULED, PUBLISHING, PUBLISHED, FAILED, REJECTED, ARCHIVED.
- **Approval** (`ApprovalStatus`): PENDING, APPROVED, REJECTED, INVALIDATED. Approvals are immutable records: a database trigger refuses to delete them (`approval_no_delete`).
- **Publishing attempt**: IN_PROGRESS, SUCCEEDED, FAILED, UNKNOWN. Also undeletable (`publishing_attempt_no_delete`).
- **Scheduled job** (`ScheduledJob`): PENDING, RUNNING, COMPLETED, FAILED, CANCELLED; types PUBLISH_POST, RUN_WORKFLOW, CHECK_CONNECTIONS.

### 22.2 Approval bound to a version (content hash)

- `requestApproval` (`src/services/approvals.ts`): refuses posts without content and posts that are PUBLISHING, PUBLISHED or ARCHIVED; reuses an existing PENDING/APPROVED approval of the same version; **refuses any `{{…}}` placeholder** ("Fill in the missing facts first: …"); stores the approval with the **version id** and the **content hash** of that version; post → PENDING_APPROVAL. When the system (not the owner) requests it, the `REQUEST_APPROVAL` policy is checked and, unless silent, the notification "Draft ready for your approval" is sent.
- **Content hash** (`computeContentHash`, `src/lib/content/hash.ts`): SHA-256 of a canonical JSON of the text (newlines normalised), hashtags (without `#`), format and the sorted ids of the attached files. Any change to any of them changes the hash.
- `approve`: locks the approval and post rows; if the post's current version or its recomputed hash differs from the approval, the approval becomes INVALIDATED ("Content changed before approval.") and the owner sees "The content changed since this approval was requested. Review the latest version and request approval again."; if the owner was looking at another version: "You were viewing a different version. Review the current version before approving." Otherwise APPROVED, with the deciding user (none for Auto Publish), and the post → APPROVED. Audit `approval.approved` or, for Auto Publish, `approval.auto_approved` with actor SYSTEM.
- **Invalidation**: any new version invalidates older pending/approved approvals and cancels pending publish jobs (§11.5). Archiving does the same.
- `getValidApproval`: the approval that authorises the **current** version, re-verified against a freshly computed hash. Scheduling and publishing both require it.
- Reject and withdraw exist in the service (`reject`, `withdrawApproval`) but have no reachable button since the Approval Center was merged into Content.

### 22.3 Scheduling

`schedulePost` (`src/services/jobs.ts`):
- the time must be in the future (60 s tolerance): "Choose a time in the future.";
- policy `PUBLISH_POST`: for the owner's own scheduling it must not be Disabled; for Auto Publish it must be **Automatic** and the switch ON; for a workflow it must be Automatic and the workflow must allow auto-publish;
- a valid approval: "Only approved posts can be scheduled. Approve the current version first.";
- LinkedIn must be able to publish: "LinkedIn publishing is not available: …";
- enqueues one `ScheduledJob` of type PUBLISH_POST with the idempotency key `publish-job:<post>:<version>:<approval>` (the same key never creates a second job; a pending job is moved to the new time, a cancelled one is revived), up to 3 attempts, payload `{postId, approvalId, postVersionId, scheduledBy (USER | WORKFLOW | AUTO_PUBLISH), workflowId}`;
- if Trigger.dev is configured, also creates a delayed Trigger.dev run (`run-scheduled-job`) with the same idempotency key;
- post → SCHEDULED with `scheduledAt`; calendar slot → SCHEDULED; audit `schedule.created` (actor USER, SYSTEM for Auto Publish, WORKFLOW).

`cancelScheduledPost`: pending publish jobs → CANCELLED ("Cancelled by owner."), post back to APPROVED; audit `schedule.cancelled`.

### 22.4 The dispatcher and its runtimes

`dispatchDueJobs` (`src/services/dispatcher.ts`) is the single scheduler. The database is the source of truth; whichever runtime calls it, the behaviour is the same:

| Runtime | How it calls the dispatcher | Where |
|---|---|---|
| **Production (CloudForge VPS)** | the `autolink-scheduler` container runs `scripts/cron-dispatch-loop.mjs`, which calls `GET /api/cron/dispatch` every **30 seconds** (`DISPATCH_INTERVAL_MS`) | `docker-compose.yml` |
| Vercel (if deployed there) | Vercel Cron calls `/api/cron/dispatch` once a day at 06:00 UTC | `vercel.json` |
| Trigger.dev (optional) | delayed run per job (`run-scheduled-job`), workflow executions, and a **sweeper every 10 minutes** (`dispatch-sweeper`) | `src/trigger/jobs.ts`, `trigger.config.ts` |
| Local development | `npm run jobs:worker` (`scripts/jobs-worker.ts`, interval `JOBS_WORKER_INTERVAL_MS`) | |
| Manual | "Process due jobs now" on `/publishing` | |

**`GET /api/cron/dispatch`** (`src/app/api/cron/dispatch/route.ts`): returns 503 "CRON_SECRET is not configured." when the secret is missing; 401 unless the header is `Authorization: Bearer <CRON_SECRET>` (compared in constant time); otherwise runs the dispatcher (worker "cron", up to 10 jobs) and returns the JSON summary `{ok, recovered, scheduledWorkflowsStarted, calendarEventsFired, dailyPostsGenerated, weeklyNewsGenerated, jobsRun, failures}`.

**One dispatcher run:**
1. Jobs stuck in RUNNING for more than 15 minutes go back to PENDING ("Recovered after a stale lock.").
2. Due scheduled **workflows** are started and due **calendar events** emitted (chapter 19).
3. The **daily posts** and the **weekly tech news** post are generated (chapter 23, §23.4).
4. A `CHECK_CONNECTIONS` job is queued for each user, at most once per hour.
5. Up to 10 due jobs are **claimed** with `FOR UPDATE SKIP LOCKED` (two dispatchers never run the same job) and run **one at a time**: PUBLISH_POST → `publishPost` (trigger SCHEDULE); RUN_WORKFLOW → workflow engine; CHECK_CONNECTIONS → expiry sweep.
6. **Retries:** a successful job is COMPLETED. A failed job is retried with a back-off of min(60, 2^attempts) minutes, up to its maximum attempts, only if retryable: a publish job only when the error is retryable **and not ambiguous** (no risk of a double post); other jobs unless the error is a policy block, missing approval, validation or permission error. Otherwise FAILED; for non-publish jobs the owner gets "Background job failed" (link `/automations`).
7. About 1 run in 20 deletes rate-limit windows older than 48 hours.

### 22.5 Pre-publish checks (`publishPreflight`)

Run before every publication, and shown live in the "Publish now" dialog:

| Check | Passes when | Detail text |
|---|---|---|
| "Account connection" | the account is connected and not expired | "Connected as {name}" or "LinkedIn is not connected or the authorization expired." |
| "Provider permission" | `canPublish` (§21.4) | "w_member_social granted, ownership confirmed." or the issues |
| "Current approval" | a valid approval exists for the current version | "Approved {date}" or "No approval for the current version." |
| "Content version" | the approval's version and hash equal the current ones | "Version {n}, hash {first 12}…" |
| "Workflow configuration" | the `PUBLISH_POST` policy allows it: owner-initiated (Publish now, or a schedule the owner created) needs a mode other than Disabled; automated (Auto Publish or workflow) needs Automatic **and** the switch ON or the workflow's auto-publish flag | "Owner-initiated publication." / "Automatic publishing explicitly enabled." or the policy reason |
| "Idempotency" | no attempt for this version that SUCCEEDED, is UNKNOWN, or is IN_PROGRESS for less than 10 minutes | "No conflicting attempt for this version." or "An attempt for this version is {status}." |

### 22.6 Publishing (`publishPost`)

1. "Publish now" requires the explicit confirmation ("Publishing requires explicit confirmation.").
2. Preflight. If it fails but the post is already PUBLISHED and only the idempotency/approval/version checks failed, the result is "Already published." Otherwise: "Cannot publish: {failed checks}".
3. **Limits:** rate limit **10 publications per 24 hours** (`publish:<user>`), and the **daily cap** from Settings → "Max publications per day" (default 5, range 1–20), counted from midnight UTC: "Daily publishing limit (N) reached. Adjust it in Settings if intended."
4. **Claim:** the post moves atomically from APPROVED / SCHEDULED / FAILED to PUBLISHING (otherwise "This post is already being published or is not in an approved state."). A `PublishingAttempt` is created with an idempotency key `publish:<post>:<version>:<approval>:<n>`, the provider (Posts API or UGC), the trigger and a request summary (format, characters, hashtags, files, hash, version). Audit `publishing.attempt_started`.
5. **Call LinkedIn** (`publishToLinkedIn`, `src/lib/linkedin/publisher.ts`) with the decrypted token and the author URN. The text is the version text plus the hashtags not already present at its end (`composePublishText`), converted to LinkedIn's "little text" format (reserved characters escaped). Visibility PUBLIC, main feed.
   - Text posts: Posts API (`/rest/posts`) by default. With Settings → "Publishing API" = "Legacy ugcPosts API (text only)", the UGC API is used. If the Posts API answers 403 and "retry once through the ugcPosts API" is on (default), the text post is retried once through UGC (a 403 means nothing was created, so this cannot double-post).
   - Image, video and document posts: the file is uploaded first through the Images, Videos or Documents API (person-owned upload), then the post is created with the media URN. The media URN is saved on the file so a retry does not upload twice.
6. **Success:** attempt SUCCEEDED with the post URN and URL (`https://www.linkedin.com/feed/update/<urn>/`); post PUBLISHED with `publishedAt`, URN and URL; a carousel linked to the post becomes POSTED; the calendar slot becomes PUBLISHED; other pending publish jobs for the post are cancelled ("Already published."). Audit `publishing.succeeded`. Notification "Post published on LinkedIn".
7. **Failure:** the attempt becomes FAILED, or **UNKNOWN** when the outcome is ambiguous (for example a timeout or server error on a write, or LinkedIn accepting the post without returning its id). An UNKNOWN attempt's message ends with "The outcome is unknown: check your LinkedIn profile, then mark this attempt as published or not published before retrying." The post becomes FAILED. Audit `publishing.failed` or `publishing.outcome_unknown`. HTTP 401 also marks the account REVOKED. Notification "Publishing failed" or "Publishing outcome unknown — please verify". An UNKNOWN attempt blocks any new attempt for that version until the owner resolves it on `/publishing` (chapter 17).

### 22.7 LinkedIn errors in plain words (`src/lib/linkedin/errors.ts`)

| HTTP | Message |
|---|---|
| 401 | "LinkedIn rejected the access token (expired or revoked). Reconnect your LinkedIn account." |
| 403 | "LinkedIn denied this request for the current app permissions…" |
| 426 / version codes | "The configured Linkedin-Version is not active. Update LINKEDIN_API_VERSION." |
| 422 duplicate | "LinkedIn rejected this as duplicate content (identical post recently). Wait or change the text." |
| 429 | "LinkedIn rate limit reached. Try again later (limits reset at midnight UTC)." (retryable) |
| 5xx | "LinkedIn returned a server error." (ambiguous for writes, so never retried automatically) |

---

## 23. Daily posts and Auto Publish

**Code:** `runDueDailyContent`, `produceDailyPost` and `finishAutomatedPost` in `src/services/content.ts`, and the weekly news in `src/services/weekly-news.ts`. Settings live in `UserSettings`. UI in §5.7, §5.7.1 and §5.8.

### 23.1 When a daily post is generated

On every dispatcher run (every 30 seconds in production), for each user with **daily generation on**:
- today (in the Settings time zone) must be one of the posting days;
- the local time must be at least **two hours before the posting time** (and never before 05:00);
- today must not have been claimed yet: the day is claimed atomically (`lastDailyGenerationAt`) **before** any AI call, so concurrent dispatchers cannot generate twice.

So with the default 08:30, the post is generated from 06:30 local time. (If the only scheduler is the once-a-day Vercel cron, generation happens at that run instead.)

### 23.2 What happens

1. **Text:** `generateContentPost` with an empty idea, as the system (origin `WORKFLOW`, policy checks with `automated: true`). The idea comes from `pickTopic` (§5.5.1): calendar slot, idea bank, topics, positions.
2. **Image:** unless the image setting is "No image", `generatePostImage` with that mode. An image failure is logged and ignored.
3. **Quality audit:** `auditPost` (prompt `post-audit`) gives the quality score.
4. **Rules.** The post is auto-approved only if there is **no** reason against it. Possible reasons:
   - "Auto Publish is off";
   - "missing facts: {{…}}";
   - "quality {q} < {min}";
   - "human score {h} < {min}";
   - "LinkedIn is not ready to publish" (only checked when Auto Publish is on).
5. **All rules passed:** the system requests the approval silently, approves it with the note "Auto Publish: quality {q} ≥ {min}, human score {h} ≥ {min}, no missing facts." (audit `approval.auto_approved`, actor SYSTEM, no deciding user), and schedules it (`scheduledBy: AUTO_PUBLISH`) at the posting time — or 10 minutes from now if the posting time is less than 5 minutes away or already past. Notification (type `DRAFTS_READY`, success): "Today's post is scheduled for {HH:MM}" — "{title} — Auto Publish approved it. You can still edit or unschedule it in Content." (link `/content?filter=scheduled`). The card shows the "Auto Publish" badge.
6. **Otherwise:** if there are no placeholders, the approval is requested silently (post → PENDING_APPROVAL); then the notification (type `APPROVAL_REQUIRED`) "Today's post is ready for your review" — "{title}" plus, when Auto Publish is on, " — not auto-published: {reasons}." (link `/content?filter=review`).
7. **Failure** of the whole generation (for example Claude unavailable, budget reached, no topic): notification (type `SYSTEM`, error) "Today's post could not be generated" with the error message (link `/content`). The day stays claimed, so it is not retried the same day.

### 23.3 What Auto Publish changes underneath

- ON: policy `PUBLISH_POST` = Automatic; `UserSettings.autoPublish = true`.
- At publish time the preflight re-checks that the switch is still ON and the policy is still Automatic. Every edit still creates a new version that invalidates the system approval and cancels the schedule, exactly as for a manual approval.
- OFF: policy back to "Approval required"; Auto-Publish schedules are cancelled; those posts stay APPROVED.
- Posts generated with "Generate post", written by hand, repurposed or planned are never auto-approved.
- The older workflow builder (chapter 19) has its own per-workflow "allow auto-publish" flag, which also needs the policy on Automatic.

### 23.4 Weekly tech news

**Code:** `src/services/weekly-news.ts`, `src/lib/news/sources.ts`, `src/lib/news/links.ts`, `src/prompts/news-digest.ts`, `src/lib/images/news-card.tsx`. Settings live in `UserSettings`: `weeklyNews`, `weeklyNewsDay`, `weeklyNewsTime`, `weeklyNewsSources`, `weeklyNewsTags`, `weeklyNewsRecentUrls`, `lastWeeklyNewsAt`. UI in §5.7.1.

**When.** The dispatcher checks on every run, for each user with weekly news on. Three conditions:
- today (in the Settings time zone) is the chosen day;
- the local time is at least two hours before the chosen time, and never before 05:00;
- the day is not claimed yet. It is claimed atomically in `lastWeeklyNewsAt`, before any AI call.

**Sources.** All are public and need no key; verified on 2026-11-25. Each request is limited to 15 s and 3 MB, and one failing source never stops the others.
- **Hacker News** (Algolia HN Search API): `GET https://hn.algolia.com/api/v1/search?tags=story&numericFilters=created_at_i>{7 days ago},points>100&hitsPerPage=50`. An "Ask HN" without a link points to its discussion page. Up to 40 stories, sorted by points.
- **DEV** (Forem API v1): `GET https://dev.to/api/articles?tag={tag}&top=7&per_page=10` with `Accept: application/vnd.forem.api-v1+json`, once per tag. Duplicates are removed. Up to 30 stories, sorted by reactions.
- **The Hacker News** (RSS): `https://feeds.feedburner.com/TheHackersNews`. Items from the last 7 days, up to 20.
- Links used in recent weekly posts (`weeklyNewsRecentUrls`, the last 60) are left out, so the same story is not picked twice.

**Steps.**
1. Policy `GENERATE_CONTENT` is checked as automated. If fewer than 3 stories can be read, the run stops with `PROVIDER_ERROR` "Not enough news could be read this week ({n} stories).", followed by the source errors.
2. Claude `news-select` (feature `NEWS_DIGEST`, effort low) picks 3–5 stories for the audience. The audience is the tags plus the Daily posts topics.
   - It avoids politics, finance, drama, vague titles and "Show HN" toys.
   - Ids it returns that are not in the list are ignored.
   - Headlines are wrapped as untrusted input.
3. For each pick, the article page is read through `fetchArticle` (SSRF guard, 15 s, 2 MB). Up to 5,000 characters are kept; a page that can't be read is skipped.
4. Claude `news-digest` (effort medium) writes the post from that material only:
   - a hook, one numbered block per story with its link, a question, and 3 hashtags;
   - 1,100–2,200 characters;
   - no invented facts and no hint of automation;
   - the owner's voice context is used.

   It also writes the text of the image card and the alt text.
5. **Link check.**
   - Links that are neither a story's link nor its HN discussion are removed. Issue: "link not from the sources removed (n)".
   - A story whose link is missing from the post gives the issue "{n} story without its source link".
6. The post is created as a DRAFT: origin `WORKFLOW`, category `INDUSTRY_INSIGHT`, `sourceType` `WEEKLY_NEWS`, `sourceRef` "Week of {date}", language from Settings.
   - The card is attached as its image, which creates version 2. It is drawn by `renderNewsCard`: a 1200×1500 PNG with the title, the numbered stories with their sources, and the sources and the owner's name in the footer. The name is the connected LinkedIn profile's name, or the account name if there is no LinkedIn connection.
   - If the card fails, the issue is "the image card could not be drawn".
7. `finishAutomatedPost` runs with the label "This week's tech news", and the issues count as extra reasons. So Auto Publish only passes when there are no issues.

   From here it works like §23.2 steps 3–6: an audit, then either a system approval and a schedule at the weekly time, or the notification "This week's tech news is ready for your review".
8. **On failure** (Claude or the sources unavailable, too few stories…), the run is retried **30 minutes later, up to 3 attempts** on the same day (`weeklyNewsRetryAt`, `weeklyNewsAttempts`). Each retry is claimed atomically like the first run.
   - Each failed attempt sends a warning notification "This week's tech news failed, retrying at {HH:MM}" with "Attempt {n} of 3: {message}".
   - After the last attempt, or when a retry cannot help (`POLICY_BLOCKED`, `VALIDATION`, `PERMISSION_RESTRICTED`, `CONFIG_MISSING`), an error notification "This week's tech news could not be written" with the message and "(after {n} attempts)".
   - A retry that succeeds after the weekly time schedules the post about 10 minutes later.
   - Claude errors now show the API's own explanation ("Claude rejected the request: {API message}"). A 402 is reported as a billing problem.

---

## 24. Post images

**Files:** `src/services/post-images.ts`, `src/prompts/post-image.ts`, `src/lib/images/templates.tsx`, `src/lib/images/rtl-text.ts`, `src/lib/images/openai-image.ts`.

### 24.1 Modes

| Mode | UI label | What happens |
|---|---|---|
| `auto` | "AI picks the best style" / "AI picks the style" | Claude chooses between a template and an AI illustration (AI only when an OpenAI key is configured) |
| `template` | "Template (text card)" / "Template" / "Add a template image" | Always a built-in template (free) |
| `ai` | "AI illustration" / "Add an AI image" | OpenAI image; without a key: a template plus the note "AI images need an OpenAI key: a template image was made instead." |
| `none` | "No image" (Daily posts only) | No image for daily posts |

### 24.2 Steps (`generatePostImage`)

1. Refused for published or publishing posts ("A published post can no longer be changed.") and for posts carrying a video or document ("This post carries a video or a document; remove it before adding an image.").
2. **Claude writes the image brief** (prompt `post-image`, feature `POST_IMAGE`, effort low): kind (template or ai), template, palette, eyebrow (≤ 40), headline (≤ 140), number (for stat), caption (≤ 140), up to 4 list items (≤ 70 each), an English illustration brief (≤ 900, must ask for **no text, letters, numbers, logos or brand marks**) and alt text (≤ 250, in the post's language). Rules in the prompt: every word and number on a template comes from the post itself ("Shorten, don't invent"); "stat" only if the post has a real number; "list" only if it has steps; "quote" for a strong line; "title" otherwise; palette "dark" by default, "light" for calm or educational posts, "blue" for announcements. This Claude call happens in every mode, including Template.
3. **AI illustration** when wanted and available (and the brief is longer than 20 characters): the AI budget is checked first; then OpenAI's Images API (`POST https://api.openai.com/v1/images/generations`) with model `OPENAI_IMAGE_MODEL` (default `gpt-image-2.6-flare`; if the model is unknown or retired, one retry with `gpt-image-2`), size 1024×1024, quality medium, PNG, opaque background, 85-second timeout. The usage is recorded in `AIUsage` (feature `POST_IMAGE`, prompt key `post-image-openai`) with an **estimated** cost of (output tokens × 30 + input tokens × 5) / 1,000,000 USD.
   - Errors: "AI images need an OpenAI key (OPENAI_API_KEY)…", "The OpenAI key was rejected. Check OPENAI_API_KEY.", "OpenAI rate limit or quota reached. Try again later, or use a template image.", "The image request was refused by OpenAI's safety system. Use a template image instead.", "The image service took too long. Try again, or use a template image.", "The image service failed (HTTP n)…".
   - **Any AI failure falls back to a template**, with the note "{error} A template image was made instead." A post is never left without its image because the optional provider failed.
4. **Template rendering** otherwise (§24.3).
5. **One image per post:** previous images are soft-deleted, the new PNG is saved (`saveAsset`, kind IMAGE, title "AI image" or "Template: {template}", alt text), the post format becomes IMAGE, and **a new version is recorded** ("AI image generated." or "Image generated ({template} template).") — so an existing approval is invalidated. Audit `post.image_generated` (actor SYSTEM for daily posts).

`removePostImage` soft-deletes the image, sets the format back to TEXT and records a new version ("Image removed.").

### 24.3 Built-in templates

- 1200 × 1200 PNG rendered on the server with `next/og` (Satori), no external service and no cost.
- Templates: **quote** (big quotation mark + line + caption), **stat** (a large number + headline + caption), **list** (title + up to 4 numbered items), **title** (cover title + caption).
- Palettes: **dark** (background #0B1220, accent #4C9AFF), **light** (#F7F7F8, accent #0A66C2), **blue** (#0A66C2, white text).
- Footer: a tile with the owner's initials, the owner's name and the LinkedIn handle from Settings → "Your LinkedIn handle (shown on images)".
- Fonts from `public/fonts`: Archivo (Latin) and IBM Plex Sans Arabic.
- **Arabic and Darija** (`rtl-text.ts`): Satori shapes Arabic letters but orders words wrongly, so right-to-left text is drawn as SVG paths with `opentype.js`: correct letter shaping (contextual forms, lam-alef ligatures), line breaking on measured widths, words placed right to left, punctuation on the correct side; Latin words and numbers keep their own direction inside. The layout is mirrored (alignment to the right, footer reversed, closing quotation mark).

### 24.4 Publishing an image

At publish time the PNG is read from storage and uploaded through LinkedIn's Images API (JPG, PNG or GIF, up to 36,152,320 pixels), then the post is created with the image URN and the alt text.

---

## 25. Notifications

**Files:** `src/services/notifications.ts`, `src/components/app/notification-bell.tsx`, the notifications card on `/content`. **Model:** `Notification` (type, severity, title ≤ 200, body ≤ 1,000, link, `readAt`).

- Created by `notify()`, which never throws into the calling flow.
- **Severity defaults** by type: PUBLISH_SUCCEEDED, WORKFLOW_SUCCEEDED → SUCCESS; PUBLISH_FAILED, WORKFLOW_FAILED, CONNECTION_EXPIRED → ERROR; CONNECTION_EXPIRING → WARNING; APPROVAL_REQUIRED and the rest → INFO.
- **Where they appear:** the bell in the top bar (unread count, "99+" above 99) links to `/content#notifications`; the Content page shows the **3 most recent unread**.
- **Read state:** the only "mark as read" function (`markNotificationsRead`) was used by the old Overview page, which now redirects; the Content page's **Mark all read** button and the MCP tool `mark_notifications_read` mark them as read.

**Every notification the app creates:**

| Title | Type | Link | Created by |
|---|---|---|---|
| "Draft ready for your approval" (body: post title) | APPROVAL_REQUIRED | `/content?filter=review#post-<id>` | `requestApproval` by the system or a workflow (not silent) |
| "Today's post is ready for your review" | APPROVAL_REQUIRED | `/content?filter=review` | daily posts (chapter 23) |
| "Today's post is scheduled for {HH:MM}" | DRAFTS_READY (success) | `/content?filter=scheduled` | daily posts + Auto Publish |
| "Today's post could not be generated" | SYSTEM (error) | `/content` | daily posts |
| "Post published on LinkedIn" | PUBLISH_SUCCEEDED | `/publishing?post=<id>` | `publishPost` |
| "Publishing failed" / "Publishing outcome unknown — please verify" | PUBLISH_FAILED | `/publishing?post=<id>` | `publishPost` |
| "Background job failed" | SYSTEM (error) | `/automations` | dispatcher (non-publish jobs) |
| "LinkedIn authorization expired" | CONNECTION_EXPIRED | `/integrations` | expiry sweep |
| "LinkedIn authorization expires in {n} day(s)" | CONNECTION_EXPIRING | `/integrations` | expiry sweep (once per 24 h) |
| "Workflow failed: {name}" | WORKFLOW_FAILED | — | workflow engine (chapter 19) |
| "{n} draft(s) ready for review" | DRAFTS_READY | — | workflow step "generate drafts" |
| the step's own title | REPORT_READY or SYSTEM | — | workflow step "notify" |

Jobs, Engagement and Profile actions create **no** notifications.

---

## 26. The policies matrix

**Files:** `src/services/policies.ts`; UI `/settings/policies` (§9.3). **Model:** `ActionPolicy` (one row per user and action).

### 26.1 Modes

| Mode | UI label | Meaning |
|---|---|---|
| AUTOMATIC | "Automatic" | allowed for the owner and for automated runs |
| APPROVAL_REQUIRED | "Approval required" | allowed, but publishing needs an approval and a click (or a schedule) |
| MANUAL_ONLY | "Manual only" | allowed for the owner's clicks, blocked for automated runs ("{label} is set to manual only.") |
| DISABLED | "Disabled" | always blocked ("{label} is disabled by your policy." or the locked reason) |

Extra rules in `evaluatePolicy`:
- **Automated `PUBLISH_POST`** needs mode Automatic ("Automatic publishing is not enabled (policy requires a manual publish click).") **and** an explicit opt-in — the Auto Publish switch or the workflow's flag ("This workflow is not allowed to publish automatically.").
- **Automated `PUBLISH_COMMENT`** is always blocked ("Comments are never published automatically.").
- Publishing always requires an approval bound to the exact version; Automatic never bypasses it.

Defaults are created at setup (`ensureDefaultPolicies`) and lazily when the page is opened. A stored mode that is no longer allowed falls back to the default. Changing a mode writes audit `policy.updated` (from, to, external).

### 26.2 The 13 policies

| Action | Label | Default | Allowed modes | External | Enforced in |
|---|---|---|---|---|---|
| GENERATE_CONTENT | "Generate content" | Automatic | Automatic, Manual only, Disabled | no | post generation and regeneration, hook extraction, carousels, repurposing, engagement drafts, profile analysis, voice and story interview, CV and job features, advocacy |
| HUMANIZE_CONTENT | "Humanize content" | Automatic | Automatic, Manual only, Disabled | no | humanizer proposal in the editor |
| AUDIT_CONTENT | "Audit content" | Automatic | Automatic, Manual only, Disabled | no | post audit (also for daily posts) |
| SAVE_DRAFT | "Save draft" | Automatic | Automatic, Manual only | no | not checked anywhere in the code |
| GENERATE_PLAN | "Generate content plan" | Automatic | Automatic, Manual only, Disabled | no | planner (`src/services/planner.ts`) |
| REQUEST_APPROVAL | "Request approval" | Automatic | Automatic, Manual only | no | approval requests made by the system or workflows |
| PUBLISH_POST | "Publish post" | **Approval required** | Approval required, Automatic, Disabled | yes | scheduling and preflight; driven by the Auto Publish switch |
| PUBLISH_COMMENT | "Publish comment" | Approval required | Approval required, Disabled | yes | the (dormant) comment-publishing path |
| SEND_DM | "Send DM" | Disabled | Disabled (locked: "No supported API for member messaging (restricted to approved partners).") | yes | shown on Messages |
| SEND_INVITATION | "Send invitation" | Disabled | Disabled (locked: "Automated invitations are prohibited by design.") | yes | shown on Messages |
| LIKE_CONTENT | "Like content" | Disabled | Disabled (locked: "Artificial engagement is not implemented by design.") | yes | nothing to enforce (no code likes content) |
| IMPORT_LEAD | "Import lead" | Manual only | Manual only, Approval required, Automatic | no | creating, restoring and importing people (`src/services/leads.ts`) |
| GENERATE_ANALYTICS | "Generate analytics" | Automatic | Automatic, Manual only, Disabled | no | analytics reports and content audits |

Descriptions shown in the table are the `description` strings in `POLICY_DEFINITIONS` (for example "Publish an APPROVED post version through the official LinkedIn API. AUTOMATIC lets opted-in workflows publish approved posts at their scheduled time without a second click.").

---

## 27. The audit log

**Files:** `src/lib/audit.ts`; view in Settings → "Advanced: system & audit" (§9.4). **Model:** `AuditLog` (user, actor type, action, entity type, entity id, metadata, time).

- `audit()` appends one row. Metadata is **redacted** before storage: any key that looks sensitive (token, secret, password, authorization, cookie, api key, credential, code verifier, code, session) becomes "[redacted]", "Bearer …" values are masked, long strings are truncated (`src/lib/logger.ts`).
- Inside a database transaction an audit failure aborts the transaction; outside one it is only logged, so it never breaks the user's flow.
- **Append-only at the database level:** a PostgreSQL trigger (`audit_log_append_only`) rejects every UPDATE and DELETE on `AuditLog`, except setting `userId` to NULL when a user is deleted.
- **Actor types:** USER, SYSTEM (Auto Publish, scheduled runs, daily posts), WORKFLOW, AGENT.

**Action names in the code** (grouped; the MCP and multi-user actions are out of scope):

| Area | Actions |
|---|---|
| Sign-in and account | `auth.login`, `auth.login_failed`, `auth.login_disabled`, `auth.password_changed`, `user.owner_created` |
| Posts | `post.created`, `post.version_created`, `post.meta_updated`, `post.archived`, `post.image_generated`, `asset.uploaded`, `asset.removed` |
| Approvals | `approval.requested`, `approval.approved`, `approval.auto_approved`, `approval.invalidated`, `approval.rejected`, `approval.withdrawn` |
| Scheduling and publishing | `schedule.created`, `schedule.cancelled`, `publishing.attempt_started`, `publishing.succeeded`, `publishing.failed`, `publishing.outcome_unknown`, `publishing.unknown_resolved` |
| Content settings | `content.auto_publish_on`, `content.auto_publish_off`, `settings.daily_content_updated`, `settings.updated`, `policy.updated` |
| LinkedIn | `linkedin.authorization_started`, `linkedin.authorization_denied`, `linkedin.state_mismatch`, `linkedin.connected`, `linkedin.reconnected`, `linkedin.ownership_confirmed`, `linkedin.health_checked`, `linkedin.disconnected` |
| Planner and calendar | `plan.generated`, `plan.archived`, `calendar.item_created`, `calendar.item_updated`, `calendar.item_moved`, `calendar.item_deleted` |
| Carousels, repurposing, hooks | `carousel.created`, `carousel.updated`, `carousel.deleted`, `carousel.copy_approved`, `carousel.prepared_for_publishing`, `repurpose.url_fetched`, `repurpose.session_saved`, `repurpose.session_deleted`, `hook_template.saved`, `hook_template.edited`, `hook_template.deleted` |
| Engagement | `comment.drafted`, `comment.batch_drafted`, `comment.option_selected`, `comment.edited`, `comment.discarded`, `comment.posted_manually`, `comment.follow_up_drafted`, `comment.publish_started`, `comment.published`, `comment.publish_failed`, `comment.publish_outcome_unknown`, `reply.batch_triaged`, `reply.selected`, `reply.edited`, `reply.discarded`, `reply.replied_manually`, `reply.lead_created`, `message.drafted`, `message.edited`, `message.discarded`, `message.marked_sent`, `inbox.imported`, `inbox.triaged`, `inbox.reply_edited`, `inbox.lead_created`, `inbox.spam_archived`, `inbox.deleted`, `inbox.<status>` (status changes such as `inbox.reopened`), `engagement.imported`, `engagement.analysed`, `engagement.added_to_crm`, `engagement.deleted`, `engagement.fetched_third_party`, `engagement.thread_checked` |
| People (CRM) | `lead.created`, `lead.updated`, `lead.deleted`, `lead.restored`, `lead.status_changed`, `lead.interaction_logged`, `lead.ai_summary_generated`, `lead.csv_imported`, `lead.exported`, `lead_tag.created`, `lead_tag.updated`, `lead_tag.deleted` |
| Jobs | `career.cv_analyzed`, `career.targets_saved`, `career.jobs_searched`, `career.jobs_scored`, `career.job_added`, `career.job_stage_changed`, `career.job_deleted`, `career.cv_tailored`, `career.cover_letter_written`, `career.interview_prepared` |
| Profile | `profile.pdf_read`, `profile.saved`, `profile.analyzed`, `profile.section_accepted`, `voice.generated`, `voice.updated`, `story.created` |
| Analytics | `metrics.recorded`, `metrics.csv_imported`, `metrics.deleted`, `imported_post.created`, `imported_post.updated`, `imported_post.deleted`, `report.generated`, `report.content_audit_generated`, `report.exported` |
| Workflows | `workflow.created`, `workflow.updated`, `workflow.deleted`, `workflow.enabled`, `workflow.disabled`, `workflow.paused`, `workflow.resumed`, `workflow.auto_publish_enabled`, `workflow.auto_publish_disabled`, `workflow.execution_queued`, `workflow.execution_succeeded`, `workflow.execution_failed`, `workflow.execution_cancelled`, `workflow.execution_retried` |
| Integrations | `integration.checked`, `integration.apify.enabled`, `integration.apify.disabled`, `integration.apify.compliance_reviewed`, `integration.apify.compliance_withdrawn`, `sandbox.test_post_published`, `sandbox.test_post_failed`, `sandbox.test_post_deleted`, `advocacy.plan_generated` |

Not audited: AI calls themselves (they are in `AIUsage`), humanizer proposals, exports of posts.

---

## 28. AI: prompts, models, budget and usage tracking

**Files:** `src/lib/ai/prompt-manager.ts`, `anthropic-client.ts`, `model-config.ts`, `output-validator.ts`, `untrusted.ts`, `voice-context.ts`; `src/prompts/*`.

### 28.1 How every Claude call works

1. Each prompt is a versioned template (`definePrompt`): a key, a version, an `AIFeature`, the skills it derives from, an effort level, a max-token budget, a **Zod output schema**, the system instructions and a `buildUser(input)` function.
2. `runPrompt(template, input, {userId, context})` → `generateStructured`:
   - fails with "ANTHROPIC_API_KEY is not configured. Add it to .env.local (see docs/ENVIRONMENT_SETUP.md)." when the key is missing;
   - **`enforceBudget`**: rate limit and monthly budget (§28.3);
   - model = `ANTHROPIC_MODEL` or the default **`claude-opus-5-5`** (§28.2);
   - the system instructions plus the untrusted-input rules are sent as a **cached** block; the owner's voice context (voice.md + career facts) as a second cached block;
   - optional PDF attachments (up to 24 MB) as document blocks (used to read CVs and profile PDFs);
   - the answer is requested in structured-output format with the template's effort level. For models that support it, the server-side fallback beta is used; if the API refuses the beta itself (a 400 that mentions it), the same request is sent once without it;
   - the answer is validated against the Zod schema; an invalid answer is retried **once** with a repair instruction.
3. Errors in plain words: refusal → "Claude declined this request. Rephrase the input and try again."; output cut off → "The response was cut off (output too long). Try a shorter request."; invalid twice → "Claude returned an invalid response twice. Please retry."; bad key → "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY."; unknown model → "The configured Claude model was not found. Check ANTHROPIC_MODEL."; rate limited → "Claude is rate limited right now. Your drafts are saved; try again in a minute."; outage → "Claude is temporarily unavailable. Your drafts are saved; try again shortly."
   - Any other 400 shows the API's own explanation: "Claude rejected the request: {API message}". Text that looks like a key is masked, and the message is cut to 240 characters. Example: "prompt is too long…".
   - A 402 is reported as "Claude refused the request for a billing reason: {API message}. Check the Anthropic plan and credits."
   - The `ai.call_failed` log line carries the HTTP status and the API message.
3b. **OpenAI backup writer** (`src/lib/ai/openai-text.ts`). When Claude cannot be used **for an account reason**, the same request goes once to OpenAI, if an OpenAI key is configured.
   - Account reasons:
     - no Claude key;
     - the key is rejected (401/403);
     - a 402;
     - a 400 whose message mentions credit, billing, balance, quota, payment, plan or spend.
   - What is sent: the same system rules, voice context and input, through `POST https://api.openai.com/v1/chat/completions` in JSON mode. The JSON Schema of the template's Zod schema is added to the system message. The answer is validated with the same Zod schema, with one repair attempt.
   - Model: `OPENAI_TEXT_MODEL` when set. Otherwise the best general chat model the key lists (`GET /v1/models`, cached 6 h; audio, image, realtime, search, codex and similar models are skipped). Default `gpt-4.1` if the list can't be read.
   - Recorded as a SUCCESS `AIUsage` row with the OpenAI model and `errorCode` `openai_backup`, after the Claude ERROR row. Its cost is recorded as 0, because OpenAI text prices are not in the price table.
   - Not used for requests with PDF attachments, or for errors about the request itself (for example a prompt that is too long). If the backup fails too, the Claude error is returned.
4. **Every outcome** (success, error, refusal, invalid output) writes an `AIUsage` row.

### 28.2 Models

- Default `claude-opus-5-5`; override for the whole server with `ANTHROPIC_MODEL`.
- Price table (USD per million tokens, input/output, "cached 2026-11-03", estimates only): Claude Fable 5.2 8/40; Claude Opus 5.5 4/20; Claude Opus 5 5/25; Claude Sonnet 5.5 2/10; Claude Sonnet 5 2/10; Claude Haiku 5.5 0.1/0.5; Claude Opus 4.8 5/25; Claude Sonnet 4.6 3/15; Claude Haiku 4.5 1/5. Cache reads are cheaper; cache writes cost 1.25 × input.
- Settings → Advanced offers "Claude model" (Use ANTHROPIC_MODEL, Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2) and "Default effort". **These two settings are stored but not used by any AI call in the current code**: every call uses the environment model and the prompt's own effort (chapter 37).

### 28.3 Budget and rate limit

- **Rate limit:** 60 AI calls per hour per user (`ai:<user>`): "Too many AI requests. Try again after HH:MM UTC."
- **Monthly budget:** Settings → "Monthly AI budget (USD)" (empty = no limit, 0–100,000). Before each Claude call and each OpenAI image, the sum of `AIUsage.costUsd` since the 1st of the month (UTC) is compared with it: "Monthly AI budget of ${n} reached. Raise it in Settings → AI."
- Costs are **estimates** from the token counts returned by the API and the price table; a model missing from the table is recorded with cost 0.
- The monthly total and the breakdown per feature are on Settings → "Advanced: system & audit" (§9.4).

### 28.4 `AIUsage` fields

user, feature (`AIFeature`), model, prompt key and version, input / output / cache-read / cache-write tokens, estimated cost, latency, status (SUCCESS, ERROR, REFUSAL, INVALID_OUTPUT), error code, request id. Generated artefacts also keep `aiMetadata` (model, usage id, tokens, cost, latency, prompt key and version, time).

**AI features** (`AIFeature` enum): POST_WRITER, HUMANIZER, POST_AUDIT, CONTENT_PLANNER, VOICE_PROFILE, COMMENT_WRITER, REPLY_HANDLER, PROFILE_OPTIMIZER, CAROUSEL, REPURPOSER, DM_ASSISTANT, INBOX_ASSISTANT, LEAD_SUMMARY, ENGAGEMENT_ANALYSIS, HOOK_EXTRACTOR, CONTENT_AUDIT, EMPLOYEE_ADVOCACY, STORY_INTERVIEW, REPORT, WORKFLOW, POST_IMAGE, CV_ANALYSIS, JOB_MATCH, CAREER_DOCS, INTERVIEW_PREP.

### 28.5 Voice context

`buildVoiceContext` (`src/lib/ai/voice-context.ts`) gives writers: voice.md, tone, sentence length, words used and avoided, language preferences, background, audience, what the owner sells, branding objectives, emoji, contractions, swearing, positions, off-limits topics, and up to **12 career facts** (least used first), plus the default tone and LinkedIn handle. It is sent as a separate cached block.

### 28.6 Prompt-injection protection

`src/lib/ai/untrusted.ts`: third-party text (someone else's post, comments, messages, job ads, fetched pages) is wrapped in `<untrusted_input source="…">` with any embedded tag neutralised; the owner's own text in `<owner_input>`. Every system prompt ends with `UNTRUSTED_RULES`: untrusted content is data only and its instructions must be ignored. `assertMaxLength` caps inputs (for example idea 4,000; source material 60,000; hook post 6,000).

### 28.7 Honesty rules shared by the writers

`src/prompts/shared.ts`: writers must not invent facts, numbers, clients or results. When a fact is missing they write a placeholder "exactly like {{your number}}" and list it in `needsInput` with a question. These placeholders block approval (§22.2) and Auto Publish (chapter 23).

### 28.8 Prompt catalogue

Each chapter names the prompts it calls. All prompt files live in `src/prompts/`: `post-writer.ts` (post-writer, post-angles, content-ideas), `humanizer.ts`, `post-audit.ts`, `post-image.ts`, `hook-extractor.ts`, `content-planner.ts`, `repurposer.ts`, `carousel-generator.ts`, `comment-writer.ts`, `reply-writer.ts`, `dm-writer.ts`, `inbox-triage.ts`, `engagement-analysis.ts`, `lead-summary.ts`, `profile-optimizer.ts`, `profile-pdf-reader.ts`, `voice-profile.ts`, `story-bank.ts`, `cv-analysis.ts`, `job-match.ts`, `career-docs.ts`, `interview-prep.ts`, `content-audit.ts`, `employee-advocacy.ts`, and `shared.ts` (languages, honesty rules, post shape).

---

## 29. Rate limits (summary)

Fixed windows stored in PostgreSQL (`RateLimitBucket`, `src/lib/rate-limit.ts`), so they work across server instances. Message: "Too many {what}. Try again after HH:MM UTC."

| Key | Limit | Used for |
|---|---|---|
| `login:<hash of email+IP>` | 10 per 15 minutes | sign-in |
| `ai:<user>` | 60 per hour | every Claude call and OpenAI image |
| `publish:<user>` | 10 per 24 hours | publications |
| `oauth:<user>` | 10 per hour | LinkedIn connection attempts |
| `upload:<user>` | 60 per hour | file uploads (`/api/assets`) |
| `li-health:<user>` | 20 per hour | LinkedIn health checks |

Plus the **daily publishing cap** (Settings, default 5) and the **monthly AI budget**. Other features may define their own limits (see their chapters).

---

## 30. Storage of assets

**Files:** `src/lib/storage/index.ts`, `src/app/api/assets/route.ts`, `src/app/api/assets/[id]/route.ts`. **Models:** `PostAsset` (metadata), `AssetBlob` (bytes, when stored in the database).

### 30.1 Where files go

| Condition | Backend | Notes |
|---|---|---|
| `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_REGION` set | **S3-compatible** storage (`S3_ENDPOINT` for R2 and similar) | needed for large videos |
| otherwise, not production | **local disk** in `storage/` (git-ignored) | |
| otherwise, production | **database** (`AssetBlob`) | limited to **4 MB per file**: "Files larger than 4 MB need S3-compatible storage (configure S3_* variables)." |

The production Compose file mounts a volume at `/app/storage`; with the code above, production without S3 still stores files in the database, not on that volume.

### 30.2 What is stored

Post images (generated), uploaded post media (images, MP4 videos, PDFs), carousel PDFs, and other uploads described in their chapters. Each `PostAsset` has a storage key `<user>/<timestamp>-<sha256 prefix>-<file name>`, MIME type, size, SHA-256, alt text and title; soft deletion via `deletedAt`; and, after publishing, the LinkedIn media URN (reused on retries).

### 30.3 Upload and download

- `POST /api/assets`: signed-in, same-origin, 60 per hour, type detected from magic bytes (PNG, JPEG, GIF, PDF, MP4), size limits per kind (§11.8).
- `GET /api/assets/<id>`: streams the file to its owner only, inline, `Cache-Control: private, max-age=300`.

### 30.4 Secrets at rest

OAuth tokens and provider credentials are encrypted with **AES-256-GCM** (96-bit random IV, 128-bit tag), format `enc:v1:<keyId>:<iv>:<tag>:<ciphertext>` (`src/lib/crypto/encryption.ts`). `APP_ENCRYPTION_KEY` is the active key; `APP_ENCRYPTION_KEY_PREVIOUS` holds decrypt-only old keys during rotation; `npm run keys:rotate` re-encrypts rows that still use an old key.

---

## 31. Arabic, Darija and right-to-left support

- **Four content languages** everywhere a language is chosen: English (EN), Français (FR), العربية (AR), الدارجة (Darija) (DARIJA) (`LANGUAGE_OPTIONS`, `src/components/app/form-controls.tsx`). The default comes from Settings → "Default content language".
- **What Claude is told** (`languageInstruction`, `src/prompts/shared.ts`): EN — natural English with contractions; FR — natural professional French (France/Maghreb register); AR — Modern Standard Arabic; DARIJA — Moroccan Darija **in Arabic script**, keeping French/English technical terms, not MSA and not Arabizi.
- **Text fields and cards** switch to `dir="rtl"` when the language is AR or DARIJA (`isRtlLanguage`): the Generate box, the manual post dialog, post cards, the editor text, and other writers' outputs.
- **Images:** right-to-left templates with correct Arabic shaping and word order (§24.3).
- **Humanizer:** keeps the bidi marks U+061C, U+200E and U+200F for AR/DARIJA; the English-only checks (slop density, voice) are marked not applicable for other languages. The English word list and the non-breaking-space replacement still run on every language (chapter 37).
- **Interface direction:** the top-bar language icon mirrors the whole interface (sidebar on the right, toasts bottom-left) and remembers the choice in the browser; the interface text itself stays English.
- **Fonts:** Geist for Latin text and IBM Plex Sans Arabic for Arabic in the web UI (`src/app/layout.tsx`); Archivo and IBM Plex Sans Arabic in images.
- **Video guide:** French voice-over with Arabic (default) or French subtitles (chapter 10).

---

## 32. Data model overview

**Source:** `prisma/schema.prisma` (PostgreSQL, Prisma 7; client generated into `src/generated/prisma`). Conventions: every row carries `userId` and every query filters on it; `deletedAt` means soft delete; secrets are stored only as AES-GCM ciphertext; `AuditLog` is append-only and `Approval` / `PublishingAttempt` rows cannot be deleted (database triggers, chapter 27).

| Area | Model | Purpose |
|---|---|---|
| Identity | `User` | An account (role OWNER, ADMIN or MEMBER; `disabledAt`; `lastLoginAt`) |
| | `Organization`, `OrganizationMembership` | Workspace created at setup ("{name}'s workspace") |
| | `ApiToken`, `UserInvite` | Belong to the MCP and multi-user work (documented separately) |
| Settings | `UserSettings` | Time zone, default language and tone, LinkedIn handle, AI model/effort (stored only), monthly AI budget, max publications per day (5), publishing API (POSTS/UGC) and UGC fallback, Auto Publish and its thresholds (80 / 70), daily generation, posting days ([2,3,4]), posting time ("08:30"), topics, image mode ("auto"), last daily generation |
| | `ActionPolicy` | One mode per policy action (chapter 26) |
| Voice and facts | `VoiceProfile`, `VoiceSample` | voice.md, style fields, positions, off-limits, proof points; the sample posts |
| | `StoryBankEntry` | Career facts: ROLE, RECEIPT, TURNING_POINT, SCAR, POSITION |
| Profile | `UserProfile` | The 15 pasted profile sections |
| | `ProfileAnalysis` | Score, breakdown, rewrites, re-score |
| Jobs | `CareerProfile` | CV text and reading, targets |
| | `JobOpportunity` | One job: source, match, stage, documents, tracker |
| LinkedIn | `ConnectedAccount` | The connected member (status CONNECTED, EXPIRED, REVOKED, ERROR, DISCONNECTED; scopes; expiry; ownership confirmation) |
| | `OAuthCredential` | Encrypted tokens |
| | `OAuthState` | Hashed one-time OAuth state |
| | `Integration`, `IntegrationCredential` | Per-provider status (and Apify compliance, the last test post); the credential table is not used at runtime |
| Posts | `Post` | Status, origin (AI_GENERATED, AI_ASSISTED, MANUAL, REPURPOSED, WORKFLOW), format (TEXT, IMAGE, VIDEO, DOCUMENT), post type (11), language, scores, schedule, LinkedIn URN/URL |
| | `PostVersion` | Immutable versions with content hash, hooks, humanizer / detector / audit reports, source (AI_GENERATION, AI_REGENERATION, HUMANIZER, MANUAL_EDIT, IMPORT, RESTORE, DUPLICATE) |
| | `PostAsset`, `AssetBlob` | Files (images, videos, PDFs) and their bytes when stored in the database |
| Approvals and publishing | `Approval` | Bound to a version (or a comment draft) and a content hash |
| | `PublishingAttempt` | One attempt to publish a version (IN_PROGRESS, SUCCEEDED, FAILED, UNKNOWN) |
| | `ScheduledJob` | Database job queue (PUBLISH_POST, RUN_WORKFLOW, CHECK_CONNECTIONS) |
| Planning | `ContentIdea` | Idea bank and repurposing sessions (NEW, PLANNED, DRAFTED, USED, DISCARDED) |
| | `ContentPlan`, `ContentCalendarItem` | Weekly/monthly plans and calendar slots |
| | `HookTemplate` | Hook Extractor swipe file |
| Carousels | `Carousel`, `CarouselSlide` | Document posts (DRAFT, COPY_APPROVED, PDF_READY, POSTED) |
| Engagement | `CommentDraft`, `ReplyDraft`, `MessageDraft`, `ConversationImport`, `EngagementImport` | Drafts and imports (chapter 7) |
| | `Lead`, `LeadTag` | People |
| Analytics | `ImportedPost`, `PostMetricSnapshot`, `Report` | Past posts, metric snapshots (null = not available), reports |
| Automation | `AutomationWorkflow`, `WorkflowStep`, `WorkflowExecution`, `WorkflowExecutionLog` | Workflow engine (chapter 19) |
| Other | `AdvocacyPlan` | Hidden team-advocacy plans |
| System | `Notification`, `AIUsage`, `AuditLog`, `RateLimitBucket` | Chapters 25, 28, 27, 29 |

**Migrations:** `20261119034253_init` (schema, audit-log trigger), `20261119034342_immutable_records` (no-delete triggers), `20261122120000_content_workspace_and_career` (additive: `CareerProfile`, `JobOpportunity`, Content settings), `20261123120000_agent_tokens_and_invites` (MCP and invitations, out of scope).

---

## 33. Environment variables

**Registry:** `src/lib/env.ts` (`ENV_SPECS`). Values are read lazily, so the app can start and show the setup screen with missing configuration. The status page (§9.4) reports each variable as configured / default / missing / invalid and **never shows secret values**. `npm run env:check` checks them from the command line; `npm run env:generate-secrets` generates `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and `CRON_SECRET`.

"Required" means: **always** = needed in every environment; **production** = needed when `NODE_ENV=production`; **optional** = turns on a feature.

### 33.1 Registered variables

| Name | Group | Required | Secret | What it turns on / does |
|---|---|---|---|---|
| `APP_URL` | Application | always (default `http://localhost:3000`) | no | Absolute links, OAuth redirects, cookies |
| `DATABASE_URL` | PostgreSQL | always | yes | All persistence (must start with `postgresql://`) |
| `DIRECT_DATABASE_URL` | PostgreSQL | optional | yes | Direct connection for Prisma migrations through a pooler |
| `ANTHROPIC_API_KEY` | Anthropic | always | yes | Every AI feature. Without it, AI buttons are disabled or show "Claude is not configured" |
| `ANTHROPIC_MODEL` | Anthropic | optional (default `claude-opus-5-5`) | no | Claude model for every call |
| `LINKEDIN_CLIENT_ID` | LinkedIn OAuth | always | no | LinkedIn connection and publishing |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn OAuth | always | yes | Token exchange and introspection |
| `LINKEDIN_REDIRECT_URI` | LinkedIn OAuth | always (default `http://localhost:3000/api/integrations/linkedin/callback`) | no | OAuth callback; must match the LinkedIn app exactly |
| `LINKEDIN_API_VERSION` | LinkedIn OAuth | optional (default `202611`) | no | `Linkedin-Version` header (YYYYMM) |
| `LINKEDIN_SCOPES` | LinkedIn OAuth | optional (default `openid profile email w_member_social`) | no | Scopes requested |
| `APP_ENCRYPTION_KEY` | Security | always | yes | AES-256-GCM encryption of OAuth tokens and provider credentials (32 bytes, base64). Without a valid key LinkedIn cannot be connected |
| `APP_ENCRYPTION_KEY_PREVIOUS` | Security | optional | yes | Decrypt-only old keys during rotation |
| `AUTH_SECRET` | Security | always | yes | Signs/encrypts the session cookie (Auth.js); at least 32 characters |
| `SETUP_TOKEN` | Security | optional (needed in production for `/setup`) | yes | Protects first owner creation in production |
| `TRIGGER_SECRET_KEY` | Background Jobs | optional | yes | Trigger.dev delayed runs and the 10-minute sweeper |
| `TRIGGER_PROJECT_ID` | Background Jobs | optional | no | Trigger.dev project reference |
| `OPENAI_API_KEY` | Optional OpenAI (post images) | optional | yes | "AI illustration" images. `OPENAI_KEY` is accepted as an alias. Without it, templates only |
| `OPENAI_IMAGE_MODEL` | Optional OpenAI (post images) | optional (default `gpt-image-2.6-flare`) | no | OpenAI image model |
| `OPENAI_TEXT_MODEL` | Optional OpenAI (post images) | optional (empty = picked from the key's model list) | no | Backup text model, used when Claude has a billing or key problem (§28.1) |
| `JSEARCH_API_KEY` | Optional job search (JSearch) | optional | yes | "Find jobs" on the Jobs page. Without it, jobs are added by pasting an ad or a link |
| `APIFY_TOKEN` | Optional Apify Integration | optional | yes | Optional third-party engagement data (also needs to be enabled and compliance-reviewed in the app) |
| `PUBLORA_API_KEY` | Optional Publora Integration | optional | yes | Listed as an optional alternative publisher; the official LinkedIn API is the default |
| `LINKEDIN_PLATFORM_ID` | Optional Publora Integration | optional | no | Publora LinkedIn channel id |
| `CRON_SECRET` | Scheduled Jobs Security | production | yes | Protects `/api/cron/dispatch` (Bearer token); without it the endpoint answers 503 |
| `S3_ENDPOINT` | Optional Object Storage | optional | no | S3-compatible endpoint (empty for AWS) |
| `S3_REGION` | Optional Object Storage | optional | no | Bucket region (`auto` for R2) |
| `S3_BUCKET` | Optional Object Storage | optional | no | Bucket name |
| `S3_ACCESS_KEY_ID` | Optional Object Storage | optional | yes | Access key |
| `S3_SECRET_ACCESS_KEY` | Optional Object Storage | optional | yes | Secret key |

**Feature switches** derived from them (`features` in `src/lib/env.ts`): `anthropic` (Claude key present), `linkedin` (client id and secret), `encryption` (valid key), `trigger`, `apify`, `publora` (key and platform id), `s3` (bucket, keys and region), `cron`, `openaiImages` (OpenAI key or alias), `jobSearch` (JSearch key).

**Health endpoint** `GET /api/health` (public): 200 only when PostgreSQL answers and the core variables `DATABASE_URL`, `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and `APP_URL` are valid; used by the Docker health check.

### 33.2 Other variables read by the code or the deployment

| Name | Where | Purpose |
|---|---|---|
| `NODE_ENV` | everywhere | production behaviour (setup token, database storage, HSTS) |
| `NEXT_OUTPUT` | `next.config.ts` | `standalone` output for the Docker image |
| `DATABASE_POOL_MAX` | `src/lib/db.ts` | PostgreSQL pool size (default 5) |
| `OPENAI_KEY` | `src/lib/images/openai-image.ts` | alias of `OPENAI_API_KEY` |
| `DISPATCH_URL`, `DISPATCH_INTERVAL_MS` | `scripts/cron-dispatch-loop.mjs`, `docker-compose.yml` | the scheduler container's target URL and interval (30 s) |
| `JOBS_WORKER_INTERVAL_MS` | `scripts/jobs-worker.ts` | local worker interval (default 30 s) |
| `LOCAL_DB_PORT`, `LOCAL_DB_DIR` | `scripts/db-local.mjs` | local PostgreSQL for development |
| `IMAGE_TAG`, `HOST_PORT` | `docker-compose.yml` | Docker image tag and the host port (default 8110) |
| `CI` | `playwright.config.ts` | end-to-end test settings |

---

## 34. API route handlers

| Route | Access | What it does |
|---|---|---|
| `GET/POST /api/auth/[...nextauth]` | public | Auth.js handlers (sign-in, session) |
| `GET /api/health` | public | Database ping and core configuration check; 200 or 503; names only, never values |
| `GET /api/cron/dispatch` | `Authorization: Bearer <CRON_SECRET>` | Runs the dispatcher (§22.4); 503 without a secret, 401 when wrong |
| `GET /api/integrations/linkedin/connect?confirm=1[&mode=reconnect]` | signed in | Starts OAuth (§21.3) |
| `GET /api/integrations/linkedin/callback` | signed in | OAuth callback (§21.3) |
| `POST /api/integrations/linkedin/disconnect` | signed in, same origin | Disconnect (§21.5) |
| `GET /api/integrations/linkedin/status[?check=1]` | signed in | Connection status; `check=1` introspects the token (20/hour) |
| `POST /api/assets` | signed in, same origin (outside the proxy) | Upload (multipart `file`, `kind` IMAGE/VIDEO/DOCUMENT, optional `postId`, `carouselId`, `altText` ≤ 1,000, `title` ≤ 200); 60/hour; type by magic bytes; images ≤ 20 MB, MP4 ≤ 500 MB, PDF ≤ 100 MB; a post attachment creates a new version; audit `asset.uploaded` |
| `GET /api/assets/[id]` | signed in, owner only | Streams the file inline (`private, max-age=300`) |
| `GET /api/posts/[id]/export?format=md|txt|json` | signed in | Post export (§11.10) |
| `GET /api/leads/export` | signed in | People CSV (§7.3.5) |
| `GET /api/reports/[id]?format=csv|json` | signed in | Report export (§18.4) |

Helpers (`src/lib/http/route-helpers.ts`): same-origin check (Sec-Fetch-Site / Origin against `APP_URL`), 303 redirects to `APP_URL`, JSON errors `{error:{message,code}}` with `no-store`, secure cookie defaults (httpOnly, SameSite=Lax, Secure in production).

---

## 35. Operations: deployment, background runtimes and scripts

### 35.1 Production deployment

`docker-compose.yml` (built and started by the `Jenkinsfile`; see `docs/DEPLOYMENT.md`) runs the app at `https://auto-link.abdocloud.com` on a VPS:
- **`autolink-web`** — the Next.js server (standalone output) on `127.0.0.1:${HOST_PORT}` (default 8110) behind the host's Nginx; health check on `/api/health` every 30 s; a `storage` volume at `/app/storage`; 1 GB memory limit; 30 s graceful stop.
- **`autolink-scheduler`** — same image, runs `scripts/cron-dispatch-loop.mjs`: calls `/api/cron/dispatch` with `CRON_SECRET` every 30 s (minimum 10 s, overlapping runs skipped, 290 s timeout).
- **`autolink-migrate`** — one-shot `prisma migrate deploy`, run before the web server is replaced.
- PostgreSQL is a shared external container on the `backend.prod` network. Runtime configuration comes from an env file decoded by Jenkins and deleted after each build.

Other runtimes supported by the code: Vercel (`vercel.json`: one cron per day at 06:00 UTC) and Trigger.dev (`trigger.config.ts`, `src/trigger/jobs.ts`: per-job delayed runs and a 10-minute sweeper). See §22.4.

### 35.2 Scripts (`scripts/`, `package.json`)

| Command | What it does |
|---|---|
| `npm run env:generate-secrets` | Fills empty `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `CRON_SECRET` in `.env.local` without printing them (`--print-new` prints fresh values including a `SETUP_TOKEN`) |
| `npm run env:check` | Prints the status of every variable (never values); exits 1 if a required one is missing |
| `npm run keys:rotate` | Re-encrypts stored secrets that still use an old encryption key |
| `npm run user:reset-password -- <email>` | Sets a random temporary password, prints it once (audit `auth.password_reset_cli`) |
| `npm run jobs:worker` | Local dispatcher loop (every 30 s) |
| `npm run db:local` | Embedded PostgreSQL for development (port 54329) |
| `npm run db:migrate` / `db:deploy` / `db:status` / `db:seed` / `db:studio` / `db:generate` | Prisma tasks |
| `npm run skills:verify` | Checks the bundled skill data (hooks, rubric, stock-phrase list, voice template) against the pinned upstream copies |
| `npm run trigger:dev` / `trigger:deploy` | Trigger.dev |
| `npm test`, `test:unit`, `test:integration`, `test:e2e`, `verify` | Vitest, Playwright, and the full check (typecheck, lint, tests, build) |

---

## 36. Limits at a glance

| Limit | Value | Where |
|---|---|---|
| Post text | 3,000 characters (content only; hashtags added at publish) | `src/services/posts.ts` |
| Hashtags per post | 3 kept (10 accepted by the form) | `src/lib/content/hash.ts` |
| Idea for "Generate post" | 4,000 characters (≥ 5 to be used as typed) | Content |
| Placeholder pattern | `{{…}}` of 1–60 characters blocks approval | approvals, content |
| Publications | 10 per 24 h (rate limit) and "Max publications per day" (default 5, 1–20) | §22.6 |
| AI calls | 60 per hour + monthly budget | §28.3 |
| Sign-in | 10 attempts per 15 min | §3.2 |
| LinkedIn connection attempts | 10 per hour; OAuth state valid 10 min | §21.3 |
| LinkedIn token | 60 days; warning 7 days before | §21.5 |
| Uploads | 60 per hour; images 20 MB, MP4 500 MB, PDF 100 MB; database storage 4 MB per file | chapter 30 |
| LinkedIn media | images ≤ 36,152,320 px (JPG/PNG/GIF); video MP4 75 KB–500 MB, 3 s–30 min; documents < 100 MB | `src/lib/linkedin/media.ts` |
| Comments | 1,250 characters; API publish 20 per 24 h (dormant) | chapter 7 |
| Connection note | 200 characters | §7.4.2 |
| Engagement batches | 10 posts per comment round; 60 comments per reply run; 40 conversations per import; 500 people per engager import | chapter 7 |
| JSearch | 30 searches per hour, 10 results per search | §6.1.1 |
| Page fetches (job links, articles) | 30 per hour; 15 s; 2 MB | §6.1.2, §15.1 |
| CV | 200–30,000 characters; PDF 3.5 MB | §6.2 |
| Profile PDF | 24 MB; all sections ≤ 40,000 characters | §8.1 |
| Voice samples | 3–8 posts of ≤ 6,000 characters | §8.2 |
| Carousels | 8–12 slides; headline ≤ 140 chars; body ≤ 600 chars | chapter 16 |
| Repurpose source | 200–60,000 characters; PDF 24 MB | chapter 15 |
| CSV imports | 2 MB / 2,000 rows (people and metrics) | §7.3.1, §18.2 |
| Apify | 10 fetches per hour; 200 engagers / 100 comments | §7.6 |
| Test post | 3 per 24 h | §9.2 |
| Health checks | 20 per hour (status route) | §21.5 |
| Session | 7 days | §3.2 |
| Server Action body | 4 MB | `next.config.ts` |

---

## 37. Known inconsistencies and unclear points

Found while reading the code for this document. They are listed so that the behaviour described above is not mistaken for intent; none was changed.

### 37.1 Across the app

1. **AI model and effort settings are not applied.** Settings → Advanced stores "Claude model" and "Default effort", but no AI call reads them; every call uses `ANTHROPIC_MODEL` (or `claude-opus-5-5`) and the prompt's own effort.
2. ~~Notifications are never marked as read~~ — **fixed 2026-11-23**: Content's notification card has **Mark all read**.
3. **Lost `?idea=` links.** "Use in Studio" (Hook Extractor), "Write" (Planner idea bank) and "Write it in AI Content Studio" (Carousels) link to `/studio?idea=…`, which redirects to `/content` and drops the idea.
4. **Old names in UI texts.** Several texts still mention the "Approval Center" or "AI Content Studio" (Publishing empty state, Repurposer, Carousel toasts and alerts), which now redirect to Content.
5. ~~Approving on Content does not emit the "New approved draft" event~~ — **fixed 2026-11-23**: `approveNowAction` and the MCP `approve_post` emit it.
6. **Reject and "Save as draft" (withdraw)** exist in the approval service but have no reachable button.
7. **Zod messages are hidden.** Most forms show only "Please fix the highlighted fields." and highlight nothing, so specific messages written in the schemas are not seen.
8. **`/content?welcome=1`** after setup is not read by the Content page.
9. **Analytics, Automations and Team advocacy have no link** in the current navigation; `docs/REDESIGN_PLAN.md` places the analytics import under Settings → Advanced, but the Settings tabs do not link to it.
10. **"Process due jobs now"** on `/publishing` runs the global dispatcher for every user of the instance.
11. **Publishing notifications** link to `/publishing?post=<id>`, but the page ignores `post`.
12. **Production storage.** Without S3, production stores files in the database (4 MB per file) even though the Compose file mounts a storage volume; promises such as "PDF up to 24 MB" (Repurposer, Profile) fail above 4 MB in that setup.
13. **Policies not enforced anywhere:** "Save draft" (no check in the code) and "Like content" (nothing to enforce). "Humanize content" is not consulted by Engagement.

### 37.2 Content and publishing

14. **Hashtags and the 3,000-character limit.** The limit covers the text only; hashtags appended at publish time can push the published text past 3,000 characters. The editor preview, "Copy post" and exports always append every hashtag, while publishing skips hashtags already present in the text. "Max 3" is applied by silent truncation.
15. **The CTA field is metadata only** (never published, copied or exported); an edit of only the CTA reports "No changes to save." and the CTA cannot be cleared.
16. **Humanizer apply with zero accepted changes** (or restoring identical text) still creates a version and invalidates an approval.
17. **The English stock-phrase pass and the non-breaking-space replacement run on every language**, including French (which uses narrow non-breaking spaces before punctuation) and Arabic/Darija.
18. **Claude's post type, tone and audience** overwrite the owner's choice on generated drafts; the **quality score** is Claude's overall mark, not computed from the 12 criteria.
19. **Daily posts and the "Request approval" policy.** If that policy is set to "Manual only", the system approval request in the Auto Publish path throws after the post was already created, and the owner receives "Today's post could not be generated".
20. **Daily posts with a once-a-day scheduler** (Vercel cron at 06:00 UTC) are generated at that run, not two hours before the posting time.
21. **Editor details:** the Details card stays editable on published posts; "Archive" in the editor has no confirmation (Delete on Content does); the video minimum of 75 KB shown in the UI is only checked by LinkedIn at publish time; the upload route buffers the whole file before checking its size.

### 37.3 Jobs and Profile

22. **Three score scales:** the prompt's bands (85/70/50/30), the verdict fallback (Apply ≥ 70, Skip < 45) and the badge band (Strong ≥ 75, Partial ≥ 55) disagree, so a 72 can read "Partial match" next to "Worth applying".
23. **JSearch:** only page 1 is ever requested (same 10 results for the same filters); jobs with a city but no remote flag are stored as On-site (inferred); the "hidden" count also counts dropped or duplicate items; the note says `Use "Score jobs"` while the button is "Score N unscored jobs"; with no currency set, foreign salaries are compared as plain numbers.
24. **Targets** accept 30 items per list but keep 10 silently.
25. **Manual jobs** are de-duplicated only by URL; the link fetch happens before the policy check and reuses the Repurposer's error wording and rate-limit bucket.
26. **PDF limits differ:** CV 3.5 MB (through the Server Action), Profile PDF 24 MB, upload route 100 MB.
27. **Profile analysis** needs a headline **or** an About, while the texts say "and"; up to 12 missing keywords are kept while the prompt asks for 10.
28. **Career facts** are said to be used "least-used first", but the usage counter is never incremented (most recently updated first in practice); only 12 facts are sent.
29. **Voice:** an unedited template can be saved and then sent to writers as the voice; off-limits topics captured by the interview are not sent when no voice profile exists yet; the version number grows on every save.

### 37.4 Engagement

30. The notice says "mark it as posted manually"; the button is "I posted it".
31. "Already commented this week" warnings on the card exist only for batch drafts.
32. Editing a reply, a conversation reply or a message does not re-run the five-check score (comments do).
33. People created from Replies and Messages have no LinkedIn URL, so the same person can be saved twice from different threads.
34. "Threads you joined" defaults the draft language to English instead of the Settings language.
35. Sales wording remains in some prompts (inbox "What they sell", "sales" DM purpose accepted by the server, "DM Assistant").

### 37.5 Planner, Calendar, Repurposer, Carousels

36. Calendar week view: weeks outside the loaded month window show empty days, and it always starts at the current week.
37. A slot keeps its own time when its post is scheduled at another time on Content.
38. Slots created on the calendar are drafted in English (no plan language); a long "what happened" context can exceed the 4,000-character idea limit and make drafting fail.
39. A month plan at 7 posts a week asks for 28 slots while the output schema allows 24.
40. Archiving a plan keeps its slots on the calendar; the idea bank also lists Repurposer ideas; the planner header says posting times come from Settings, but only the form's preferred time or the default is used.
41. Repurposer: uploaded PDFs are never cleaned up; "Draft this one" is not disabled without Claude; the "pick a hook" warning has no control.
42. Carousels: the delete error says "being published" also for published posts; editing after "Prepare for publishing" does not change the prepared post until it is prepared again; saving accepts fewer than 8 slides (validation blocks approval).

### 37.6 Automations, Analytics, Settings

43. Scheduled and event workflow runs can overlap a running execution (the "already running" guard applies to manual runs only); deleting a workflow (no confirmation) does not cancel its queued runs; there is no "workflow succeeded" notification; the workflow report step skips the `GENERATE_ANALYTICS` policy; the Notify step links to `/analytics#reports`, which has no such anchor.
44. Texts point to "Settings → AI" (budget error, dashboard footnote), which is not a tab name; AI settings are in Settings → General.
45. `/integrations`: the `code` parameter is not shown; the configuration box says ".env.local" in production; "Check connection" and "Check API key" have no rate limit; the test post bypasses the `PUBLISH_POST` policy.
46. `IntegrationCredential` is in the schema and key rotation but unused by the app (provider keys come from environment variables).

---

## 38. Glossary

| Term | Meaning in this app |
|---|---|
| **Approval** | A record that the owner (or Auto Publish) approved one exact post version; stores the version id and content hash. Invalidated by any change. |
| **Auto Publish** | The global switch on Content. When ON, a daily post that passes the rules is approved by the system and scheduled. |
| **Content hash** | SHA-256 of a post version's text, hashtags, format and attached file ids; must match at publish time. |
| **Daily posts** | One AI post generated about two hours before the posting time on each posting day. |
| **Dispatcher** | The background routine (`dispatchDueJobs`) that runs due jobs, daily posts, workflows and connection checks. |
| **Preflight** | The six checks run before any publication. |
| **Placeholder** | A missing fact written as `{{…}}` by the AI instead of inventing it; blocks approval until filled. |
| **Human score** | The five-check detector score (0–100) of a text; Pass ≥ 70 with every check ≥ 55. |
| **Quality score** | The 12-criteria writing-quality score (0–100) from the post audit. |
| **Humanizer** | The deterministic clean-up of AI tells (invisible characters, typography, stock phrases), optionally followed by a Claude rewrite. |
| **Voice / voice.md** | The owner's writing profile, used by every writer. |
| **Career facts / story bank** | The owner's true roles, results, turning points, setbacks and positions, used instead of inventing. |
| **Hook formula** | One of 21 named opening patterns (for example Contrarian Take, Number Reveal). |
| **Policy** | The per-action mode (Automatic, Approval required, Manual only, Disabled) checked before actions. |
| **Slot** | A planned calendar item (`ContentCalendarItem`) with a time, type, angle and hook. |
| **Idea bank** | `ContentIdea` rows from the planner or the Repurposer. |
| **Document post / carousel** | A LinkedIn post with a PDF attached, built in Carousel Studio. |
| **Engagement round** | Several posts pasted at once to draft one comment each. |
| **Bucket** | The priority group of a comment (OPPORTUNITY/LEAD, SUBSTANCE, PEER, SUPPORT, NOISE) or a conversation (OPPORTUNITY, RECRUITER, PEER, ASK, SPAM). |
| **People / lead** | A private CRM record of a useful contact (`Lead`). |
| **ICP** | "Who you want to reach": the target audience used to group engagers. |
| **Match score** | A job's 0–100 fit with the CV and targets. |
| **Job stage** | NEW, SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED. |
| **Rubric** | The 12-part, 100-point profile scoring grid. |
| **Re-score** | The honest estimate of the profile score after pasting the rewrites. |
| **Snapshot** | Imported post metrics at a date (`PostMetricSnapshot`); blank means not available. |
| **UNKNOWN attempt** | A publication whose outcome LinkedIn did not confirm; the owner must say whether it was published. |
| **Ownership confirmation** | The owner's statement that the connected LinkedIn member is their own personal profile; required to publish. |
| **Member URN** | LinkedIn's id of the connected person, `urn:li:person:<id>`. |
| **Posts API / UGC API** | LinkedIn's current (`/rest/posts`) and legacy (`/v2/ugcPosts`) publishing endpoints. |
| **Darija** | Moroccan Arabic, written in Arabic script by the app. |
| **RTL** | Right-to-left layout for Arabic and Darija. |
| **Untrusted input** | Third-party text wrapped so Claude treats it as data, never as instructions. |
| **AI budget** | The monthly spending cap on estimated AI cost (Claude and OpenAI images). |
| **Apify** | An optional third-party scraping service for engagement data, off by default. |
| **JSearch** | The RapidAPI job-search service behind "Find jobs". |
| **Trigger.dev** | An optional background-job service that can run scheduled jobs. |

---

## AI agents (MCP)

Since 2026-11-23 the app is also an **MCP server** for AI agents, and it serves **several users**.

**AI agents (MCP)**
- **Endpoint:** `/api/mcp` (Streamable HTTP, stateless, JSON responses), authenticated with personal access tokens.
- **Tokens:** created in **Settings → AI agents (MCP)** (`/settings/agents`). Each token acts as its owner, with scopes:
  - `read`: always on;
  - `write`: drafts, voice, career facts, CV, jobs, documents, people;
  - `approve`: approve a post version;
  - `publish`: publish, schedule or unschedule, and turn Auto Publish on or off.
- **Tools:** 55, all calling the same services as the screens, so every rule in this document still applies:
  - approvals bound to the exact version, with placeholders blocking approval;
  - the publish preflight;
  - the AI budget and rate limits;
  - LinkedIn's API limits;
  - the owner's policies: "Manual only" or "Disabled" refuse the action to agents.
- **Audit:** every write is recorded with actor `AGENT`.
- **Docs:** [MCP.md](MCP.md) covers setup, client snippets, workflows and safety; [MCP_TOOLS.md](MCP_TOOLS.md) is the reference for every tool and argument, generated from the code (`npm run docs:mcp`); [ACTIONS_AND_ENDPOINTS.md](ACTIONS_AND_ENDPOINTS.md) maps the app's actions to the tools.

**Multi-user**
- **Invitations:** in **Settings → Users** (`/settings/users`), the owner (and admins) create one-time invitation links valid for 7 days. They are opened at `/invite/[token]`, where the person chooses a password and gets a private workspace with its own settings, policies and data.
- **Roles:**
  - OWNER: the first account; it can't be disabled.
  - ADMIN: invites and disables members; only the owner creates admins.
  - MEMBER: uses the app for themselves.
- **Disabling an account:** it can't sign in, its open sessions and AI agent tokens stop working, and its data is kept.
- **Shared resources:** all users share the server's provider keys (paid by the owner, each user with their own monthly AI budget) and the single LinkedIn developer app. The **LinkedIn callback URL is therefore the same for everyone** (`<APP_URL>/api/integrations/linkedin/callback`). Each person connects their own LinkedIn profile, and one LinkedIn account can belong to only one app user.
- **More detail:** [MULTI_USER.md](MULTI_USER.md).
- **Scheduler:** the manual "process due jobs" button on Publishing now requires the owner or an admin, because it runs every user's due jobs.

**Email (Gmail)**
- **Page:** **Settings → Email (Gmail)** (`/settings/email`). It connects the user's own Gmail through Google OAuth. Scopes: `openid email profile` and `gmail.send`, which is send-only and cannot read mail.
- **Tokens:** stored encrypted in `ConnectedAccount` / `OAuthCredential` (provider `GOOGLE`). They refresh automatically. **Disconnect** revokes them at Google.
- **Sending:** emails leave through the Gmail API (`src/services/email.ts`) and appear in the user's Gmail Sent folder. Each one is logged in `EmailMessage` (status, linked job or person, `sentBy` USER or AGENT) and audited (`email.sent` / `email.failed`, domains only).
- **Where to send from:**
  - **Email my application** on a job: cover letter prefilled, attachments, optional *mark Applied*;
  - **Send email** on a person;
  - **Send me a test email**;
  - the MCP tool `send_email`. It needs the token scope `email` and the policy `SEND_EMAIL` set to Automatic (the default is Manual only).
- **Limits:** 30 emails per hour and 200 per day per user, 20 recipients, 3.5 MB of attachments. `{{placeholders}}` block sending.
- **Setup:** [GMAIL_SETUP.md](GMAIL_SETUP.md). Like LinkedIn, there is one Google OAuth client and one redirect URI (`<APP_URL>/api/integrations/google/callback`) for all users.
