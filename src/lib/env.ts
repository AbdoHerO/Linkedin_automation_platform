import "server-only";

import { z } from "zod";

/**
 * Environment configuration registry.
 *
 * - Values are read lazily so the app can boot (and show the setup screen) with missing config.
 * - Status reporting NEVER returns secret values — only "configured / missing / invalid".
 * - Nothing here is imported by client components (guarded by `server-only`).
 */

export type EnvGroup =
  | "Application"
  | "PostgreSQL"
  | "Anthropic"
  | "LinkedIn OAuth"
  | "Security"
  | "Background Jobs"
  | "Optional OpenAI (post images)"
  | "Optional job search (JSearch)"
  | "Optional Google (Gmail)"
  | "Optional Apify Integration"
  | "Optional Publora Integration"
  | "Scheduled Jobs Security"
  | "Optional Object Storage";

/** "always" = needed in every environment; "production" = needed when NODE_ENV=production. */
export type Requirement = "always" | "production" | "optional";

export interface EnvVarSpec {
  name: string;
  group: EnvGroup;
  requirement: Requirement;
  secret: boolean;
  feature: string;
  description: string;
  validate?: (value: string) => string | null;
  defaultValue?: string;
}

const isUrl = (value: string) => {
  try {
    new URL(value);
    return null;
  } catch {
    return "must be a valid URL";
  }
};

const isBase64Key = (value: string) => {
  try {
    const buf = Buffer.from(value, "base64");
    return buf.length === 32 ? null : "must be 32 bytes encoded as base64 (run: npm run env:generate-secrets)";
  } catch {
    return "must be base64";
  }
};

const minLength = (n: number) => (value: string) =>
  value.length >= n ? null : `must be at least ${n} characters`;

export const ENV_SPECS: EnvVarSpec[] = [
  {
    name: "APP_URL",
    group: "Application",
    requirement: "always",
    secret: false,
    feature: "Absolute links, OAuth redirects, cookies",
    description: "Public base URL of the app (http://localhost:3000 in development).",
    validate: isUrl,
    defaultValue: "http://localhost:3000",
  },
  {
    name: "DATABASE_URL",
    group: "PostgreSQL",
    requirement: "always",
    secret: true,
    feature: "All persistence",
    description: "PostgreSQL connection string (local: npm run db:local; production: Neon pooled URL).",
    validate: (v) => (/^postgres(ql)?:\/\//.test(v) ? null : "must start with postgresql://"),
  },
  {
    name: "DIRECT_DATABASE_URL",
    group: "PostgreSQL",
    requirement: "optional",
    secret: true,
    feature: "Prisma migrations through a connection pooler",
    description: "Direct (non-pooled) connection string used only by Prisma migrations.",
    validate: (v) => (/^postgres(ql)?:\/\//.test(v) ? null : "must start with postgresql://"),
  },
  {
    name: "ANTHROPIC_API_KEY",
    group: "Anthropic",
    requirement: "optional",
    secret: true,
    feature: "All AI features (Content Studio, Humanizer rewrite, Audit, Planner, ...)",
    description: "Claude API key from console.anthropic.com. Usually set in the app instead (Settings → API keys); this server value is the last fallback.",
    validate: minLength(20),
  },
  {
    name: "ANTHROPIC_MODEL",
    group: "Anthropic",
    requirement: "optional",
    secret: false,
    feature: "Model selection",
    description: "Claude model ID. Defaults to claude-opus-5-5.",
    defaultValue: "claude-opus-5-5",
  },
  {
    name: "LINKEDIN_CLIENT_ID",
    group: "LinkedIn OAuth",
    requirement: "optional",
    secret: false,
    feature: "LinkedIn account connection and publishing",
    description: "Client ID of the LinkedIn Developer app (Auth tab). Usually set in the app instead (Settings → API keys).",
    validate: minLength(6),
  },
  {
    name: "LINKEDIN_CLIENT_SECRET",
    group: "LinkedIn OAuth",
    requirement: "optional",
    secret: true,
    feature: "LinkedIn token exchange and introspection",
    description: "Primary Client Secret of the LinkedIn Developer app (Auth tab). Usually set in the app instead (Settings → API keys).",
    validate: minLength(8),
  },
  {
    name: "LINKEDIN_REDIRECT_URI",
    group: "LinkedIn OAuth",
    requirement: "optional",
    secret: false,
    feature: "LinkedIn OAuth callback",
    description: "Defaults to <APP_URL>/api/integrations/linkedin/callback. Must exactly match an Authorized redirect URL registered in the LinkedIn app.",
    validate: isUrl,
  },
  {
    name: "LINKEDIN_API_VERSION",
    group: "LinkedIn OAuth",
    requirement: "optional",
    secret: false,
    feature: "LinkedIn REST API version header",
    description: "Linkedin-Version header (YYYYMM). Defaults to the newest version verified in the docs.",
    validate: (v) => (/^\d{6}$/.test(v) ? null : "must be YYYYMM"),
  },
  {
    name: "LINKEDIN_SCOPES",
    group: "LinkedIn OAuth",
    requirement: "optional",
    secret: false,
    feature: "OAuth scopes requested",
    description: 'Space-separated scopes. Defaults to "openid profile email w_member_social".',
  },
  {
    name: "APP_ENCRYPTION_KEY",
    group: "Security",
    requirement: "always",
    secret: true,
    feature: "Encryption at rest of OAuth tokens and provider credentials",
    description: "32 random bytes, base64. Generate with: npm run env:generate-secrets",
    validate: isBase64Key,
  },
  {
    name: "APP_ENCRYPTION_KEY_PREVIOUS",
    group: "Security",
    requirement: "optional",
    secret: true,
    feature: "Key rotation (decrypt-only old key)",
    description: "Previous encryption key(s), comma-separated, kept only during rotation.",
  },
  {
    name: "AUTH_SECRET",
    group: "Security",
    requirement: "always",
    secret: true,
    feature: "Application sessions (Auth.js)",
    description: "Random secret used to sign/encrypt session tokens. Generate with: npm run env:generate-secrets",
    validate: minLength(32),
  },
  {
    name: "SETUP_TOKEN",
    group: "Security",
    requirement: "optional",
    secret: true,
    feature: "First owner account creation in production",
    description: "Required in production to create the first owner account from /setup.",
    validate: minLength(16),
  },
  {
    name: "TRIGGER_SECRET_KEY",
    group: "Background Jobs",
    requirement: "optional",
    secret: true,
    feature: "Trigger.dev scheduled & background jobs",
    description: "Trigger.dev secret key (tr_dev_... / tr_prod_...). Without it, the cron endpoint scheduler is used.",
  },
  {
    name: "TRIGGER_PROJECT_ID",
    group: "Background Jobs",
    requirement: "optional",
    secret: false,
    feature: "Trigger.dev project reference",
    description: "Trigger.dev project ref (proj_...).",
  },
  {
    name: "OPENAI_API_KEY",
    group: "Optional OpenAI (post images)",
    requirement: "optional",
    secret: true,
    feature: "AI-illustrated post images (GPT Image). Without it, posts use the built-in image templates.",
    description: "OpenAI API key (platform.openai.com). Billed per image by OpenAI. OPENAI_KEY is accepted as an alias.",
    validate: minLength(20),
  },
  {
    name: "OPENAI_IMAGE_MODEL",
    group: "Optional OpenAI (post images)",
    requirement: "optional",
    secret: false,
    feature: "Image model selection",
    description: "OpenAI image model. Defaults to gpt-image-2.6-flare (gpt-image-1 was retired in October 2026).",
    defaultValue: "gpt-image-2.6-flare",
  },
  {
    name: "OPENAI_TEXT_MODEL",
    group: "Optional OpenAI (post images)",
    requirement: "optional",
    secret: false,
    feature: "Backup text model",
    description: "OpenAI chat model used as a backup writer when Claude is unavailable for a billing or key problem. Empty = the best general chat model the key can list.",
  },
  {
    name: "JSEARCH_API_KEY",
    group: "Optional job search (JSearch)",
    requirement: "optional",
    secret: true,
    feature: "Automatic job discovery on the Jobs page. Without it, you add jobs by pasting an ad or a link.",
    description: "RapidAPI key subscribed to the JSearch API (rapidapi.com, free tier available).",
    validate: minLength(20),
  },
  {
    name: "GOOGLE_CLIENT_ID",
    group: "Optional Google (Gmail)",
    requirement: "optional",
    secret: false,
    feature: "Settings → Email: send emails from your own Gmail (applications, follow-ups). Without it, email sending is off.",
    description: "OAuth 2.0 Client ID (Web application) from Google Cloud Console → APIs & Services → Credentials. Enable the Gmail API.",
    validate: minLength(20),
  },
  {
    name: "GOOGLE_CLIENT_SECRET",
    group: "Optional Google (Gmail)",
    requirement: "optional",
    secret: true,
    feature: "Gmail connection (token exchange)",
    description: "Client secret of the same Google OAuth client.",
    validate: minLength(10),
  },
  {
    name: "GOOGLE_REDIRECT_URI",
    group: "Optional Google (Gmail)",
    requirement: "optional",
    secret: false,
    feature: "Gmail OAuth callback",
    description: "Defaults to <APP_URL>/api/integrations/google/callback. Must exactly match an Authorized redirect URI of the Google OAuth client.",
    validate: isUrl,
  },
  {
    name: "APIFY_TOKEN",
    group: "Optional Apify Integration",
    requirement: "optional",
    secret: true,
    feature: "Optional read-side engagement data (disabled until compliance review)",
    description: "Apify API token. Paid usage. Not equivalent to official LinkedIn API access.",
  },
  {
    name: "PUBLORA_API_KEY",
    group: "Optional Publora Integration",
    requirement: "optional",
    secret: true,
    feature: "Optional third-party publishing provider",
    description: "Publora API key (sk_...). Optional alternative publisher; official LinkedIn API is the default.",
  },
  {
    name: "LINKEDIN_PLATFORM_ID",
    group: "Optional Publora Integration",
    requirement: "optional",
    secret: false,
    feature: "Publora LinkedIn channel",
    description: "Publora platform connection ID (linkedin-...).",
  },
  {
    name: "CRON_SECRET",
    group: "Scheduled Jobs Security",
    requirement: "production",
    secret: true,
    feature: "Protects /api/cron/* endpoints",
    description: "Random secret sent as Bearer token by Vercel Cron / external schedulers.",
    validate: minLength(16),
  },
  {
    name: "S3_ENDPOINT",
    group: "Optional Object Storage",
    requirement: "optional",
    secret: false,
    feature: "Large media storage (videos, PDFs)",
    description: "S3-compatible endpoint (e.g. Cloudflare R2). Leave empty for AWS S3.",
  },
  {
    name: "S3_REGION",
    group: "Optional Object Storage",
    requirement: "optional",
    secret: false,
    feature: "Large media storage",
    description: "Bucket region (use 'auto' for R2).",
  },
  {
    name: "S3_BUCKET",
    group: "Optional Object Storage",
    requirement: "optional",
    secret: false,
    feature: "Large media storage",
    description: "Bucket name.",
  },
  {
    name: "S3_ACCESS_KEY_ID",
    group: "Optional Object Storage",
    requirement: "optional",
    secret: true,
    feature: "Large media storage",
    description: "Access key ID.",
  },
  {
    name: "S3_SECRET_ACCESS_KEY",
    group: "Optional Object Storage",
    requirement: "optional",
    secret: true,
    feature: "Large media storage",
    description: "Secret access key.",
  },
];

export type EnvName = (typeof ENV_SPECS)[number]["name"];

function raw(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function readEnv(name: string): string | undefined {
  const spec = ENV_SPECS.find((s) => s.name === name);
  return raw(name) ?? spec?.defaultValue;
}

export class MissingConfigError extends Error {
  constructor(public readonly variables: string[]) {
    super(`Missing or invalid configuration: ${variables.join(", ")}`);
    this.name = "MissingConfigError";
  }
}

/** Read a variable that must be present; throws MissingConfigError (never includes the value). */
export function requireEnv(name: string): string {
  const value = readEnv(name);
  if (!value) throw new MissingConfigError([name]);
  const spec = ENV_SPECS.find((s) => s.name === name);
  const problem = spec?.validate?.(value);
  if (problem) throw new MissingConfigError([name]);
  return value;
}

export type VarState = "configured" | "default" | "missing" | "invalid";

export interface VarStatus {
  name: string;
  group: EnvGroup;
  requirement: Requirement;
  required: boolean;
  secret: boolean;
  feature: string;
  description: string;
  state: VarState;
  problem?: string;
  /** Only for non-secret values: the actual value (safe to show). */
  displayValue?: string;
}

export function getEnvStatus(): VarStatus[] {
  const prod = isProduction();
  return ENV_SPECS.map((spec) => {
    const value = raw(spec.name);
    const required = spec.requirement === "always" || (spec.requirement === "production" && prod);
    let state: VarState;
    let problem: string | undefined;
    if (value) {
      const issue = spec.validate?.(value) ?? null;
      state = issue ? "invalid" : "configured";
      problem = issue ?? undefined;
    } else if (spec.defaultValue) {
      state = "default";
    } else {
      state = "missing";
    }
    return {
      name: spec.name,
      group: spec.group,
      requirement: spec.requirement,
      required,
      secret: spec.secret,
      feature: spec.feature,
      description: spec.description,
      state,
      problem,
      displayValue: spec.secret ? undefined : (value ?? spec.defaultValue),
    };
  });
}

export function getBlockingEnvProblems(): VarStatus[] {
  return getEnvStatus().filter((s) => s.required && (s.state === "missing" || s.state === "invalid"));
}

/**
 * Server-level configuration checks. Provider keys (Claude, LinkedIn app, Google, OpenAI, JSearch, Apify) are not
 * here: they can be set per person or per workspace in the app, so use `configured.*(userId)` from
 * src/lib/config/credentials.ts for them.
 */
export const features = {
  encryption: () => !isBase64Key(raw("APP_ENCRYPTION_KEY") ?? ""),
  trigger: () => Boolean(raw("TRIGGER_SECRET_KEY")),
  publora: () => Boolean(raw("PUBLORA_API_KEY") && raw("LINKEDIN_PLATFORM_ID")),
  s3: () =>
    Boolean(raw("S3_BUCKET") && raw("S3_ACCESS_KEY_ID") && raw("S3_SECRET_ACCESS_KEY") && raw("S3_REGION")),
  cron: () => Boolean(raw("CRON_SECRET")),
};

export const appUrlSchema = z.string().url();

export function getAppUrl(): string {
  return (readEnv("APP_URL") ?? "http://localhost:3000").replace(/\/$/, "");
}

/** The LinkedIn OAuth callback registered in the LinkedIn app (same for every user of this instance). */
export function linkedinRedirectUri(): string {
  return readEnv("LINKEDIN_REDIRECT_URI") ?? `${getAppUrl()}/api/integrations/linkedin/callback`;
}
