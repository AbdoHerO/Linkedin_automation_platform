# User Guide

Your personal LinkedIn career assistant. Four sections in the sidebar, plus Settings and the video guide at the bottom.

```
Content (home)   Jobs   Engagement   Profile        ⚙ Settings · ▶ Video guide
```

Rule that never changes: nothing is published, commented, sent or changed on LinkedIn unless you approve it — or you turned on **Auto Publish** for your daily posts and the post passed your rules. Comments, messages and invitations are always drafts you send yourself (LinkedIn does not allow apps to do it).

## First run
1. **/setup** → create the owner account (email + strong password; in production also the `SETUP_TOKEN` from CloudForge → Secrets).
2. **Settings → LinkedIn connection** → *Connect LinkedIn* → approve on LinkedIn → confirm "this is my personal profile".
3. **Profile → My voice**: paste three of your own posts → *Write my voice.md* → review and save. Every writer uses it.
4. **Profile → My career facts** (recommended): real roles, results with numbers, turning points, lessons, positions. Posts, CVs and cover letters use these instead of inventing.
5. **Jobs → My CV** (if you are looking): upload your CV (PDF) or paste it.

## Content — one place from idea to publication
- **Today** (top): posts waiting for you, your next scheduled post, what was published this week, new job matches, and notifications.
- **Generate post**: type an idea — or leave it empty and the AI picks from your plan, idea bank or topics. Choose the language (English, French, Arabic, Darija) and whether you want an image:
  - *AI picks the best style*, *Template* (a clean card with a quote, a number or a list from your post — free), or *AI illustration* (OpenAI GPT Image, needs a key, paid per image).
  - More options: length and post type. Other starting points: *From an article or video*, *Carousel (PDF)*, *Learn from a post I like*, *Plan my week*.
- **The feed**: filter *Needs review · Ready to publish · Scheduled · Published · Failed · All*. Each card shows the image, the text, the scores and the one action that fits:
  - **Approve** (disabled while a missing fact `{{…}}` is left — fill it with *Edit*),
  - **Publish now** (live checks first) or **Schedule**,
  - **Unschedule**, **View on LinkedIn**, and on failure the error in plain words.
  - The **…** menu: rewrite the text, new template or AI image, remove the image, delete.
- **Edit** opens the full editor: the three hooks, text, hashtags, humanizer, quality audit, media and version history. Every save is a new version; changing anything after approval means approving again.
- **Calendar view** shows the same posts by day.

### Daily posts and Auto Publish
- **Daily posts** (button at the top of Content): posting days, time, topics, image style, and the Auto Publish rules. On each posting day the AI writes one post (and its image) about two hours before your posting time.
- **Auto Publish: OFF** (default): daily posts wait in *Needs review*.
- **Auto Publish: ON**: a daily post that passes **all** your rules — quality ≥ your minimum, human score ≥ your minimum, no missing facts, LinkedIn connected — is approved by the system (recorded as such) and scheduled for your posting time. Anything else waits for you, with the reason. Turning it off cancels the automatic schedules (those posts stay approved). Posts you generate yourself always wait for you.

## Jobs
Upload or paste your CV once; set what you're looking for (roles, places, remote/hybrid/on-site, minimum salary, level). *Find jobs* searches automatically when the JSearch key is configured; you can always *Add a job* by pasting an ad or a link. Each job gets a match score with reasons and missing keywords. Save the good ones and track them: Saved → Applied → Interview → Offer / Rejected. For any job: *Tailor my CV*, *Write cover letter*, *Prepare interview* — built only from your real facts.

## Engagement (drafts you send yourself)
- **Comments**: paste someone's post → *Suggest comments* → copy one, post it on LinkedIn, mark it as posted.
- **Replies**: paste the comments under your post → sorted by priority with two reply options each.
- **People**: people worth knowing for your career (from who engaged with you, or added by you), follow-ups and connection notes.
- **Messages**: paste conversations → sorted, with suggested replies.

## Profile
**Analyze My Profile**: upload LinkedIn's "Save to PDF" export of your profile or paste its sections → score out of 100, missing keywords for your target roles, and improved headline, About and experience side by side with *Copy* (LinkedIn has no API to change your profile: you paste the text yourself). Also **My voice** and **My career facts**.

## Settings
Language and timezone of your posts, monthly AI budget, and the LinkedIn connection. Technical options (AI model, publishing API, policies, system & audit) are folded under *Advanced* — you normally never need them.
- **AI agents (MCP)**: create a token so an AI agent (Claude Code, Claude Desktop, Cursor…) can work in your account — write and publish posts, update your voice and career facts, manage your CV and applications. Choose its permissions (read, write, approve, publish), copy it once, revoke it any time. See [MCP.md](MCP.md).
- **Email (Gmail)**: connect your Gmail (send-only permission) and send emails from your own address — **Email my application** on a job (cover letter prefilled, attach your CV, the job is marked Applied), **Send email** on a person in People. Sent emails appear in your Gmail Sent folder. Setup: [GMAIL_SETUP.md](GMAIL_SETUP.md).
- **Users** (owner and admins): invite other people with a one-time link; each gets a private workspace and connects their own LinkedIn. See [MULTI_USER.md](MULTI_USER.md).

## Arabic and Darija
Choose the language per post. Arabic/Darija text and images are right to left; the top bar's language icon switches the whole interface to right-to-left.

## Video guide
**Video guide** (bottom of the sidebar): nine minutes over every section, French voice-over, Arabic or French subtitles (or none). It is rendered live by the app from its own screens, so there is nothing to download. Chapters and a clickable transcript sit next to it; `Space` plays or pauses, the arrows move 5 seconds, `F` is full screen, `C` changes the subtitles. A link like `/guide?t=95` opens it at 1:35.
