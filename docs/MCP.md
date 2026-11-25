# AI agents (MCP server)

The app is also an **MCP server** (Model Context Protocol). An AI agent you trust (Claude Code, Claude Desktop, Cursor, VS Code, or your own agent) can work in your account: write and publish posts, update your voice and career facts, manage your CV and job applications, prepare comments and connection notes.

- Endpoint: `https://<your-domain>/api/mcp`, for example `https://auto-link.abdocloud.com/api/mcp`.
- Transport: Streamable HTTP, stateless, JSON responses (MCP spec 2025-06-18; SDK `@modelcontextprotocol/sdk` 1.32.2).
- Authentication: `Authorization: Bearer alk_…`, a **personal access token** you create in **Settings → AI agents (MCP)**.
- Tools: 57. The full, generated list with every argument is in [MCP_TOOLS.md](MCP_TOOLS.md) (`npm run docs:mcp`).
- Code:
  - `src/app/api/mcp/route.ts`: the route.
  - `src/lib/mcp/`: the tools.
  - `src/services/api-tokens.ts`: the tokens.

## 1. Create a token

1. Open **Settings → AI agents (MCP)**.
2. Give the token a name (one token per agent, so you can revoke one without touching the others).
3. Choose the permissions (scopes):

| Scope | What the agent can do | Tools |
|---|---|---|
| `read` (always on) | See posts, jobs, CV, voice, career facts, people, notifications | 15 |
| `write` | Generate and edit drafts, images, voice, career facts, CV, job targets, job documents, people. AI calls use your monthly AI budget | 35 |
| `approve` (sensitive) | Approve a post version in your name, like clicking **Approve** | 1 |
| `publish` (sensitive) | Publish now, schedule, unschedule approved posts on your LinkedIn profile, switch **Auto Publish** | 4 |
| `email` (sensitive) | Send email from your connected Gmail (`send_email`). Also needs the policy **Send email** on *Automatic*, which is *Manual only* by default | 1 |

4. Choose an expiry: 30 days, 90 days, 1 year or never.
5. **Copy the token now.** It is shown once. Only a SHA-256 hash is stored.

A token acts **as you** and only as you: it can never read or change another user's data. Revoke it from the same page; the agent is cut off immediately. If an admin disables your account, all your tokens stop working too.

With `write` + `approve` + `publish`, an agent can go from idea to a published LinkedIn post without you clicking anything. Give these two scopes only to an agent you trust. Every call the agent makes is recorded in the audit log (actor **AGENT**, action `mcp.<tool>`, token name; post text and CVs are never logged).

## 2. Connect a client

**Claude Code**

```bash
claude mcp add --transport http linkedin-assistant https://auto-link.abdocloud.com/api/mcp \
  --header "Authorization: Bearer alk_…"
```

**JSON config** (`.mcp.json`, Cursor, VS Code and other clients that support HTTP servers with headers)

```json
{
  "mcpServers": {
    "linkedin-assistant": {
      "type": "http",
      "url": "https://auto-link.abdocloud.com/api/mcp",
      "headers": { "Authorization": "Bearer alk_…" }
    }
  }
}
```

**Clients that only start local (stdio) servers**, such as a Claude Desktop config file, use the `mcp-remote` bridge:

```json
{
  "mcpServers": {
    "linkedin-assistant": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://auto-link.abdocloud.com/api/mcp", "--header", "Authorization: Bearer alk_…"]
    }
  }
}
```

**Test with curl**

```bash
curl -s https://auto-link.abdocloud.com/api/mcp \
  -H "Authorization: Bearer alk_…" \
  -H "Accept: application/json, text/event-stream" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## 3. What agents can do

The agent only **sees** the tools its scopes allow (`tools/list` is filtered), and a tool outside the scopes is refused even if called by name.

| Area | Tools |
|---|---|
| Account | `get_account` (call first), `list_notifications`, `mark_notifications_read` |
| Posts | `list_posts`, `get_post`, `generate_post`, `create_post`, `edit_post`, `add_post_image`, `attach_post_media`, `remove_post_image`, `delete_post` |
| Approval and publishing | `approve_post`, `publish_post_now`, `schedule_post`, `unschedule_post` |
| Daily posts | `get_daily_posts_settings`, `update_daily_posts_settings`, `set_auto_publish` |
| Weekly tech news | `get_weekly_news`, `update_weekly_news`, `generate_weekly_news` |
| Voice | `get_voice_profile`, `update_voice_profile`, `build_voice_from_posts` |
| Career facts | `list_career_facts`, `save_career_fact`, `delete_career_fact` |
| LinkedIn profile | `get_linkedin_profile`, `update_linkedin_profile_text`, `analyze_profile` |
| CV and targets | `get_cv`, `set_cv`, `set_job_targets` |
| Jobs | `search_jobs`, `add_job`, `list_jobs`, `get_job`, `score_jobs`, `set_job_stage`, `update_job_notes`, `delete_job` |
| Application documents | `write_tailored_cv`, `write_cover_letter`, `prepare_interview`, `save_job_document` |
| Engagement (drafts) | `suggest_comments`, `list_comment_drafts`, `mark_comment_posted`, `suggest_replies`, `mark_reply_posted`, `draft_connection_note`, `list_message_drafts`, `mark_message_sent` |
| People | `list_people`, `get_person`, `save_person`, `set_person_status`, `log_interaction` |
| Email | `send_email` (scope `email`, policy `SEND_EMAIL`), `list_emails` |

### Typical workflows

**Write and publish a post**

1. `generate_post` with `{ "idea": "…", "language": "FR" }`; it returns a `postId`.
2. `get_post` shows the text, the three hooks, and the missing facts (`{{…}}`).
3. `edit_post` fills every placeholder with true facts. Ask the owner when you don't know them.
4. `add_post_image` with `{ "mode": "template" }` (free) or `"ai"` (OpenAI, paid).
5. `get_post` again, then `approve_post` with `{ postId, versionId: currentVersion.id }`.
6. `publish_post_now`, or `schedule_post` with `{ "at": "2026-11-25T08:30:00+01:00" }`.

**Change my voice / my career**

- Voice:
  - `get_voice_profile`, then `update_voice_profile` with only the fields to change;
  - or `build_voice_from_posts` with 3 to 8 of your posts.
- Career facts: `list_career_facts`, then `save_career_fact` with `{ kind: "RECEIPT", title, body, numbers }`.
- CV and targets: `set_cv` with `{ text }` (the full CV), then `set_job_targets`.

**Apply for a job ("postuler")**

1. `search_jobs` or `add_job` (the ad text, or a public link), then `list_jobs` sorted by score.
2. `get_job` returns the match analysis, the missing keywords and the `applyUrl`.
3. `write_tailored_cv`, `write_cover_letter`, and optionally `prepare_interview`.
4. **Send the application.** Either apply on the employer's site (by you, or by your agent with its own browser tools), or, when the ad gives an email address, use `send_email` with `{ to, subject, body, attachments: [{ filename: "CV.pdf", contentBase64 }], jobId, markApplied: true }`. The email leaves from your own Gmail (see [GMAIL_SETUP.md](GMAIL_SETUP.md)).
5. `set_job_stage` with `{ stage: "APPLIED" }` (the date is recorded), then `update_job_notes`. Later, `set_job_stage` to `INTERVIEW` / `OFFER` / `REJECTED`.

## 4. Safety rules (enforced by the server, not by the agent)

- **Same services as the app.** Every tool calls the same code as the buttons, so every rule applies. That includes:
  - ownership checks;
  - an approval bound to the exact version (content hash);
  - any edit or image change invalidates the approval;
  - placeholders `{{…}}` block approval;
  - the publish preflight (LinkedIn connected and allowed to publish, approval valid, daily publish limit, policies);
  - the monthly AI budget and the provider rate limits.
- **LinkedIn limits.** LinkedIn does not let apps comment, reply, like, send messages or invitations, or edit a profile. The engagement tools return drafts, and the owner (or the agent with its own browser) posts them by hand, then marks them as posted.
- **Your automation policies apply to agents.** In Settings → Advanced: policies, an action set to **Manual only** (only when you click) or **Disabled** is refused to agents. The tool reference lists the policy behind each tool. The defaults let agents generate, save drafts and request approval. They can publish only what is approved.
- **Rate limit.** 120 tool calls per minute per token. Invalid tokens are throttled per client IP.
- **Errors** come back as a normal tool result with `isError: true`, for example `APPROVAL_REQUIRED: Cannot publish: …` or `CONFLICT: This post changed since you read it…`. Nothing partial is left behind.
- **Long calls.** AI tools can take up to a minute. The app allows 300 s. Behind Cloudflare, requests over 100 s are cut, so generate text and image in two calls (`generate_post`, then `add_post_image`).

## 5. Multi-user

Each user creates their own tokens in their own Settings. A token only ever sees its owner's workspace. See [MULTI_USER.md](MULTI_USER.md).
