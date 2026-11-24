# Multi-user: giving the assistant to other people

One deployment can serve several people. Each person gets a **private workspace** and works exactly like the owner: their own LinkedIn profile, posts, CV, jobs, voice, career facts, people and AI agent tokens.

## How to add someone

1. The owner (or an admin) opens **Settings → Users**.
2. Under **Invite someone**, enter a name and an email, and choose a role:
   - **Member**: uses the app for themselves.
   - **Admin**: can also invite and disable members. Only the owner can create admins.
3. Click **Create invitation link** and send the link to the person yourself. Nothing is emailed. The link works **once** and expires after **7 days**; a new invite for the same email replaces the old link.
4. The person opens the link, chooses a password (at least 12 characters, three character types) and lands in their own empty workspace, signed in.
5. They then set up their account like you did:
   - **Settings → LinkedIn connection → Connect LinkedIn**, with their own LinkedIn account;
   - **Profile → My voice** and **My career facts**;
   - **Jobs → My CV**;
   - **Settings → General**: language, timezone and AI budget;
   - optionally **Settings → AI agents (MCP)** for their own agent tokens.

From **Settings → Users**, the owner sees everyone, the pending invites (which can be revoked), and each user's role, LinkedIn status, post and job counts, and last sign-in. The owner can also **disable** an account:
- the person is signed out;
- their agent tokens stop working;
- their data is kept, and the account can be enabled again.

The owner account can't be disabled, and admins can't act on the owner or on other admins.

## What is private and what is shared

| Private to each user | Shared by everyone on the server |
|---|---|
| Posts, versions, approvals, schedules, images | The **keys shared for everyone** in Settings → API keys (Claude, OpenAI images, JSearch, Apify, LinkedIn and Google apps): **you pay** for the usage of everyone who has no key of their own. Each person can add **their own** keys there (they win for that person). Each user also has a monthly AI budget in Settings → General |
| LinkedIn connection and tokens (one LinkedIn account per app user, enforced) | The **LinkedIn developer app** (`LINKEDIN_CLIENT_ID` / `SECRET`) and its **callback URL**; the **Google OAuth client** for Gmail (`GOOGLE_CLIENT_ID` / `SECRET`) and its redirect URI |
| CV, job targets, jobs, cover letters, interview prep | The domain, the database server, the scheduler |
| Voice profile, career facts, profile analyses |  |
| People, comment/reply/message drafts | |
| Notifications, policies, AI usage, audit log | |
| AI agent (MCP) tokens | |
| Gmail connection and the emails sent from it | |

Isolation is enforced in the data layer: every query is scoped to the signed-in user (or to the token's owner for MCP). The integration tests `ownership-and-limits`, `mcp` and `user-admin` check it. Admins see counts on the Users page, never other people's content.

## The LinkedIn callback URL is common to all users: yes

All users go through **the same LinkedIn developer app**, so there is **one** redirect (callback) URL for everyone:

```
https://auto-link.abdocloud.com/api/integrations/linkedin/callback
```

It is already registered in the LinkedIn Developer Portal, so there is **nothing to add per person**.

When someone clicks **Connect LinkedIn**, LinkedIn asks *them* to sign in and approve. The app receives *their* token at the same callback, tied to *their* app account by a one-time `state` value. Their token is stored encrypted, under their user only.

- **One LinkedIn account per app user.** The same LinkedIn account can't be connected to two app users ("This LinkedIn account is already connected to another user of this app").
- **Products.** The app uses the self-serve LinkedIn products **Share on LinkedIn** (`w_member_social`) and **Sign In with LinkedIn using OpenID Connect**. Any LinkedIn member can authorize them.
- **Daily limits.** LinkedIn applies per-member and per-application limits. For a small group this is not a concern.
- **Consent screen.** It shows your developer app's name and logo. Choose a neutral app name if you share the app.

The callback URL changes only if someone installs **their own copy** of the app on another domain. Then they need their own LinkedIn developer app, with their own callback URL `https://<their-domain>/api/integrations/linkedin/callback` and their own keys.

## Costs and limits to keep in mind

- **AI costs.** A person's Claude, OpenAI and JSearch usage is billed to their own key when they added one in Settings → API keys, otherwise to the key you shared for everyone. Ask each person to set a monthly AI budget in Settings → General.
- **Scheduler.** It runs for all users: daily posts are generated per user, at each user's own posting time and timezone.
- **Publishing.** Each user publishes only to their own LinkedIn profile, after their own approval, or under their own Auto Publish rules.
