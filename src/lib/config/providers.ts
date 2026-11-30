/**
 * The providers whose keys are managed in Settings → API keys (no secrets here: labels, help and validation only,
 * so client components can import it). The values themselves live encrypted in `AppCredential`
 * (see src/lib/config/credentials.ts) and never reach the browser.
 */

export type ProviderId = "anthropic" | "linkedin" | "google" | "openai" | "jsearch" | "apify";

export type CredentialName =
  | "ANTHROPIC_API_KEY"
  | "LINKEDIN_CLIENT_ID"
  | "LINKEDIN_CLIENT_SECRET"
  | "GOOGLE_CLIENT_ID"
  | "GOOGLE_CLIENT_SECRET"
  | "OPENAI_API_KEY"
  | "OPENAI_IMAGE_MODEL"
  | "OPENAI_TEXT_MODEL"
  | "JSEARCH_API_KEY"
  | "APIFY_TOKEN";

export type CredentialScope = "personal" | "workspace";

export interface CredentialField {
  name: CredentialName;
  label: string;
  /** Secrets are write-only: the UI shows only the last 4 characters. Non-secret settings are shown in full. */
  secret: boolean;
  /** Needed for the provider to work (an optional setting has a default). */
  required: boolean;
  placeholder: string;
  minLength: number;
  maxLength: number;
  /** Extra format check; returns an error message or null. */
  check?: (value: string) => string | null;
}

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  /** What the app does with it, in one line. */
  purpose: string;
  /** What happens without it. */
  without: string;
  optional: boolean;
  fields: CredentialField[];
  /** Where to get the key. */
  getKeyUrl: string;
  getKeySteps: string[];
  /** OAuth apps: the callback path to register at the provider (the full URL is built from APP_URL). */
  callbackPath?: string;
  /** A free, read-only check of the key is available (no tokens generated, no quota used). */
  testable: boolean;
  /** Costs money per use: say who pays. */
  paid: boolean;
}

const startsWith = (prefix: string, label: string) => (value: string) =>
  value.startsWith(prefix) ? null : `${label} keys start with "${prefix}". Check that you copied the whole key.`;

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "anthropic",
    name: "Claude (Anthropic)",
    purpose: "Writes posts, comments, replies, CV documents, profile rewrites and job scores.",
    without: "AI features are off; you can still write and manage everything yourself.",
    optional: false,
    fields: [
      { name: "ANTHROPIC_API_KEY", label: "API key", secret: true, required: true, placeholder: "sk-ant-…", minLength: 20, maxLength: 300, check: startsWith("sk-ant-", "Anthropic") },
    ],
    getKeyUrl: "https://console.anthropic.com/settings/keys",
    getKeySteps: ["Sign in to the Anthropic Console.", "Settings → API keys → Create key.", "Copy the key (shown once) and paste it here."],
    testable: true,
    paid: true,
  },
  {
    id: "linkedin",
    name: "LinkedIn app",
    purpose: "Lets each person connect their LinkedIn profile and publish approved posts with the official API.",
    without: "Nobody can connect LinkedIn; posts are copied and published by hand.",
    optional: false,
    fields: [
      { name: "LINKEDIN_CLIENT_ID", label: "Client ID", secret: false, required: true, placeholder: "e.g. 78abc123def456", minLength: 4, maxLength: 100 },
      { name: "LINKEDIN_CLIENT_SECRET", label: "Client secret", secret: true, required: true, placeholder: "Primary client secret", minLength: 8, maxLength: 200 },
    ],
    getKeyUrl: "https://www.linkedin.com/developers/apps",
    getKeySteps: [
      "Create an app at linkedin.com/developers (it needs a LinkedIn company page).",
      "Products: add “Sign In with LinkedIn using OpenID Connect” and “Share on LinkedIn”.",
      "Auth tab: add the redirect URL below, then copy the Client ID and the Primary Client Secret.",
    ],
    callbackPath: "/api/integrations/linkedin/callback",
    testable: false,
    paid: false,
  },
  {
    id: "google",
    name: "Google (Gmail)",
    purpose: "Lets each person connect their Gmail and send applications and follow-ups from their own address.",
    without: "Emails are copied and sent from your mailbox by hand.",
    optional: true,
    fields: [
      { name: "GOOGLE_CLIENT_ID", label: "Client ID", secret: false, required: true, placeholder: "….apps.googleusercontent.com", minLength: 10, maxLength: 200, check: (v) => (v.endsWith(".apps.googleusercontent.com") ? null : "Google client IDs end with .apps.googleusercontent.com.") },
      { name: "GOOGLE_CLIENT_SECRET", label: "Client secret", secret: true, required: true, placeholder: "GOCSPX-…", minLength: 8, maxLength: 200 },
    ],
    getKeyUrl: "https://console.cloud.google.com/apis/credentials",
    getKeySteps: [
      "Google Cloud Console: enable the Gmail API, and set up the OAuth consent screen (scope gmail.send).",
      "Credentials → Create credentials → OAuth client ID → Web application.",
      "Add the redirect URI below, then copy the Client ID and Client secret. Details: docs/GMAIL_SETUP.md.",
    ],
    callbackPath: "/api/integrations/google/callback",
    testable: false,
    paid: false,
  },
  {
    id: "openai",
    name: "OpenAI",
    purpose: "AI-illustrated images for posts (GPT Image), and the backup writer when Claude is unavailable for a billing or key problem.",
    without: "Posts use the built-in image templates, and there is no backup writer when Claude is unavailable.",
    optional: true,
    fields: [
      { name: "OPENAI_API_KEY", label: "API key", secret: true, required: true, placeholder: "sk-…", minLength: 20, maxLength: 300, check: startsWith("sk-", "OpenAI") },
      { name: "OPENAI_IMAGE_MODEL", label: "Image model (optional)", secret: false, required: false, placeholder: "gpt-image-2.6-flare", minLength: 3, maxLength: 60, check: (v) => (/^[a-z0-9][a-z0-9.\-]*$/i.test(v) ? null : "Use a model id such as gpt-image-2.6-flare.") },
      { name: "OPENAI_TEXT_MODEL", label: "Backup text model (optional)", secret: false, required: false, placeholder: "picked automatically", minLength: 3, maxLength: 60, check: (v) => (/^[a-z0-9][a-z0-9.\-]*$/i.test(v) ? null : "Use a model id such as gpt-5.2.") },
    ],
    getKeyUrl: "https://platform.openai.com/api-keys",
    getKeySteps: ["Sign in to platform.openai.com.", "API keys → Create new secret key.", "Copy the key (shown once) and paste it here."],
    testable: true,
    paid: true,
  },
  {
    id: "jsearch",
    name: "JSearch (job search)",
    purpose: "“Find jobs” searches live job offers that match your CV.",
    without: "You add jobs by pasting the ad or its link.",
    optional: true,
    fields: [{ name: "JSEARCH_API_KEY", label: "RapidAPI key", secret: true, required: true, placeholder: "Your X-RapidAPI-Key", minLength: 20, maxLength: 200 }],
    getKeyUrl: "https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch",
    getKeySteps: ["Sign in to RapidAPI and subscribe to the JSearch API (a free plan exists).", "Copy your X-RapidAPI-Key from the API page and paste it here."],
    testable: false,
    paid: true,
  },
  {
    id: "apify",
    name: "Apify (optional, third-party)",
    purpose: "Read-only fetches of likers, commenters and comment threads on your own posts.",
    without: "You import engagement by pasting or uploading it.",
    optional: true,
    fields: [{ name: "APIFY_TOKEN", label: "API token", secret: true, required: true, placeholder: "apify_api_…", minLength: 20, maxLength: 200 }],
    getKeyUrl: "https://console.apify.com/settings/integrations",
    getKeySteps: ["Sign in to the Apify Console.", "Settings → API & Integrations → copy your personal API token.", "Apify also needs a compliance review in LinkedIn connection before use."],
    testable: true,
    paid: true,
  },
];

export const CREDENTIAL_FIELDS: CredentialField[] = PROVIDERS.flatMap((p) => p.fields);

export function credentialField(name: string): CredentialField | undefined {
  return CREDENTIAL_FIELDS.find((f) => f.name === name);
}

export function providerOf(name: CredentialName): ProviderInfo {
  return PROVIDERS.find((p) => p.fields.some((f) => f.name === name))!;
}

/** Clean and check a pasted value. Returns the value to store, or an error message. */
export function normalizeCredential(field: CredentialField, input: string): { value: string } | { error: string } {
  let value = input.replace(/[​-‍﻿]/g, "").trim();
  // A common paste mistake: "NAME=value" (or "NAME=NAME=value") copied from an env file.
  const prefix = new RegExp(`^(?:${field.name}\\s*=\\s*)+`);
  if (prefix.test(value)) value = value.replace(prefix, "").trim();
  value = value.replace(/^["']|["']$/g, "").trim();
  if (!value) return { error: `${field.label} is empty.` };
  if (/\s/.test(value)) return { error: `${field.label} cannot contain spaces or line breaks.` };
  if (/^[A-Z][A-Z0-9_]+=/.test(value)) return { error: `Paste only the value, without "${value.split("=")[0]}=".` };
  if (value.length < field.minLength) return { error: `${field.label} looks too short (${value.length} characters).` };
  if (value.length > field.maxLength) return { error: `${field.label} is too long (max ${field.maxLength} characters).` };
  const problem = field.check?.(value);
  if (problem) return { error: problem };
  return { value };
}
