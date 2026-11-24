# Gmail: send email from your own address

**Settings → Email (Gmail)** connects a Gmail account so the app can send emails **from that address**: applications to recruiters, follow-ups. The Gmail API sends them, and they appear in your Gmail **Sent** folder exactly as if you had written them in Gmail.

- **Permission requested:** `https://www.googleapis.com/auth/gmail.send` (send only; the app can **never read, search or delete** your mail), plus your basic identity (`openid email profile`) so it knows which address is connected.
- **Where you send from:**
  - a job: **Email my application**, prefilled with your cover letter; attach your CV and the job is marked *Applied*;
  - a person in **People**: **Send email**;
  - **Settings → Email**: **Send me a test email**;
  - AI agents: the MCP tool `send_email`. It is **off by default**: it needs a token with the **Email** permission *and* the policy **Send email** set to *Automatic* in Settings → Advanced: policies.
- **Safety:**
  - limits of 30 emails per hour and 200 per day per user, at most 20 recipients, and 3.5 MB of attachments;
  - `{{placeholders}}` block sending;
  - every email is listed in Settings → Email and on its job, and audited. The audit stores domains, not addresses or text.
- **Security:** the tokens are encrypted (AES-256-GCM) like LinkedIn's. **Disconnect** deletes them and asks Google to revoke the access.

## One-time setup (the server owner, about 10 minutes)

1. Open **https://console.cloud.google.com** and create a project, for example "LinkedIn AI Assistant".
2. **APIs & Services → Library**: search **Gmail API** and click **Enable**.
3. **Google Auth Platform** (formerly "OAuth consent screen") → **Get started**:
   - App name (shown to users on Google's consent screen), support email;
   - Audience **External**; contact email.
4. **Data access → Add or remove scopes**: add `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and **`.../auth/gmail.send`**. Gmail send is a *sensitive* scope.
5. **Audience → publishing status.** Choose one:
   - **Testing.** Add each Gmail address that will connect under **Test users** (yours, and your invited users'). In Testing, Google expires the access after **7 days**, so you click *Reconnect Gmail* once a week.
   - **In production (unverified).** Click **Publish app**. Users see a "Google hasn't verified this app" screen; they click *Advanced → Go to app* once. The access then lasts until revoked. There's a limit of 100 users while unverified.
   - Google verification (privacy policy, homepage, demo video) removes the warning screen. It's optional for personal use.
6. **Clients → Create client → Web application**:
   - **Authorized redirect URIs:** `https://auto-link.abdocloud.com/api/integrations/google/callback`. Add `http://localhost:3000/api/integrations/google/callback` too for local development.
   - Copy the **Client ID** and **Client secret**.
7. In the app, open **Settings → API keys → Google (Gmail)**. Choose **For everyone** (owner or admin) or **Just for me**, paste the **Client ID** and the **Client secret**, then click **Save**. The redirect URI to register in step 6 is shown on the same card, with a copy button. No restart is needed. The old environment variables `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` still work as a fallback.
8. In the app, go to **Settings → Email (Gmail) → Connect Gmail**, allow **Send email on your behalf**, then click **Send me a test email**.

## Several users

Like LinkedIn, everyone uses **the same Google OAuth client and the same redirect URI**. There's nothing to add per person, except adding their address as a *Test user* while the app is in Testing. Each person connects their own Gmail. One Gmail account can be connected to only one app user. See [MULTI_USER.md](MULTI_USER.md).

## Troubleshooting

| Message | Fix |
|---|---|
| "Gmail is not set up yet" | Steps 6–7: add the Client ID and Client secret in Settings → API keys |
| Google shows `redirect_uri_mismatch` | Register the exact URI shown in Settings → Email (scheme, domain and path must match) |
| "Google did not grant Send email on your behalf" | Connect again and keep the box ticked on Google's consent screen |
| "Reconnect needed" / "Google no longer allows sending" | The access was removed or expired (Testing mode: every 7 days). Click **Reconnect Gmail** |
| "Too many emails this hour/today" | The app's limits (30/hour, 200/day) protect your Gmail account's reputation |
