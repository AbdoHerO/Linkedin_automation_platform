# API keys and apps (Settings → API keys)

Since 2026-11-24, the provider keys are managed **in the app**, not in the server's environment file. Anyone who uses the app can set them up from the browser.

## What is managed there

| Service | Fields | Without it |
|---|---|---|
| Claude (Anthropic) | API key | AI features are off; writing and managing by hand still works |
| LinkedIn app | Client ID, Client secret | Nobody can connect LinkedIn; posts are published by hand |
| Google (Gmail) | Client ID, Client secret | Emails are sent from your mailbox by hand |
| OpenAI images | API key, image model (optional) | Posts use the built-in image templates |
| JSearch | RapidAPI key | Jobs are added by pasting the ad or its link |
| Apify | API token | Engagement is imported by pasting or uploading it (Apify also needs a compliance review) |

## Who uses which key

Each value can be saved in two places:

- **For everyone (workspace):** only the owner or an admin can save it. It is used by every account that has no key of its own. The owner pays for that usage.
- **Just for me (personal):** anyone can save it. It is used only for that person and wins over the shared one, so that person uses their own account and billing.

For each user, the app looks for a value in this order:

1. the user's own value;
2. the workspace value;
3. the server environment variable of the same name.

The third step keeps older installs working. `OPENAI_KEY` is accepted as an alias of `OPENAI_API_KEY`.

An OAuth app (LinkedIn or Google) is taken **as a pair** from a single place. A personal Client ID is never combined with a shared Client secret.

The LinkedIn and Google **redirect URLs** are the same for everybody. The page shows them with a copy button:

- `<APP_URL>/api/integrations/linkedin/callback`
- `<APP_URL>/api/integrations/google/callback`

## Security

Values are protected as follows:

- **Encryption.** They are stored AES-256-GCM encrypted, in the `AppCredential` table, with the server's `APP_ENCRYPTION_KEY`. Each ciphertext is bound to its owner and name, so a value copied to another row does not decrypt.
- **Never shown again.** The page shows only the last 4 characters of a secret. A non-secret setting, such as a Client ID or a model name, is shown in full.
- **Audit.** Every save, removal and "Make it private" is written to the audit log (`credential.saved`, `credential.removed`, `credential.made_private`) with the setting's name and scope, never the value.
- **Make it private.** An owner or admin can turn a provider's shared keys into their own keys with "Make it private (only me)". The values are re-encrypted on the server for that person and never shown. The other accounts stop using them at once.
- **Agents.** AI agents (MCP tokens) cannot read or change keys.
- **Account deletion.** Deleting an account deletes its personal keys. Shared keys stay.
- **Caching.** Values are cached for up to 15 seconds per process. A change applies to the other process, the scheduler, within that time, with no restart.

When a value is saved, the app also cleans it:

- It removes a pasted `NAME=` prefix with the field's exact name.
- It rejects other `SOMETHING=value` lines, spaces, and values that are too short.

**Check the key** makes a free, read-only call:

- Claude: model metadata.
- OpenAI: the model list.
- Apify: the account.

There is no check for LinkedIn, Google or JSearch, because a check would need a sign-in or would use quota. Those keys are verified when you connect, or on the first search.

## What stays in the server environment

These are infrastructure settings. The app needs them before anyone can sign in, or they belong to the operator:

- `DATABASE_URL`
- `AUTH_SECRET`
- `APP_ENCRYPTION_KEY`
- `APP_URL`
- `CRON_SECRET`
- `SETUP_TOKEN`
- the storage settings (`S3_*`)
- Trigger.dev
- `LINKEDIN_API_VERSION` and `LINKEDIN_SCOPES`

## Code

| File | Role |
|---|---|
| `src/lib/config/providers.ts` | The catalog: fields, help and validation. It holds no secrets and is shared with the browser. |
| `src/lib/config/credentials.ts` | The store: resolution, cache, OAuth pairs and the `configured.*(userId)` checks. Server only. |
| `src/services/credentials.ts` | Permissions, audit, the overview for the page, and the key checks. |
| `src/app/(app)/settings/keys/*` | The page and its Server Actions: `saveCredentialsAction`, `removeCredentialAction`, `testCredentialAction`, `makePrivateAction`. |
