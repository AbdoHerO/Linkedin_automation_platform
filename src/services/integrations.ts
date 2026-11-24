import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import type { IntegrationStatus, IntegrationType } from "@/generated/prisma/enums";
import { resolveModel } from "@/lib/ai/model-config";
import { audit } from "@/lib/audit";
import { getCredential, resolveCredential } from "@/lib/config/credentials";
import { db } from "@/lib/db";
import { features, readEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { getConnectionStatus } from "@/services/linkedin-connection";

/**
 * Integration status board. States follow the brief: Not configured, Credentials missing,
 * Authorization required, Connected, Permission restricted, Temporarily unavailable, Operational, Error.
 * "Operational" is only shown after a successful live check against the real provider.
 */

export interface IntegrationCard {
  type: IntegrationType;
  name: string;
  optional: boolean;
  status: IntegrationStatus;
  summary: string;
  details: string[];
  lastCheckedAt: string | null;
  lastError: string | null;
}

async function row(userId: string, type: IntegrationType) {
  return db.integration.findUnique({ where: { userId_type: { userId, type } } });
}

export async function recordCheck(userId: string, type: IntegrationType, status: IntegrationStatus, error: string | null) {
  await db.integration.upsert({
    where: { userId_type: { userId, type } },
    create: { userId, type, status, enabled: status === "OPERATIONAL" || status === "CONNECTED", lastCheckedAt: new Date(), lastError: error },
    update: { status, lastCheckedAt: new Date(), lastError: error },
  });
  await audit({ userId, action: "integration.checked", entityType: "Integration", entityId: type, metadata: { status } });
}

export async function getIntegrationBoard(userId: string): Promise<IntegrationCard[]> {
  const [anthropicRow, linkedin, triggerRow, s3Row] = await Promise.all([
    row(userId, "ANTHROPIC"),
    getConnectionStatus(userId),
    row(userId, "TRIGGER_DEV"),
    row(userId, "S3_STORAGE"),
  ]);

  const cards: IntegrationCard[] = [];

  // Claude
  const model = resolveModel(null);
  const claude = await resolveCredential("ANTHROPIC_API_KEY", userId);
  const claudeReady = Boolean(claude.value);
  const claudeFrom = claude.source === "personal" ? "your own key" : claude.source === "workspace" ? "the workspace key" : "the server key";
  let anthropicStatus: IntegrationStatus = claudeReady ? "CONNECTED" : "CREDENTIALS_MISSING";
  if (claudeReady && anthropicRow?.lastCheckedAt && anthropicRow.status) anthropicStatus = anthropicRow.status;
  cards.push({
    type: "ANTHROPIC",
    name: "Anthropic Claude API",
    optional: false,
    status: anthropicStatus,
    summary: claudeReady ? `Model: ${model} · using ${claudeFrom}` : "No Claude API key yet — add one in Settings → API keys. AI features are off; drafts and data stay available.",
    details: ["Powers drafting, humanizer rewrites, audits, planning, triage and analysis.", "Usage and estimated cost are tracked per call (Settings → AI)."],
    lastCheckedAt: anthropicRow?.lastCheckedAt?.toISOString() ?? null,
    lastError: anthropicRow?.lastError ?? null,
  });

  // LinkedIn
  let liStatus: IntegrationStatus;
  if (!linkedin.configured) liStatus = linkedin.configProblems.some((p) => p.includes("ENCRYPTION")) ? "ERROR" : "CREDENTIALS_MISSING";
  else if (!linkedin.accountId) liStatus = "AUTHORIZATION_REQUIRED";
  else if (linkedin.status === "EXPIRED" || linkedin.status === "REVOKED") liStatus = "AUTHORIZATION_REQUIRED";
  else if (!linkedin.canPublish) liStatus = "PERMISSION_RESTRICTED";
  else liStatus = linkedin.lastHealthStatus === "active" ? "OPERATIONAL" : "CONNECTED";
  cards.push({
    type: "LINKEDIN",
    name: "LinkedIn (official API)",
    optional: false,
    status: liStatus,
    summary: linkedin.accountId ? `Connected as ${linkedin.displayName ?? linkedin.memberUrn}` : "Not connected",
    details: [...linkedin.configProblems, ...linkedin.issues],
    lastCheckedAt: linkedin.lastHealthCheckAt,
    lastError: null,
  });

  // Trigger.dev
  cards.push({
    type: "TRIGGER_DEV",
    name: "Trigger.dev (background jobs)",
    optional: true,
    status: features.trigger() ? (readEnv("TRIGGER_PROJECT_ID") ? "CONNECTED" : "CREDENTIALS_MISSING") : "NOT_CONFIGURED",
    summary: features.trigger()
      ? "Scheduled posts and workflows are dispatched to Trigger.dev."
      : "Not configured — use the cron endpoint (/api/cron/dispatch) or `npm run jobs:worker` locally.",
    details: ["Free tier available; run `npx trigger.dev@4.8.6 login` and `npm run trigger:deploy`.", "Tasks need the same server environment variables as the app."],
    lastCheckedAt: triggerRow?.lastCheckedAt?.toISOString() ?? null,
    lastError: triggerRow?.lastError ?? null,
  });

  // Storage
  cards.push({
    type: "S3_STORAGE",
    name: "Object storage (S3-compatible)",
    optional: true,
    status: features.s3() ? "CONNECTED" : "NOT_CONFIGURED",
    summary: features.s3()
      ? `Bucket ${readEnv("S3_BUCKET")} (${readEnv("S3_ENDPOINT") ? "custom endpoint" : "AWS"})`
      : "Not configured — files are stored locally in development and in the database (≤4 MB) in production.",
    details: ["Required for videos larger than 4 MB in production (Vercel request size limit)."],
    lastCheckedAt: s3Row?.lastCheckedAt?.toISOString() ?? null,
    lastError: s3Row?.lastError ?? null,
  });

  // Publora (optional third-party publisher, not used by default)
  cards.push({
    type: "PUBLORA",
    name: "Publora (optional third-party publisher)",
    optional: true,
    status: features.publora() ? "CONNECTED" : readEnv("PUBLORA_API_KEY") || readEnv("LINKEDIN_PLATFORM_ID") ? "CREDENTIALS_MISSING" : "NOT_CONFIGURED",
    summary: "Not used for publishing: this app publishes through the official LinkedIn API. Documented as an optional alternative in linkedin-skills (free tier 15 posts/month per its README).",
    details: ["Needs PUBLORA_API_KEY and LINKEDIN_PLATFORM_ID.", "Kept disabled to avoid a second, unofficial publishing path."],
    lastCheckedAt: null,
    lastError: null,
  });

  return cards;
}

/** Live check: retrieving model metadata verifies the key without generating tokens. */
export async function checkAnthropic(userId: string) {
  const apiKey = await getCredential("ANTHROPIC_API_KEY", userId);
  if (!apiKey) throw new AppError("CONFIG_MISSING", "No Claude API key yet. Add one in Settings → API keys.");
  const model = resolveModel(null);
  try {
    const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 });
    await client.models.retrieve(model);
    await recordCheck(userId, "ANTHROPIC", "OPERATIONAL", null);
    return { ok: true, model };
  } catch (error) {
    const message =
      error instanceof Anthropic.AuthenticationError
        ? "The API key was rejected."
        : error instanceof Anthropic.NotFoundError
          ? `Model ${model} not found for this key.`
          : "Could not reach the Anthropic API.";
    await recordCheck(userId, "ANTHROPIC", error instanceof Anthropic.AuthenticationError ? "ERROR" : "TEMPORARILY_UNAVAILABLE", message);
    throw new AppError("PROVIDER_ERROR", message);
  }
}
