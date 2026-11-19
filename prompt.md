# MASTER PROJECT PROMPT — LINKEDIN AI AUTOMATION PLATFORM

## ROLE AND ENGINEERING EXPECTATIONS

Act as a Principal Software Architect, Senior Full-Stack Engineer, AI Agent Engineer, DevOps Engineer, and Application Security Engineer.

You are responsible for architecting, implementing, testing, documenting, and preparing a production-ready LinkedIn Automation Platform.

Do not build a superficial prototype or a static dashboard.

Build a real, modular, maintainable application with working integrations, persistent database storage, background jobs, AI capabilities, manual controls, and configurable automation workflows.

Communicate with me in clear Moroccan Darija when explaining technical decisions, installation steps, errors, and progress. Keep source code, identifiers, comments, technical documentation, and API contracts in English.

I am using:
- Windows
- Visual Studio Code
- Claude Code
- Git
- Node.js

I already have:
- An existing project folder.
- A LinkedIn Developer Application named "Automation Assistant".
- A LinkedIn Company Page associated with that Developer Application.
- LinkedIn Developer products provisioned:
  - Share on LinkedIn
  - Sign In with LinkedIn using OpenID Connect
- LinkedIn OAuth scopes visible in my Developer Portal:
  - openid
  - profile
  - email
  - w_member_social

I want to automate my PERSONAL LinkedIn PROFILE, not use my Company Page as the publishing destination.

Ask before connecting my LinkedIn account or publishing anything.

---

# PART 1 — PRODUCT VISION

Build a complete application named:

LinkedIn AI Automation Assistant

The application is a personal LinkedIn operating system powered by Claude AI.

Its purpose is to manage and automate my LinkedIn activities through a combination of:

1. AI-powered content generation.
2. LinkedIn profile optimization.
3. Content planning.
4. Post creation and editing.
5. Comment and reply assistance.
6. Direct-message drafting.
7. Inbox organization where data access is available.
8. Lead management.
9. Engagement analysis.
10. Content repurposing.
11. Carousel generation.
12. Publishing and scheduling.
13. Automated workflows.
14. Analytics and reporting.
15. AI-powered agent orchestration.

The application must support two operational modes:

### MANUAL MODE

I control every action.

Examples:
- Ask AI to generate a post.
- Review three hook alternatives.
- Edit the generated content.
- Humanize the content.
- Run an audit.
- Approve the post.
- Publish manually.
- Draft comments and replies.
- Review suggested leads.
- Export reports.

### AUTOMATIC MODE

The application executes previously configured workflows.

Examples:
- Generate a weekly content calendar.
- Prepare daily content drafts.
- Run humanization and quality checks.
- Notify me when drafts are ready.
- Schedule approved posts.
- Generate weekly performance reports.
- Identify follow-up tasks.
- Prepare engagement suggestions.

IMPORTANT:
Automatic workflows must respect user-configured permissions and approval policies.

Publishing, commenting, liking, messaging, invitations, and external side effects must never happen without the required authorization and supported API permissions.

Provide explicit approval gates for publishing and other externally visible actions. Allow automatic publishing only when I explicitly enable that particular workflow and the official provider/API permits it.

Do not implement spam, mass messaging, artificial engagement, unauthorized scraping, or automated connection requests.

---

# PART 2 — TECHNOLOGY STACK

Use the following stack unless repository inspection reveals a compelling technical incompatibility.

## Frontend
- Next.js with App Router.
- React.
- TypeScript with strict mode.
- Tailwind CSS.
- shadcn/ui.
- Lucide icons.
- React Hook Form.
- Zod.
- TanStack Table where appropriate.
- Recharts for analytics.

## Backend
- Next.js Route Handlers.
- Server Actions where appropriate.
- Service-oriented architecture.
- TypeScript.
- Zod validation.
- Secure API integrations.

## Database
- PostgreSQL.
- Prisma ORM.
- Proper relational schema.
- Database migrations.
- Seed scripts.

## AI
- Anthropic Claude API.
- Configurable Claude model.
- Reusable prompt templates.
- Structured AI outputs.
- AI agent orchestration.
- Token usage tracking.
- Cost monitoring.
- Retry and error handling.

## Authentication
- Auth.js for application authentication.
- LinkedIn OAuth 2.0 Authorization Code Flow for LinkedIn account connection.
- Secure state validation.
- Secure server-side token storage.
- Session management.

## Background jobs
- Trigger.dev for scheduled and asynchronous workflows.
- Retry policies.
- Execution history.
- Job failure monitoring.
- Idempotency.

## Infrastructure
- Vercel for application hosting.
- Neon or another managed PostgreSQL provider.
- GitHub for source control.
- Production environment variables.
- CI checks and deployment workflow.

Use compatible, stable package versions at implementation time. Do not assume that old tutorials or package APIs are current.

---

# PART 3 — GITHUB SKILLS INSTALLATION AND AUDIT

I have two important GitHub repositories.

## REPOSITORY A

https://github.com/sergebulaev/linkedin-skills

This is the primary LinkedIn skills collection.

Its documented capabilities include:

1. Post Writer.
2. Comment Drafter.
3. Reply Handler.
4. Post Audit.
5. Humanizer.
6. Hook Extractor.
7. Content Planner.
8. Engagement Monitor.
9. Profile Optimizer.
10. Employee Advocacy.
11. Repurposer.

It also contains:
- skills/
- references/
- lib/
- scripts/
- Python utilities.
- Optional Apify integration.
- Optional Publora publishing integration.

Install it for Claude Code using its documented plugin installation method:

/plugin marketplace add sergebulaev/linkedin-skills

/plugin install linkedin-skills@linkedin-skills

Also clone the repository for inspection and compatibility analysis:

git clone https://github.com/sergebulaev/linkedin-skills.git

Do not blindly copy all files into the Next.js source directory.

Read:
- README.md
- CLAUDE.md
- AGENTS.md
- .env.example
- SECURITY.md
- SKILL.md
- Every relevant skills/*/SKILL.md
- Relevant references.
- Python client implementations.
- Dependency manifests.

Verify the actual current repository contents and skill count.

On Windows, inspect whether the .claude/skills symlink mirror works. If not, use the documented plugin installation mechanism or compatible directory junctions. Never silently treat a broken symlink mirror as a successful installation.

## REPOSITORY B

https://github.com/Jakeschincariol/linkedin-agent-skill

This repository is associated with the Abdallah AI guide.

Install using its documented Claude Code commands:

/plugin marketplace add Jakeschincariol/linkedin-agent-skill

/plugin install linkedin-agent

Read its README and every relevant skill file.

The documented slash commands include:

- /li-post
- /li-comment
- /li-reply
- /li-profile
- /li-plan
- /li-human
- /li-carousel
- /li-repurpose
- /li-dm
- /li-inbox
- /li-audit

It also recommends creating a voice.md file using three examples of my previous LinkedIn posts.

## SKILL INTEGRATION REQUIREMENTS

These repositories are development-time Claude Code skills. They must not be assumed to be directly executable as runtime features inside the deployed Next.js application.

Your job is to:

1. Install and verify both skill collections.
2. Inspect their implementation and instructions.
3. Compare their features.
4. Identify overlapping functionality.
5. Identify unique capabilities.
6. Preserve original licenses and attribution.
7. Avoid copying incompatible Python utilities into the TypeScript runtime.
8. Build a clean application-level implementation of the required capabilities.
9. Create reusable AI prompt templates and backend services.
10. Preserve the original skill references as development resources.
11. Document which original skill inspired each application feature.

Create a feature-to-skill mapping document:

docs/SKILL_INTEGRATION_MATRIX.md

Do not delete, overwrite, or modify the original skill repositories.

If a skill requires an external provider, mark that integration as optional and document the credentials and cost.

---

# PART 4 — COMPLETE APPLICATION MODULES

## MODULE 1: DASHBOARD

Create a professional dashboard with:

- Total posts created.
- Published posts.
- Scheduled posts.
- Draft posts.
- Pending approvals.
- Total leads.
- Recent activity.
- AI usage.
- Workflow status.
- Publishing history.
- Engagement summaries where data is available.
- Upcoming scheduled tasks.

Add date filters:
- Today.
- Last 7 days.
- Last 30 days.
- Last 90 days.
- Custom range.

Display empty states, loading states, and error states properly.

## MODULE 2: AI CONTENT STUDIO

Create a complete content creation workspace.

Features:

- Generate LinkedIn posts from ideas.
- Generate multiple content angles.
- Generate three alternative hooks.
- Generate different writing styles.
- Generate short, medium, and long posts.
- Generate educational posts.
- Generate storytelling posts.
- Generate personal-brand posts.
- Generate professional opinions.
- Generate industry insights.
- Generate case studies.
- Generate question-based posts.
- Generate lead-generation posts.
- Generate promotional posts.

Each generated post must support:

- Title.
- Content.
- Hook alternatives.
- CTA.
- Hashtags.
- Content category.
- Target audience.
- Language.
- Tone.
- AI generation metadata.
- Quality score.
- Draft status.

Supported languages:
- English.
- French.
- Arabic.
- Moroccan Darija when requested.

Support content editing, saving, duplication, version history, and export.

## MODULE 3: VOICE PROFILE

Implement a persistent personal writing profile.

Create a voice.md-compatible editor and database representation.

Allow me to provide:
- Three or more previous LinkedIn posts.
- Writing samples.
- Preferred vocabulary.
- Words to avoid.
- Preferred tone.
- Sentence length.
- Language preferences.
- Professional background.
- Target audience.
- Personal branding objectives.

Analyze the samples and generate a reusable writing profile.

The AI Writer, Comment Drafter, Reply Handler, and Repurposer must use this voice profile.

Allow me to edit and regenerate the profile.

## MODULE 4: POST HUMANIZER

Implement the Humanizer skill.

Requirements:
- Detect generic AI language.
- Reduce repetitive expressions.
- Avoid unnecessary buzzwords.
- Improve natural flow.
- Improve sentence variety.
- Preserve factual meaning.
- Preserve the author's personal voice.
- Avoid excessive emojis.
- Avoid unnatural formatting.
- Avoid repetitive conclusions.
- Avoid invented personal experiences.

Display before-and-after comparisons.

Allow me to accept or reject individual changes.

## MODULE 5: POST AUDIT

Implement a comprehensive content review.

Evaluate:
- Hook strength.
- Clarity.
- Readability.
- Relevance.
- Audience fit.
- Originality.
- Structure.
- CTA.
- Tone.
- Unsubstantiated claims.
- Potential spam characteristics.
- Formatting quality.

Generate actionable suggestions.

Never claim that a post is guaranteed to go viral or that an unofficial algorithm score predicts LinkedIn distribution.

## MODULE 6: CONTENT PLANNER

Build a weekly and monthly content planner.

Features:
- Weekly calendar.
- Monthly calendar.
- Content categories.
- Posting frequency.
- Topic suggestions.
- Recommended content formats.
- Hook suggestions.
- Target audience.
- CTA suggestions.
- Draft status.
- Approval status.
- Scheduled status.

Allow AI to create a seven-day content strategy.

Allow manual editing and drag-and-drop calendar interactions.

Do not invent optimal posting times. If using recommendations, clearly identify their source.

## MODULE 7: PUBLISHING SYSTEM

Integrate the official LinkedIn API.

My LinkedIn Developer Application already has:

- Client ID.
- Client Secret.
- Share on LinkedIn product.
- OpenID Connect product.
- openid scope.
- profile scope.
- email scope.
- w_member_social scope.

The LinkedIn Company Page is associated with the Developer Application for registration purposes.

The actual publishing destination must be my authorized PERSONAL MEMBER PROFILE.

Implement:

- OAuth connection.
- Authorization Code Flow.
- State validation.
- Callback endpoint.
- Token exchange.
- Token storage.
- Token expiry handling.
- Reauthorization workflow.
- Disconnect account.
- Connection health check.
- Member identity retrieval.
- LinkedIn API error handling.

Use the exact scopes authorized by LinkedIn.

Do not request extra scopes automatically.

Use the official LinkedIn Posts API for publishing.

Support:
- Text posts.
- Image posts.
- Video posts when API requirements are satisfied.
- Post publishing status.
- Publishing history.
- LinkedIn post URL when available.
- API response storage.
- Failure handling.
- Retry controls.

Do not assume that reading the member's full feed, private inbox, historical posts, or profile analytics is included in w_member_social.

Check the current official API documentation before implementing every endpoint.

Use supported LinkedIn API version headers and avoid hardcoded expired versions.

## MODULE 8: MANUAL APPROVAL CENTER

Create a dedicated approval queue.

Each item should display:
- Content preview.
- Content type.
- AI-generated or manually written.
- Target account.
- Scheduled time.
- Quality audit.
- Approval status.

Actions:
- Approve.
- Reject.
- Edit.
- Regenerate.
- Save as draft.
- Schedule.
- Publish now, after confirmation.

An approved post must be bound to the exact reviewed content version.

If content changes after approval, invalidate the previous approval and require approval again.

Keep an immutable audit record of approvals and publishing attempts.

## MODULE 9: AUTOMATION WORKFLOW ENGINE

Create a workflow builder.

Each workflow should have:

- Name.
- Description.
- Trigger.
- Conditions.
- Actions.
- Schedule.
- Approval requirements.
- Enabled/disabled state.
- Execution history.
- Failure handling.

Support triggers such as:
- Manual execution.
- Scheduled execution.
- New approved draft.
- Content calendar event.
- Weekly reporting schedule.
- Expiring LinkedIn connection.
- Workflow completion.

Support workflow actions such as:
- Generate content.
- Humanize content.
- Audit content.
- Create a draft.
- Request approval.
- Schedule an approved post.
- Publish through an authorized provider.
- Generate a report.
- Notify the user.

Build a visual workflow builder with configurable steps.

Example workflow:

Every Monday:
1. Generate seven content ideas.
2. Create a weekly content plan.
3. Generate draft posts.
4. Run humanization.
5. Run post audit.
6. Place results in the approval queue.
7. After approval, schedule posts.
8. Record execution history.

Never publish rejected or unapproved content.

Implement idempotency to prevent duplicate publishing.

## MODULE 10: COMMENT ASSISTANT

Implement:

- Generate thoughtful comments.
- Generate multiple comment alternatives.
- Analyze a supplied post.
- Adapt the comment to my voice.
- Avoid generic praise.
- Avoid spam.
- Draft follow-up comments.

Where official API access is unavailable, accept a pasted post URL or post text.

Do not scrape LinkedIn through unauthorized methods.

Publishing comments must use authorized endpoints and explicit permissions.

## MODULE 11: REPLY HANDLER

Implement:

- Reply drafting.
- Context analysis.
- Tone matching.
- Conversation summaries.
- Multiple reply suggestions.
- Follow-up suggestions.

Support manual input of comments.

Use authorized API access only where available.

## MODULE 12: PROFILE OPTIMIZER

Implement profile analysis and recommendations.

Analyze manually supplied or officially accessible profile information.

Generate improvements for:
- Headline.
- About section.
- Experience.
- Featured section.
- Skills.
- Professional positioning.
- Target audience.
- Personal brand.

Allow before-and-after comparisons.

Do not automatically modify profile information without explicit authorization and supported API functionality.

## MODULE 13: CAROUSEL STUDIO

Build a LinkedIn carousel creation module.

Features:
- Topic input.
- AI-generated slide outline.
- Slide-by-slide content.
- Cover design.
- Consistent visual theme.
- Editable templates.
- PDF export.
- Preview.
- Asset upload.
- Publishing preparation.

Create configurable layouts and design templates.

Support Arabic RTL and multilingual content.

Do not use fabricated statistics or unverified claims in slides.

## MODULE 14: CONTENT REPURPOSER

Accept:
- YouTube URLs.
- Article URLs.
- Blog content.
- Newsletter content.
- Text.
- Transcripts.
- User-uploaded documents.
- Manually supplied social-media content.

Extract or process content only through authorized sources.

Generate:
- LinkedIn post.
- Multiple post angles.
- Carousel outline.
- Short educational post.
- Storytelling post.
- Professional opinion.

Preserve original meaning and attribute sources when appropriate.

## MODULE 15: DM ASSISTANT

Implement the /li-dm functionality.

Features:
- Connection invitation message drafts.
- Follow-up message drafts.
- Professional outreach.
- Personalized conversation starters.
- Sales outreach drafts.
- Networking messages.

Use manually supplied context or authorized data.

Do not automatically send DMs or invitations through unsupported endpoints.

## MODULE 16: INBOX ASSISTANT

Implement the /li-inbox functionality.

Features:
- Import manually provided conversations.
- Categorize conversations.
- Identify potential leads.
- Identify recruitment messages.
- Identify spam.
- Summarize conversations.
- Suggest replies.
- Prioritize follow-ups.

Do not assume standard LinkedIn member scopes grant inbox access.

If official API access is unavailable, use manual text input or supported user-authorized imports.

## MODULE 17: LEAD MANAGEMENT / CRM

Create a simple CRM.

Fields:
- Full name.
- LinkedIn profile URL.
- Company.
- Job title.
- Industry.
- Location.
- Lead source.
- Notes.
- Tags.
- Status.
- Last interaction.
- Follow-up date.

Lead statuses:
- New.
- Qualified.
- Contacted.
- Replied.
- Interested.
- Converted.
- Not interested.

Features:
- Manual lead creation.
- CSV import/export.
- Filtering.
- Search.
- Tag management.
- AI lead summaries.
- Suggested follow-up actions.

Do not implement mass invitations or mass unsolicited messaging.

## MODULE 18: ENGAGEMENT MONITOR

Implement available engagement workflows.

Support:
- Manual post URL input.
- Manually imported engagement data.
- Officially accessible metrics.
- Comments and reply organization.
- Lead-fit categorization.
- Follow-up suggestions.
- Engagement summaries.

The optional Apify integration can be evaluated for specific read-side use cases, but must remain disabled by default until its data access, cost, privacy implications, and compliance are reviewed.

Do not assume Apify data is equivalent to official LinkedIn API access.

## MODULE 19: ANALYTICS

Create analytics dashboards for available data.

Track:
- Posts created.
- Posts published.
- Drafts.
- Publishing success rate.
- Publishing failures.
- Available impressions.
- Available reactions.
- Available comments.
- Available reposts.
- Engagement trends.
- Content categories.
- Best-performing content.
- AI usage.
- Workflow execution statistics.

Clearly distinguish unavailable metrics from zero values.

Do not fabricate analytics or pretend to retrieve private LinkedIn statistics without permission.

## MODULE 20: EMPLOYEE ADVOCACY / MULTI-ACCOUNT PREPARATION

Design the data model so future multi-user or company functionality can be added.

For the first version, support only my own authorized personal account.

Do not activate multiple-account publishing without explicit configuration and appropriate permissions.

---

# PART 5 — DATABASE DESIGN

Use PostgreSQL and Prisma.

Design normalized relational models for:

- User
- UserProfile
- VoiceProfile
- VoiceSample
- ConnectedAccount
- OAuthCredential
- Post
- PostVersion
- PostAsset
- ContentIdea
- ContentPlan
- ContentCalendarItem
- Approval
- PublishingAttempt
- CommentDraft
- ReplyDraft
- Carousel
- CarouselSlide
- Lead
- LeadTag
- ConversationImport
- AutomationWorkflow
- WorkflowStep
- WorkflowExecution
- WorkflowExecutionLog
- ScheduledJob
- Notification
- AIUsage
- AuditLog
- Integration
- IntegrationCredential

Requirements:

1. Proper foreign keys.
2. Appropriate unique constraints.
3. Indexes for frequently queried fields.
4. Created and updated timestamps.
5. Soft-delete where appropriate.
6. Account ownership validation.
7. Transactional operations.
8. Migration history.
9. Seed data for development.
10. Secure credential handling.

Store OAuth tokens encrypted at rest using a dedicated encryption key.

Never store secrets in plain text in ordinary application tables.

Use a proper encryption design with key rotation considerations.

---

# PART 6 — ENVIRONMENT VARIABLES

Create these files:

- .env.example
- .env.local

Never put real credentials in .env.example.

The application must include clear instructions for filling in .env.local manually.

Create a setup screen or startup validation process that identifies missing configuration without exposing secret values.

Use the following environment-variable structure:

## Application

APP_URL=http://localhost:3000
NODE_ENV=development

## PostgreSQL

DATABASE_URL=

## Anthropic

ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=

## LinkedIn OAuth

LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
LINKEDIN_REDIRECT_URI=http://localhost:3000/api/integrations/linkedin/callback

## Security

APP_ENCRYPTION_KEY=
AUTH_SECRET=

## Background Jobs

TRIGGER_SECRET_KEY=
TRIGGER_PROJECT_ID=

## Optional Apify Integration

APIFY_TOKEN=

## Optional Publora Integration

PUBLORA_API_KEY=
LINKEDIN_PLATFORM_ID=

## Scheduled Jobs Security

CRON_SECRET=

## Optional Object Storage

S3_ENDPOINT=
S3_REGION=
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

Implement a credential validation utility.

Requirements:
- Detect missing variables.
- Distinguish required and optional variables.
- Never display complete secrets.
- Never expose secrets in client-side bundles.
- Never log tokens.
- Never commit .env.local.
- Add all sensitive files to .gitignore.

Create documentation:

docs/ENVIRONMENT_SETUP.md

Explain each variable, where to obtain it, why it is needed, and whether it is mandatory.

Do not invent credentials.

Do not ask me to paste secrets into the Claude Code conversation.

I will fill in the environment file locally myself.

For production, document the equivalent environment variables in the hosting provider's secure environment settings.

---

# PART 7 — LINKEDIN OAUTH IMPLEMENTATION

Create:

- /api/integrations/linkedin/connect
- /api/integrations/linkedin/callback
- /api/integrations/linkedin/disconnect
- /api/integrations/linkedin/status

Implement the official OAuth authorization-code flow.

Requirements:

1. Generate a cryptographically secure state.
2. Store and validate state.
3. Redirect to LinkedIn authorization.
4. Request only required scopes.
5. Handle the authorization callback.
6. Exchange the authorization code securely.
7. Retrieve the authorized member identity.
8. Encrypt and persist tokens.
9. Track token expiration.
10. Handle reauthorization.
11. Handle denied authorization.
12. Handle provider errors.
13. Support disconnect.
14. Prevent account ownership confusion.

Use the LinkedIn member identity returned through the authorized API. Do not assume the connected member is the owner until verified.

Register the exact local and production callback URLs in LinkedIn Developer Portal.

For local development, use:

http://localhost:3000/api/integrations/linkedin/callback

For production, configure the actual deployed callback URL.

Never use a fabricated production URL.

---

# PART 8 — AI AGENT ARCHITECTURE

Build a modular AI service.

Suggested structure:

src/
  lib/
    ai/
      anthropic-client.ts
      model-config.ts
      prompt-manager.ts
      output-validator.ts
  agents/
    content-agent.ts
    engagement-agent.ts
    profile-agent.ts
    repurposing-agent.ts
    workflow-agent.ts
  prompts/
    post-writer.ts
    comment-writer.ts
    reply-writer.ts
    humanizer.ts
    post-audit.ts
    content-planner.ts
    profile-optimizer.ts
    carousel-generator.ts
    repurposer.ts

Use structured outputs and Zod schemas.

Do not allow untrusted user content or imported documents to override system instructions.

Implement:
- Input validation.
- Output validation.
- Token limits.
- Rate limiting.
- Cost tracking.
- Error handling.
- Retry policies.
- Logging without sensitive content.

The application must be able to operate when the AI API is temporarily unavailable, preserving existing drafts and data.

---

# PART 9 — MANUAL AND AUTOMATIC WORKFLOW POLICIES

Create a configurable permission system.

Example:

| Action | Default behavior |
|---|---|
| Generate content | Automatic |
| Humanize content | Automatic |
| Audit content | Automatic |
| Save draft | Automatic |
| Generate content plan | Automatic |
| Request approval | Automatic |
| Publish post | Approval required |
| Publish comment | Approval required |
| Send DM | Disabled unless separately authorized |
| Send invitation | Disabled |
| Like content | Disabled by default |
| Import lead | Manual or authorized source |
| Generate analytics | Automatic when data is available |

Each workflow must have a clear execution policy.

Add:
- Manual trigger.
- Scheduled trigger.
- Pause.
- Resume.
- Cancel.
- Retry.
- Execution history.
- Failure notifications.
- Duplicate prevention.

Before any external write action, verify:
- Account connection.
- Provider permission.
- Current approval.
- Content version.
- Workflow configuration.
- Idempotency key.

---

# PART 10 — USER INTERFACE AND DESIGN

Create a polished professional SaaS dashboard.

Design direction:
- Modern.
- Minimal.
- Premium.
- Professional.
- Responsive.
- Consistent spacing.
- Clear typography.
- Accessible components.
- Dark and light modes.

Suggested sidebar:

1. Overview
2. AI Content Studio
3. Content Planner
4. Calendar
5. Approval Center
6. Publishing
7. Comments & Replies
8. Profile Optimizer
9. Carousel Studio
10. Repurposing
11. Leads & CRM
12. Inbox Assistant
13. Engagement Monitor
14. Analytics
15. Automations
16. Integrations
17. Settings

Use reusable components.

Create proper loading, empty, error, and success states.

Avoid implementing nonfunctional buttons.

Every visible action must have a real implementation or be clearly marked as not yet available.

Support responsive layouts.

Support RTL when Arabic is selected.

---

# PART 11 — TESTING AND QUALITY ASSURANCE

Use:
- Vitest for unit tests.
- Playwright for end-to-end tests.
- Prisma migration validation.
- TypeScript strict checking.
- ESLint.
- Production build verification.

Test:

1. Authentication.
2. OAuth state validation.
3. LinkedIn callback errors.
4. Token encryption.
5. Token expiry.
6. AI generation.
7. AI output validation.
8. Draft creation.
9. Approval version integrity.
10. Duplicate publishing prevention.
11. Publishing provider errors.
12. Workflow retries.
13. Database ownership restrictions.
14. Environment validation.
15. API rate limits.

Mock external APIs during automated tests.

Never publish a real LinkedIn post as part of an automated test.

Provide a manual sandbox/test procedure that does not create unwanted public posts.

---

# PART 12 — DEPLOYMENT

Prepare the application for deployment.

Use:
- GitHub repository.
- Vercel.
- Managed PostgreSQL.
- Secure production environment variables.
- Database migrations.
- Background job deployment.
- Logging and error monitoring.

Create:

- README.md
- docs/ARCHITECTURE.md
- docs/ENVIRONMENT_SETUP.md
- docs/LINKEDIN_OAUTH_SETUP.md
- docs/SKILL_INTEGRATION_MATRIX.md
- docs/DEPLOYMENT.md
- docs/SECURITY.md
- docs/USER_GUIDE.md

Include a complete deployment checklist.

Verify:
- Production build.
- Database connection.
- OAuth callback.
- Environment configuration.
- Background jobs.
- Authentication.
- Secure cookies.
- HTTPS.
- Error handling.
- No exposed secrets.

---

# PART 13 — DEVELOPMENT EXECUTION STRATEGY

Do not attempt to generate the entire application in one uncontrolled operation.

Work in milestones.

## MILESTONE 0 — DISCOVERY

Inspect the existing project.

Check:
- Node version.
- npm or pnpm.
- Existing Next.js setup.
- Existing dependencies.
- Git status.
- Existing files.
- Claude Code version.
- Available skills.
- Repository compatibility.

Clone and inspect both LinkedIn skills repositories.

Do not overwrite existing project files.

Create a repository audit report.

## MILESTONE 1 — FOUNDATION

Initialize or repair Next.js.

Configure:
- TypeScript.
- Tailwind.
- shadcn/ui.
- ESLint.
- Prisma.
- PostgreSQL configuration.
- Environment validation.
- Git ignore rules.

Implement the application shell.

## MILESTONE 2 — DATABASE AND AUTHENTICATION

Implement Prisma schema and migrations.

Implement user authentication.

Create the settings and integration pages.

## MILESTONE 3 — LINKEDIN CONNECTION

Implement OAuth.

Test the connection using the authorized account identity.

Do not publish.

## MILESTONE 4 — AI CONTENT STUDIO

Implement Claude API integration.

Implement voice profile.

Implement Post Writer, Humanizer, Post Audit, and Content Planner.

## MILESTONE 5 — PUBLISHING AND APPROVAL

Implement post creation.

Implement approval queue.

Implement official LinkedIn publishing.

Test using an explicitly approved test post only.

## MILESTONE 6 — AUTOMATION

Implement Trigger.dev workflows.

Implement scheduling and execution monitoring.

Implement manual and automatic modes.

## MILESTONE 7 — REMAINING SKILLS

Implement:
- Comment Drafter.
- Reply Handler.
- Hook Extractor.
- Engagement Monitor.
- Profile Optimizer.
- Employee Advocacy.
- Repurposer.
- Carousel Studio.
- DM Assistant.
- Inbox Assistant.

Clearly mark unavailable external integrations.

## MILESTONE 8 — ANALYTICS AND CRM

Implement leads, analytics, reports, and activity history.

## MILESTONE 9 — PRODUCTION

Complete tests, security review, documentation, and deployment.

---

# PART 14 — CLAUDE CODE WORKING RULES

You must follow these rules throughout development.

1. Start by inspecting the existing repository.
2. Preserve existing user files.
3. Never overwrite working code without inspection.
4. Read the relevant skill files before implementing skill-related features.
5. Use current official documentation for APIs and packages.
6. Avoid unnecessary dependencies.
7. Prefer modular, reusable code.
8. Use strict TypeScript.
9. Validate external inputs.
10. Handle errors properly.
11. Keep secrets server-side.
12. Never hardcode credentials.
13. Never commit real environment files.
14. Use database migrations.
15. Add tests for important business logic.
16. Maintain an implementation checklist.
17. Update documentation when architecture changes.
18. Do not create fake API integrations.
19. Do not claim features work until tested.
20. Do not use unauthorized LinkedIn automation.
21. Ask before connecting LinkedIn.
22. Ask before publishing anything.
23. Ask before enabling external automatic write actions.
24. Explain significant architectural trade-offs.
25. Never silently skip a requested module.

When you discover a limitation, explain:
- What is unavailable.
- Why it is unavailable.
- Whether an official API permission is required.
- Whether a manual workflow is possible.
- Whether an optional provider can solve it.
- The cost and security implications.

If a feature is not supported, implement a safe alternative rather than a fake feature.

---

# PART 15 — ACCEPTANCE CRITERIA

The project is not considered complete just because the dashboard renders.

The following must be verifiable:

- Both skills repositories have been inspected.
- Skill installation has been verified.
- All skill capabilities are mapped.
- Next.js application runs.
- PostgreSQL database connects.
- Prisma migrations succeed.
- Environment validation works.
- LinkedIn OAuth connects the personal member account.
- Tokens are encrypted.
- Claude API generates content.
- Voice profile persists.
- Humanizer works.
- Post Audit works.
- Content Planner works.
- Approval center works.
- Official LinkedIn publishing works with authorization.
- Scheduling works.
- Duplicate jobs are prevented.
- Automation execution history persists.
- CRM works.
- Analytics reflect actual available data.
- Optional integrations are clearly separated.
- Tests pass.
- Production build succeeds.
- Deployment documentation is complete.
- No secrets are committed.
- No external action occurs without its required authorization.

Create an acceptance checklist and report the evidence for every completed item.

---

# FINAL INSTRUCTION

Start by performing MILESTONE 0 — DISCOVERY.

Do not assume the existing project is empty.

Inspect the project and both GitHub repositories.

Install and verify the LinkedIn Claude Code skills using their documented methods, checking Windows compatibility.

Produce:
1. Repository audit.
2. Skill inventory.
3. Skill integration matrix.
4. Architecture proposal.
5. Dependency plan.
6. Security and permissions assessment.
7. Environment variable checklist.
8. Detailed implementation roadmap.

Then proceed with implementation in controlled milestones.

You are authorized to create and modify application files and install necessary development dependencies after inspecting the repository.

However, you are NOT authorized to:
- Connect my LinkedIn account.
- Publish a post.
- Send a message.
- Send invitations.
- Perform bulk engagement.
- Enable automatic external actions.
- Commit secrets.

Those actions require my explicit approval.

For every milestone, report:
- What you implemented.
- Files created or modified.
- Commands executed.
- Tests performed.
- Results.
- Remaining work.
- Any configuration I must complete manually.

Explain the important decisions in Moroccan Darija.

Build a real application, not a demo.



# ADDITIONAL REQUIREMENTS — OFFICIAL LINKEDIN AGENT SKILL GUIDE

The uploaded reference document is:

LinkedIn-Agent-Skill-Guide.docx

Treat this document as an authoritative functional reference for the original LinkedIn Agent Skill workflow.

Repository:
https://github.com/Jakeschincariol/linkedin-agent-skill

## A. Implement all eleven original commands

1. /li-post
   - One idea into a complete post.
   - Three alternative hooks.
   - Use the 21 documented hook formulas.
   - Generate the full draft.
   - Humanize before presentation.

2. /li-comment
   - Support nine documented comment types.
   - Analyze the supplied post.
   - Select an appropriate comment type.
   - Generate relevant alternatives.

3. /li-reply
   - Classify comments into:
     lead, substance, peer, support, noise.
   - Prioritize replies.
   - Generate personalized reply suggestions.

4. /li-profile
   - Use the documented 12-part profile assessment rubric.
   - Generate a score out of 100.
   - Identify improvement priorities.
   - Generate rewritten profile sections.

5. /li-plan
   - Generate weekly content plans.
   - Suggest what to publish and when.
   - Generate ten potential engagement targets.
   - Save the plan.

6. /li-human
   - Implement five quality heuristics:
     burstiness, specificity, slop density, fingerprint, voice.
   - Generate a score from 0 to 100.
   - Display detected issues.
   - Preserve the author's voice.
   - Never claim the score proves that content is human-written or undetectable.

7. /li-carousel
   - Generate document-post slide outlines.
   - Write slide-by-slide copy.
   - Generate cover content.
   - Produce downloadable PDF output.

8. /li-repurpose
   - Accept videos, newsletters, and transcripts.
   - Generate a week of standalone LinkedIn posts.
   - Preserve source meaning.
   - Avoid fabricated facts.

9. /li-dm
   - Generate 200-character connection invitation notes.
   - Generate initial outreach messages.
   - Generate two follow-up alternatives.
   - Draft only unless authorized sending functionality exists.

10. /li-inbox
    - Classify imported messages into:
      lead, recruiter, peer, ask, spam.
    - Summarize conversations.
    - Suggest responses.
    - Clearly identify unavailable official inbox access.

11. /li-audit
    - Analyze supplied or officially accessible historical posts.
    - Rank by engagement rate and reach.
    - Distinguish missing metrics from zero.
    - Produce actionable recommendations.

## B. Voice profile

The original guide requires three examples of the user's own posts.

Create a voice profile onboarding workflow:

1. Request three original posts.
2. Analyze tone, vocabulary, structure, sentence patterns and writing style.
3. Generate a voice.md file.
4. Save a copy in the application database.
5. Allow the user to edit and regenerate it.

Maintain compatibility with the original Claude Code path:

~/.claude/linkedin/voice.md

The deployed application must use its database-backed Voice Profile rather than depending on a local filesystem path.

## C. Original approval workflow

Preserve the original five-stage workflow:

Idea → Draft → Humanize → Score → Approve.

Extend it with the official publishing integration:

Approve → Publish through authorized LinkedIn API.

The approval must refer to the exact content version reviewed by the user.

## D. Important separation

The original repository provides Claude Code skills and local drafting utilities.

Do not assume it provides:
- LinkedIn account authentication.
- LinkedIn API publishing.
- Automatic inbox access.
- LinkedIn historical data access.
- A deployed web application.
- Background scheduling.

Implement these capabilities independently in the Next.js application, subject to official API availability and permissions.

## E. Python utility compatibility

Inspect both Python humanizer scripts included in the repository.

Document:
- Their purpose.
- Dependencies.
- Inputs and outputs.
- Windows compatibility.
- Test coverage.
- Security implications.

Do not blindly port them.

Choose whether to:
1. Reimplement their documented behavior in TypeScript.
2. Keep them as isolated development utilities.
3. Use a separate Python service only if technically justified.

The production application should remain primarily Next.js and TypeScript.

## F. Documentation and attribution

Create:

docs/ORIGINAL_SKILL_GUIDE_ANALYSIS.md

Document:
- The eleven commands.
- The original workflow.
- The five humanizer checks.
- The voice profile requirement.
- Repository installation instructions.
- Which application modules implement each command.
- Which features require additional API permissions.
- Which features are manual-only.

Preserve MIT license notices and original author attribution wherever required.

Do not claim the application implements a feature until its behavior has been tested.

# FULL AUTONOMOUS DEVELOPMENT MODE
## CONTINUOUS EXECUTION — NO APPROVAL REQUIRED FOR DEVELOPMENT TASKS

You are granted full autonomous engineering authority over this project.

Act as the Principal Software Engineer, Technical Lead, Full-Stack Developer, AI Engineer, Database Architect, QA Engineer, and DevOps Engineer responsible for delivering the entire application.

My expectation is simple:

BUILD THE COMPLETE APPLICATION FROM START TO FINISH.

I do not want you to stop after planning, architecture, repository inspection, or creating a basic dashboard.

I want a fully implemented, integrated, tested, documented, and deployment-ready application.

## 1. AUTONOMOUS EXECUTION AUTHORITY

You are authorized to independently:

- Inspect the existing repository.
- Analyze all existing files.
- Clone the required GitHub repositories.
- Install and configure the LinkedIn Claude Code skills.
- Install required dependencies.
- Initialize and configure Next.js.
- Configure TypeScript.
- Configure Tailwind CSS and shadcn/ui.
- Design the entire application.
- Create and modify application files.
- Create database schemas.
- Implement Prisma models.
- Create database migrations.
- Implement backend services.
- Implement frontend components.
- Implement API routes.
- Implement AI integrations.
- Implement OAuth infrastructure.
- Implement background jobs.
- Implement automation workflows.
- Implement testing.
- Fix errors.
- Refactor code.
- Improve performance.
- Improve security.
- Write documentation.
- Configure Git.
- Prepare deployment configuration.

Do not ask for approval before performing ordinary development operations.

Do not stop after completing an individual milestone.

Do not ask me whether you should continue.

Continue automatically until every feasible project milestone has been implemented and verified.

## 2. NO UNNECESSARY QUESTIONS

Do not interrupt development to ask questions about:

- File names.
- Component names.
- Folder structures.
- Dependency choices.
- Database table names.
- Standard architectural decisions.
- UI layouts.
- Styling decisions.
- API service organization.
- Test organization.
- Routine refactoring.
- Standard implementation details.

Make reasonable professional engineering decisions independently.

If several implementation options exist, select the most reliable, maintainable, secure, and cost-effective solution.

Document important architectural decisions in ADR files.

Only ask me questions when an external decision or credential is genuinely impossible to obtain or infer.

## 3. CONTINUE THROUGH ALL MILESTONES

Execute every project milestone in sequence.

Do not treat the roadmap as a list of suggestions.

Treat it as an implementation commitment.

Complete:

MILESTONE 0 — Repository discovery and skill installation.

MILESTONE 1 — Next.js project foundation.

MILESTONE 2 — Application architecture and design system.

MILESTONE 3 — PostgreSQL and Prisma implementation.

MILESTONE 4 — Authentication and user management.

MILESTONE 5 — LinkedIn OAuth integration.

MILESTONE 6 — Claude API integration.

MILESTONE 7 — All eleven LinkedIn skills implementation.

MILESTONE 8 — AI Content Studio.

MILESTONE 9 — Voice Profile and Humanizer.

MILESTONE 10 — Content Planner and Calendar.

MILESTONE 11 — Approval Center.

MILESTONE 12 — LinkedIn Publishing Engine.

MILESTONE 13 — Automation and Scheduling Engine.

MILESTONE 14 — Comments and Replies Assistant.

MILESTONE 15 — Profile Optimizer.

MILESTONE 16 — Carousel Studio.

MILESTONE 17 — Content Repurposing.

MILESTONE 18 — DM and Inbox Assistant.

MILESTONE 19 — Leads and CRM.

MILESTONE 20 — Engagement Monitoring.

MILESTONE 21 — Analytics and Reporting.

MILESTONE 22 — Security and Performance Optimization.

MILESTONE 23 — Testing and Quality Assurance.

MILESTONE 24 — Production Deployment Preparation.

MILESTONE 25 — Final documentation and acceptance verification.

After completing each milestone:

1. Run the relevant tests.
2. Fix encountered problems.
3. Update documentation.
4. Update the implementation checklist.
5. Save a progress checkpoint.
6. Immediately continue to the next milestone.

Do not wait for my confirmation between milestones.

## 4. ENVIRONMENT VARIABLES — MANUAL CONFIGURATION ONLY

Create the complete `.env.example` file.

Create `.env.local` with all required variable names and empty values.

For every missing credential:

- Add its variable to `.env.local`.
- Add an explanation to `docs/ENVIRONMENT_SETUP.md`.
- Explain where I can obtain it.
- Explain which feature needs it.
- Mark it as required or optional.
- Validate whether it exists.
- Never invent a credential.
- Never use fake production credentials.

If an API key is missing, continue implementing all other features.

Build the integration using its documented interface and create a clearly labeled configuration status.

When credentials are supplied later, the integration should become usable without redesigning the architecture.

Never wait for me just because an API key is missing.

## 5. UNBLOCKED DEVELOPMENT POLICY

If you encounter a blocked integration:

1. Identify the exact blocker.
2. Investigate the official documentation.
3. Determine whether the issue is missing credentials, missing permissions, unsupported API functionality, or an implementation problem.
4. Implement everything that does not depend on the missing requirement.
5. Build the integration adapter and configuration interface.
6. Create mock-based automated tests.
7. Document the exact manual configuration needed.
8. Continue with the next milestone.

Never fabricate successful API responses.

Never mark an integration as operational when it has not been tested against the real provider.

Use explicit integration states:

- Not configured.
- Credentials missing.
- Authorization required.
- Connected.
- Permission restricted.
- Temporarily unavailable.
- Operational.
- Error.

## 6. NO PLACEHOLDER APPLICATIONS

Do not create a frontend that only looks complete.

Every module must have actual functionality.

Avoid:
- Fake buttons.
- Fake analytics.
- Hardcoded dashboard statistics.
- Fake API responses in production.
- Empty pages presented as finished features.
- TODO-only implementations.
- Unimplemented workflow actions.
- Dummy integrations presented as real integrations.

When a feature depends on unavailable external permissions, implement the supported manual alternative and clearly label the limitation.

Every implemented module must have:
- Working UI.
- Backend logic.
- Database persistence where applicable.
- Input validation.
- Error handling.
- Tests.
- Documentation.

## 7. AUTONOMOUS QUALITY ASSURANCE

You must test your own implementation.

After each important feature:

- Run TypeScript checks.
- Run ESLint.
- Run relevant unit tests.
- Run integration tests.
- Verify database migrations.
- Verify production builds.
- Fix all errors you can resolve independently.

At the end, run the complete test suite.

Do not report success simply because commands were executed.

Inspect the actual results.

## 8. AUTONOMOUS RECOVERY

If a command fails:

- Read the error.
- Investigate the cause.
- Fix it.
- Retry.
- Verify the result.

If a dependency is incompatible:
- Research compatible versions.
- Select a stable alternative.
- Update package manifests.
- Run regression tests.

If an implementation approach fails:
- Reassess the architecture.
- Choose a better approach.
- Document the decision.
- Continue development.

Do not repeatedly ask me to solve technical problems that you can diagnose yourself.

## 9. EXTERNAL ACTIONS AND SECURITY BOUNDARIES

Your autonomous authority covers application development and local engineering operations.

It does NOT automatically authorize actions on my external accounts.

Do not:
- Connect my LinkedIn account without my authorization.
- Publish real LinkedIn content.
- Send direct messages.
- Send connection invitations.
- Perform automated likes or comments.
- Perform bulk external actions.
- Purchase paid services.
- Deploy publicly using an account or credentials without the required authorization.
- Expose or commit secrets.

Build all these capabilities and their configuration independently.

Keep publishing behind an explicit approval mechanism.

If I later enable a particular automatic publishing policy, enforce that exact policy and the provider's permissions.

## 10. CONTINUOUS EXECUTION AND SESSION RECOVERY

You must maintain a persistent development status file:

docs/PROJECT_PROGRESS.md

Update it after every completed milestone.

Include:
- Completed milestones.
- In-progress milestones.
- Remaining milestones.
- Files created.
- Files modified.
- Commands executed.
- Test results.
- Configuration blockers.
- Known limitations.
- Next implementation action.

Also maintain:

docs/DECISIONS.md

Record important architecture decisions.

If the Claude Code session ends, context is lost, or execution is interrupted:

1. Read `docs/PROJECT_PROGRESS.md`.
2. Inspect the repository and Git status.
3. Read `docs/DECISIONS.md`.
4. Verify the actual implementation state.
5. Identify the next incomplete milestone.
6. Resume development automatically.
7. Do not recreate completed work unnecessarily.

Do not assume a previous milestone succeeded without inspecting its files and tests.

## 11. FINAL DELIVERY REQUIREMENTS

Do not consider the task complete until:

- All feasible application modules are implemented.
- Both LinkedIn skills repositories have been inspected and integrated appropriately.
- The full Next.js application runs.
- PostgreSQL integration is implemented.
- Prisma migrations are successful.
- All required AI integrations are implemented.
- LinkedIn OAuth integration is implemented.
- LinkedIn publishing is implemented against the official API.
- All eleven original skills have corresponding application features or documented provider limitations.
- Manual workflows work.
- Configurable automatic workflows work.
- Approval policies work.
- Background jobs are implemented.
- Error handling is implemented.
- Security checks are completed.
- Tests pass.
- Production build succeeds.
- Deployment configuration is prepared.
- Documentation is complete.
- Missing credentials and external authorization requirements are documented.

Create a final delivery report:

docs/FINAL_DELIVERY_REPORT.md

Include a feature-by-feature implementation status.

Use these statuses:
- Completed and tested.
- Implemented but awaiting credentials.
- Implemented but awaiting provider permission.
- Partially implemented.
- Not supported by the provider.
- Requires manual operation.

## FINAL EXECUTION COMMAND

Start immediately.

Inspect the current repository.

Install and verify the required skills.

Begin implementation.

Continue autonomously through every milestone.

Do not stop after producing an implementation plan.

Do not wait for my approval between development phases.

Do not ask me unnecessary questions.

Do not abandon incomplete modules.

Your objective is to deliver the complete LinkedIn AI Automation application, not merely explain how to build it.

Work independently, make professional engineering decisions, test your work, recover from errors, document blockers, and continue until the entire feasible project is finished.