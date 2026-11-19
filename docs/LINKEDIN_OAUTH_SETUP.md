# LinkedIn OAuth Setup

Your LinkedIn Developer app **"Automation Assistant"** has the products **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**, and the scopes `openid profile email w_member_social`. The Company Page is only the app's registration owner; **the app publishes to your personal member profile**.

## 1. Developer Portal configuration
1. developer.linkedin.com → My apps → Automation Assistant → **Auth** tab.
2. Copy the **Client ID** into `LINKEDIN_CLIENT_ID`.
3. **Generate a new Client Secret** (the previous one was exposed during setup) and put it in `LINKEDIN_CLIENT_SECRET`. Never commit it, never paste it into a chat.
4. Under **OAuth 2.0 settings → Authorized redirect URLs for your app**, add exactly:
   - Local: `http://localhost:3000/api/integrations/linkedin/callback`
   - Production: `https://<your real domain>/api/integrations/linkedin/callback` (add it after your first deploy, when you know the domain)
5. Check **Products**: both products show "Added". Scopes under "OAuth 2.0 scopes": `openid`, `profile`, `email`, `w_member_social`.

## 2. Connect from the app
1. Sign in to the app → **Integrations**.
2. Click **Connect LinkedIn** → a dialog lists the exact scopes → **Continue to LinkedIn**.
3. Sign in with the LinkedIn account you want to publish as (your personal account) and approve.
4. Back in the app, verify the identity shown (name, email, `urn:li:person:…`) and click **"Yes, this is my personal profile"**. Publishing stays disabled until you do.
5. Optional: **Check connection** runs token introspection (no posting).

## 3. What the app does (security)
- Authorization Code Flow with a 32-byte random `state`, stored **hashed** in the database (single use, 10-minute expiry) and in an httpOnly `SameSite=Lax` cookie scoped to `/api/integrations/linkedin`. A mismatch returns an error and nothing is exchanged.
- Requests exactly the configured scopes; never adds scopes automatically.
- Token exchange happens server-side; the access token is encrypted with AES-256-GCM (`APP_ENCRYPTION_KEY`, additional authenticated data bound to the account) and never sent to the browser, logs or audit records.
- Identity from OpenID Connect `GET https://api.linkedin.com/v2/userinfo`; author URN `urn:li:person:{sub}`.
- Ownership confusion guards: a LinkedIn member already linked to another app user is rejected; reconnecting with a *different* member is rejected; only one personal profile per owner in V1.
- Tokens last **60 days**. LinkedIn issues refresh tokens only to approved partners, so the app reminds you 7 days before expiry (notification + optional workflow) and you click **Reconnect** (LinkedIn usually skips the consent screen if you are still signed in).
- **Disconnect** deletes the tokens and cancels scheduled publications. LinkedIn documents no revocation endpoint: also remove the app in LinkedIn → Settings & Privacy → Data privacy → Permitted services.

## 4. Publishing details
- `POST https://api.linkedin.com/rest/posts` with `Linkedin-Version: 202611` and `X-Restli-Protocol-Version: 2.0.0`; commentary in LinkedIn "little text format" (reserved characters escaped, hashtags as `{hashtag|\#|tag}`).
- If the Posts API returns **403** for a text post (possible for Share-on-LinkedIn-only apps), the app retries once through the **ugcPosts** API documented on the Share on LinkedIn page (a 403 means nothing was created, so this cannot double-post). Configurable in Settings.
- Images, videos and PDF documents: uploaded through the Images/Videos/Documents APIs with your person URN as owner, then attached to the post.
- Every publication requires an approval bound to the exact content version, passes pre-flight checks, and uses an idempotency key. Ambiguous outcomes (timeouts, 5xx) are marked **unknown** and must be resolved by you before any retry.

## 5. Manual sandbox test (no unwanted public post)
LinkedIn offers no sandbox for members. To verify publishing safely:
1. Integrations → **Verify publishing → Publish a test post…** → type `PUBLISH TEST POST`.
2. The app publishes a short **connections-only** test post and shows its link.
3. Open it on LinkedIn to confirm, then click **Delete the test post** (calls `DELETE /rest/posts/{urn}`).
Automated tests never call LinkedIn (all requests are mocked).

## 6. Limitations (official API)
| Need | Status | Why | Alternative |
|---|---|---|---|
| Publish comments / replies via API | Not available | Requires `w_member_social_feed` (Community Management API, partner approval) | Drafts you post manually ("Mark as posted manually") |
| Likes / reactions | Not implemented | Same permission; also artificial engagement | — |
| Read your feed, inbox, historical posts | Not available | `r_member_social`, Messages API, feed access are restricted | Paste or import (CSV) |
| Post analytics | Not available | `r_member_postAnalytics` (Community Management API) | Manual entry / CSV import of LinkedIn's analytics export |
| Edit profile fields | Not available | No API | Copy rewrites from Profile Optimizer |
| Connection invitations / DMs | Never automated | No member API; LinkedIn User Agreement | Drafts only |
| Company Page publishing | Disabled in V1 | Brief: personal profile only | Data model ready (`AccountType.ORGANIZATION_PAGE`) |
