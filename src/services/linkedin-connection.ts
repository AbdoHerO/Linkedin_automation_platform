import "server-only";

import { audit } from "@/lib/audit";
import { randomToken, sha256Hex } from "@/lib/crypto/hash";
import { oauthApp } from "@/lib/config/credentials";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { COMMENT_SCOPE, EXPIRY_WARNING_DAYS, getApiVersion, getScopes, personUrn, versionHealth } from "@/lib/linkedin/config";
import { LinkedInApiError } from "@/lib/linkedin/errors";
import { buildAuthorizationUrl, exchangeCodeForToken, fetchUserInfo, introspectToken } from "@/lib/linkedin/oauth";
import { deleteTokens, getAccessToken, storeTokens } from "@/lib/linkedin/token-store";
import { logger } from "@/lib/logger";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { notify } from "@/services/notifications";

export const STATE_COOKIE = "li_oauth_state";
export const STATE_TTL_SECONDS = 600;

export const LINKEDIN_APP_MISSING = "The LinkedIn app is not set up yet: add its Client ID and Client secret in Settings → API keys";

/** What prevents this user from connecting LinkedIn (empty when ready). Never includes a value. */
export async function linkedinConfigProblems(userId: string | null): Promise<string[]> {
  const problems: string[] = [];
  if (!(await oauthApp("linkedin", userId))) problems.push(LINKEDIN_APP_MISSING);
  if (!features.encryption()) problems.push("APP_ENCRYPTION_KEY is missing or invalid (tokens cannot be stored safely)");
  return problems;
}

async function requireLinkedInApp(userId: string) {
  const app = await oauthApp("linkedin", userId);
  if (!app) throw new AppError("CONFIG_MISSING", `${LINKEDIN_APP_MISSING}.`);
  return app;
}

/** Step 1 — create a one-time state (stored hashed) and the LinkedIn authorization URL. */
export async function beginAuthorization(userId: string, purpose: "CONNECT" | "RECONNECT") {
  const problems = await linkedinConfigProblems(userId);
  if (problems.length) throw new AppError("CONFIG_MISSING", `LinkedIn is not configured: ${problems.join("; ")}.`);
  const app = await requireLinkedInApp(userId);
  await enforceRateLimit(`oauth:${userId}`, LIMITS.oauth.limit, LIMITS.oauth.windowSeconds, "connection attempts");

  const existing = await db.connectedAccount.findFirst({
    where: { userId, provider: "LINKEDIN", accountType: "PERSONAL", status: { not: "DISCONNECTED" } },
    select: { providerAccountId: true },
  });
  const state = randomToken(32);
  await db.oAuthState.create({
    data: {
      userId,
      stateHash: sha256Hex(state),
      purpose,
      expectedProviderAccountId: purpose === "RECONNECT" ? (existing?.providerAccountId ?? null) : null,
      expiresAt: new Date(Date.now() + STATE_TTL_SECONDS * 1000),
    },
  });
  await audit({ userId, action: "linkedin.authorization_started", entityType: "ConnectedAccount", metadata: { purpose, scopes: getScopes() } });
  return { state, url: buildAuthorizationUrl(app, state) };
}

export type CallbackOutcome =
  | { kind: "connected"; needsOwnershipConfirmation: boolean; displayName: string | null }
  | { kind: "cancelled" }
  | { kind: "error"; code: string; message: string };

/** Step 2 — validate state (cookie + DB, single use), exchange the code, verify identity, store encrypted tokens. */
export async function completeAuthorization(params: {
  userId: string;
  stateFromQuery: string | null;
  stateFromCookie: string | null;
  code: string | null;
  error: string | null;
  errorDescription: string | null;
}): Promise<CallbackOutcome> {
  const { userId } = params;
  if (!params.stateFromQuery || !params.stateFromCookie || params.stateFromQuery !== params.stateFromCookie) {
    await audit({ userId, action: "linkedin.state_mismatch", entityType: "ConnectedAccount" });
    return { kind: "error", code: "state_mismatch", message: "Security check failed (state mismatch). Start the connection again." };
  }
  const consumed = await db.oAuthState.updateMany({
    where: { stateHash: sha256Hex(params.stateFromQuery), userId, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });
  if (consumed.count !== 1) {
    return { kind: "error", code: "state_invalid", message: "This authorization link expired or was already used. Start the connection again." };
  }
  const stateRow = await db.oAuthState.findUniqueOrThrow({ where: { stateHash: sha256Hex(params.stateFromQuery) } });

  if (params.error) {
    await audit({ userId, action: "linkedin.authorization_denied", entityType: "ConnectedAccount", metadata: { error: params.error } });
    if (params.error === "user_cancelled_login" || params.error === "user_cancelled_authorize") return { kind: "cancelled" };
    return { kind: "error", code: params.error, message: params.errorDescription?.slice(0, 200) || "LinkedIn returned an authorization error." };
  }
  if (!params.code) return { kind: "error", code: "missing_code", message: "LinkedIn did not return an authorization code." };

  try {
    const tokens = await exchangeCodeForToken(await requireLinkedInApp(userId), params.code);
    const identity = await fetchUserInfo(tokens.accessToken);

    // --- Ownership-confusion guards -------------------------------------------------------
    const owner = await db.connectedAccount.findUnique({
      where: { provider_providerAccountId: { provider: "LINKEDIN", providerAccountId: identity.sub } },
    });
    if (owner && owner.userId !== userId) {
      return { kind: "error", code: "account_in_use", message: "This LinkedIn account is already connected to another user of this app." };
    }
    if (stateRow.purpose === "RECONNECT" && stateRow.expectedProviderAccountId && stateRow.expectedProviderAccountId !== identity.sub) {
      return {
        kind: "error",
        code: "different_account",
        message: "You authorized a different LinkedIn account than the one connected. Sign in to LinkedIn with the original account, or disconnect first.",
      };
    }
    const otherActive = await db.connectedAccount.findFirst({
      where: { userId, provider: "LINKEDIN", accountType: "PERSONAL", status: { not: "DISCONNECTED" }, NOT: { providerAccountId: identity.sub } },
    });
    if (otherActive) {
      return {
        kind: "error",
        code: "one_account_only",
        message: "A different personal LinkedIn account is already connected. Disconnect it first (V1 supports one personal profile).",
      };
    }

    const sameAccount = owner?.userId === userId;
    const account = await db.$transaction(async (tx) => {
      const saved = await tx.connectedAccount.upsert({
        where: { provider_providerAccountId: { provider: "LINKEDIN", providerAccountId: identity.sub } },
        create: {
          userId,
          provider: "LINKEDIN",
          accountType: "PERSONAL",
          providerAccountId: identity.sub,
          memberUrn: personUrn(identity.sub),
          displayName: identity.name,
          email: identity.email,
          pictureUrl: identity.pictureUrl,
          scopes: tokens.scopes,
          status: "CONNECTED",
          expiresAt: tokens.expiresAt,
          connectedAt: new Date(),
        },
        update: {
          displayName: identity.name,
          email: identity.email,
          pictureUrl: identity.pictureUrl,
          scopes: tokens.scopes,
          status: "CONNECTED",
          expiresAt: tokens.expiresAt,
          connectedAt: new Date(),
          disconnectedAt: null,
          lastError: null,
          // Keep a previous ownership confirmation only when it is the very same member.
          ownershipConfirmedAt: sameAccount ? owner?.ownershipConfirmedAt ?? null : null,
        },
      });
      await storeTokens(tx, saved.id, tokens);
      await tx.integration.upsert({
        where: { userId_type: { userId, type: "LINKEDIN" } },
        create: { userId, type: "LINKEDIN", enabled: true, status: "CONNECTED", lastCheckedAt: new Date() },
        update: { enabled: true, status: "CONNECTED", lastCheckedAt: new Date(), lastError: null },
      });
      return saved;
    });

    await audit({
      userId,
      action: stateRow.purpose === "RECONNECT" ? "linkedin.reconnected" : "linkedin.connected",
      entityType: "ConnectedAccount",
      entityId: account.id,
      metadata: { scopes: tokens.scopes, expiresAt: tokens.expiresAt.toISOString(), memberUrn: account.memberUrn },
    });
    return { kind: "connected", needsOwnershipConfirmation: !account.ownershipConfirmedAt, displayName: account.displayName };
  } catch (error) {
    if (error instanceof AppError) return { kind: "error", code: error.code, message: error.message };
    if (error instanceof LinkedInApiError) {
      logger.warn("linkedin.callback_failed", { kind: error.kind, status: error.status });
      return { kind: "error", code: error.kind.toLowerCase(), message: error.message };
    }
    logger.error("linkedin.callback_unexpected", { error });
    return { kind: "error", code: "unexpected", message: "Unexpected error while connecting LinkedIn." };
  }
}

export async function getPersonalAccount(userId: string) {
  return db.connectedAccount.findFirst({
    where: { userId, provider: "LINKEDIN", accountType: "PERSONAL", status: { not: "DISCONNECTED" } },
    orderBy: { updatedAt: "desc" },
  });
}

/** Owner explicitly confirms the authorized LinkedIn member is their own personal profile. */
export async function confirmOwnership(userId: string, accountId: string) {
  const account = await db.connectedAccount.findFirst({ where: { id: accountId, userId, status: { not: "DISCONNECTED" } } });
  if (!account) throw new AppError("NOT_FOUND", "LinkedIn account not found.");
  await db.connectedAccount.update({ where: { id: accountId }, data: { ownershipConfirmedAt: new Date() } });
  await audit({ userId, action: "linkedin.ownership_confirmed", entityType: "ConnectedAccount", entityId: accountId, metadata: { memberUrn: account.memberUrn } });
}

export async function disconnect(userId: string) {
  const account = await getPersonalAccount(userId);
  if (!account) return { disconnected: false };
  await db.$transaction(async (tx) => {
    await deleteTokens(tx, account.id);
    await tx.connectedAccount.update({
      where: { id: account.id },
      data: { status: "DISCONNECTED", disconnectedAt: new Date(), ownershipConfirmedAt: null },
    });
    const cancelled = await tx.scheduledJob.updateMany({
      where: { userId, type: "PUBLISH_POST", status: "PENDING" },
      data: { status: "CANCELLED", lastError: "LinkedIn disconnected." },
    });
    await tx.post.updateMany({ where: { userId, status: "SCHEDULED" }, data: { status: "APPROVED", scheduledAt: null } });
    await tx.integration.updateMany({ where: { userId, type: "LINKEDIN" }, data: { status: "AUTHORIZATION_REQUIRED", enabled: false } });
    await tx.auditLog.create({
      data: {
        userId,
        action: "linkedin.disconnected",
        entityType: "ConnectedAccount",
        entityId: account.id,
        metadata: { cancelledScheduledPublications: cancelled.count },
      },
    });
  });
  return { disconnected: true };
}

export interface ConnectionStatus {
  configured: boolean;
  configProblems: string[];
  connected: boolean;
  status: string;
  accountId: string | null;
  displayName: string | null;
  email: string | null;
  pictureUrl: string | null;
  memberUrn: string | null;
  scopes: string[];
  expiresAt: string | null;
  daysLeft: number | null;
  ownershipConfirmed: boolean;
  canPublish: boolean;
  canPublishComments: boolean;
  issues: string[];
  apiVersion: ReturnType<typeof versionHealth>;
  lastHealthCheckAt: string | null;
  lastHealthStatus: string | null;
}

export async function getConnectionStatus(userId: string, now = new Date()): Promise<ConnectionStatus> {
  const configProblems = await linkedinConfigProblems(userId);
  const account = await getPersonalAccount(userId);
  const issues: string[] = [];
  const health = versionHealth(getApiVersion(), now);
  if (health.level !== "ok") issues.push(health.message);

  if (!account) {
    return {
      configured: configProblems.length === 0,
      configProblems,
      connected: false,
      status: configProblems.length ? "NOT_CONFIGURED" : "AUTHORIZATION_REQUIRED",
      accountId: null,
      displayName: null,
      email: null,
      pictureUrl: null,
      memberUrn: null,
      scopes: [],
      expiresAt: null,
      daysLeft: null,
      ownershipConfirmed: false,
      canPublish: false,
      canPublishComments: false,
      issues,
      apiVersion: health,
      lastHealthCheckAt: null,
      lastHealthStatus: null,
    };
  }

  const expired = account.expiresAt ? account.expiresAt <= now : false;
  const daysLeft = account.expiresAt ? Math.floor((account.expiresAt.getTime() - now.getTime()) / 86_400_000) : null;
  const hasPublishScope = account.scopes.includes("w_member_social");
  if (expired) issues.push("Authorization expired — reconnect LinkedIn.");
  else if (daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS) issues.push(`Authorization expires in ${daysLeft} day(s) — reconnect soon (LinkedIn issues 60-day tokens; refresh tokens are partner-only).`);
  if (!hasPublishScope) issues.push("The w_member_social scope was not granted — publishing is unavailable.");
  if (!account.ownershipConfirmedAt) issues.push("Confirm this is your personal LinkedIn profile before publishing.");
  if (account.status !== "CONNECTED") issues.push(`Connection status: ${account.status}.`);

  return {
    configured: configProblems.length === 0,
    configProblems,
    connected: account.status === "CONNECTED" && !expired,
    status: expired ? "EXPIRED" : account.status,
    accountId: account.id,
    displayName: account.displayName,
    email: account.email,
    pictureUrl: account.pictureUrl,
    memberUrn: account.memberUrn,
    scopes: account.scopes,
    expiresAt: account.expiresAt?.toISOString() ?? null,
    daysLeft,
    ownershipConfirmed: Boolean(account.ownershipConfirmedAt),
    canPublish:
      configProblems.length === 0 &&
      account.status === "CONNECTED" &&
      !expired &&
      hasPublishScope &&
      Boolean(account.ownershipConfirmedAt) &&
      account.publishingEnabled &&
      health.level !== "expired",
    canPublishComments: account.scopes.includes(COMMENT_SCOPE),
    issues,
    apiVersion: health,
    lastHealthCheckAt: account.lastHealthCheckAt?.toISOString() ?? null,
    lastHealthStatus: account.lastHealthStatus,
  };
}

/** Live health check via token introspection (no posting, no profile changes). */
export async function runHealthCheck(userId: string) {
  const account = await getPersonalAccount(userId);
  if (!account) throw new AppError("NOT_FOUND", "LinkedIn is not connected.");
  let statusText = "unknown";
  let newStatus = account.status;
  let expiresAt = account.expiresAt;
  try {
    const token = await getAccessToken(account.id);
    const result = await introspectToken(await requireLinkedInApp(userId), token);
    statusText = result.status;
    if (!result.active) newStatus = result.status === "revoked" ? "REVOKED" : "EXPIRED";
    else newStatus = "CONNECTED";
    if (result.expiresAt) expiresAt = result.expiresAt;
  } catch (error) {
    if (error instanceof AppError && error.code === "PERMISSION_RESTRICTED") {
      newStatus = "EXPIRED";
      statusText = "expired";
    } else if (error instanceof LinkedInApiError) {
      statusText = `error: ${error.kind}`;
      if (error.kind === "UNAUTHORIZED") newStatus = "REVOKED";
    } else {
      throw error;
    }
  }
  await db.connectedAccount.update({
    where: { id: account.id },
    data: { status: newStatus, expiresAt, lastHealthCheckAt: new Date(), lastHealthStatus: statusText },
  });
  await db.integration.updateMany({
    where: { userId, type: "LINKEDIN" },
    data: {
      status: newStatus === "CONNECTED" ? "OPERATIONAL" : "AUTHORIZATION_REQUIRED",
      lastCheckedAt: new Date(),
      lastError: newStatus === "CONNECTED" ? null : statusText,
    },
  });
  await audit({ userId, action: "linkedin.health_checked", entityType: "ConnectedAccount", entityId: account.id, metadata: { result: statusText } });
  return { status: newStatus, detail: statusText };
}

/** Marks expired connections and notifies owners about soon-to-expire ones (scheduler + workflows). */
export async function sweepConnectionExpiry(now = new Date()) {
  const soon = new Date(now.getTime() + EXPIRY_WARNING_DAYS * 86_400_000);
  const accounts = await db.connectedAccount.findMany({
    where: { provider: "LINKEDIN", status: "CONNECTED", expiresAt: { lte: soon } },
  });
  const expiring: Array<{ userId: string; accountId: string; daysLeft: number }> = [];
  for (const account of accounts) {
    if (!account.expiresAt) continue;
    const daysLeft = Math.floor((account.expiresAt.getTime() - now.getTime()) / 86_400_000);
    if (account.expiresAt <= now) {
      await db.connectedAccount.update({ where: { id: account.id }, data: { status: "EXPIRED" } });
      await notify(account.userId, {
        type: "CONNECTION_EXPIRED",
        title: "LinkedIn authorization expired",
        body: "Reconnect LinkedIn to keep publishing approved posts.",
        link: "/integrations",
      });
    } else {
      expiring.push({ userId: account.userId, accountId: account.id, daysLeft });
      const recent = await db.notification.findFirst({
        where: { userId: account.userId, type: "CONNECTION_EXPIRING", createdAt: { gte: new Date(now.getTime() - 86_400_000) } },
      });
      if (!recent) {
        await notify(account.userId, {
          type: "CONNECTION_EXPIRING",
          title: `LinkedIn authorization expires in ${daysLeft} day(s)`,
          body: "LinkedIn issues 60-day tokens without refresh for this app type. Reconnect to renew.",
          link: "/integrations",
        });
      }
    }
  }
  return expiring;
}
