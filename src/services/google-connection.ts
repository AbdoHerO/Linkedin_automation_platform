import "server-only";

import { audit } from "@/lib/audit";
import { oauthApp } from "@/lib/config/credentials";
import { decryptSecret, encryptSecret } from "@/lib/crypto/encryption";
import { randomToken, sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { buildGoogleAuthUrl, exchangeGoogleCode, fetchGoogleUserInfo, GMAIL_SEND_SCOPE, googleRedirectUri, refreshGoogleToken, revokeGoogleToken, type GoogleTokenSet } from "@/lib/google/oauth";
import { logger } from "@/lib/logger";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";

/**
 * Gmail connection (Settings → Email). One Google account per user; a Google account can belong to one app user
 * only. Tokens are encrypted at rest (AES-GCM, bound to the account) exactly like LinkedIn's.
 */
export const GOOGLE_STATE_COOKIE = "g_oauth_state";
export const GOOGLE_STATE_TTL_SECONDS = 600;

const aad = (accountId: string, kind: "access" | "refresh") => `google:${accountId}:${kind}`;

export const GOOGLE_APP_MISSING = "The Google app is not set up yet: add its Client ID and Client secret in Settings → API keys";

export async function googleConfigProblems(userId: string | null): Promise<string[]> {
  const problems: string[] = [];
  if (!(await oauthApp("google", userId))) problems.push(GOOGLE_APP_MISSING);
  if (!features.encryption()) problems.push("APP_ENCRYPTION_KEY is missing or invalid (tokens cannot be stored safely)");
  return problems;
}

function activeAccountWhere(userId: string) {
  return { userId, provider: "GOOGLE" as const, status: { not: "DISCONNECTED" as const } };
}

export async function getGoogleAccount(userId: string) {
  return db.connectedAccount.findFirst({ where: activeAccountWhere(userId), orderBy: { updatedAt: "desc" } });
}

export interface GoogleStatus {
  configured: boolean;
  configProblems: string[];
  redirectUri: string;
  connected: boolean;
  status: string;
  email: string | null;
  displayName: string | null;
  pictureUrl: string | null;
  canSend: boolean;
  connectedAt: string | null;
  lastError: string | null;
}

async function requireGoogleApp(userId: string) {
  const app = await oauthApp("google", userId);
  if (!app) throw new AppError("CONFIG_MISSING", `${GOOGLE_APP_MISSING}.`);
  return app;
}

export async function getGoogleStatus(userId: string): Promise<GoogleStatus> {
  const problems = await googleConfigProblems(userId);
  const account = await getGoogleAccount(userId);
  const canSend = Boolean(account && account.status === "CONNECTED" && account.scopes.includes(GMAIL_SEND_SCOPE) && !problems.length);
  return {
    configured: problems.length === 0,
    configProblems: problems,
    redirectUri: googleRedirectUri(),
    connected: Boolean(account),
    status: account?.status ?? "NOT_CONNECTED",
    email: account?.email ?? null,
    displayName: account?.displayName ?? null,
    pictureUrl: account?.pictureUrl ?? null,
    canSend,
    connectedAt: account?.connectedAt.toISOString() ?? null,
    lastError: account?.lastError ?? null,
  };
}

/** Step 1: a one-time state (stored hashed, provider GOOGLE) and Google's consent URL. */
export async function beginGoogleAuthorization(userId: string) {
  const problems = await googleConfigProblems(userId);
  if (problems.length) throw new AppError("CONFIG_MISSING", `Gmail is not set up yet: ${problems.join("; ")}.`);
  await enforceRateLimit(`oauth-google:${userId}`, LIMITS.oauth.limit, LIMITS.oauth.windowSeconds, "connection attempts");
  const existing = await getGoogleAccount(userId);
  const state = randomToken(32);
  await db.oAuthState.create({
    data: { userId, provider: "GOOGLE", stateHash: sha256Hex(state), redirectPath: "/settings/email", expiresAt: new Date(Date.now() + GOOGLE_STATE_TTL_SECONDS * 1000) },
  });
  await audit({ userId, action: "google.authorization_started", entityType: "ConnectedAccount" });
  return { state, url: buildGoogleAuthUrl(await requireGoogleApp(userId), state, existing?.email) };
}

export type GoogleCallbackOutcome = { kind: "connected"; email: string } | { kind: "cancelled" } | { kind: "error"; code: string; message: string };

async function storeGoogleTokens(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], accountId: string, tokens: GoogleTokenSet, keepRefreshEnc?: string | null) {
  const access = encryptSecret(tokens.accessToken, aad(accountId, "access"));
  const refreshEnc = tokens.refreshToken ? encryptSecret(tokens.refreshToken, aad(accountId, "refresh")).ciphertext : (keepRefreshEnc ?? null);
  const data = { accessTokenEnc: access.ciphertext, refreshTokenEnc: refreshEnc, tokenType: tokens.tokenType, scope: tokens.scopes.join(" "), expiresAt: tokens.expiresAt, keyId: access.keyId };
  await tx.oAuthCredential.upsert({ where: { connectedAccountId: accountId }, create: { connectedAccountId: accountId, ...data }, update: data });
}

/** Step 2: state (cookie + single-use DB row), code exchange, identity, required scope, encrypted storage. */
export async function completeGoogleAuthorization(params: {
  userId: string;
  stateFromQuery: string | null;
  stateFromCookie: string | null;
  code: string | null;
  error: string | null;
}): Promise<GoogleCallbackOutcome> {
  const { userId } = params;
  if (!params.stateFromQuery || !params.stateFromCookie || params.stateFromQuery !== params.stateFromCookie) {
    await audit({ userId, action: "google.state_mismatch", entityType: "ConnectedAccount" });
    return { kind: "error", code: "state_mismatch", message: "Security check failed (state mismatch). Start the connection again." };
  }
  const consumed = await db.oAuthState.updateMany({
    where: { stateHash: sha256Hex(params.stateFromQuery), userId, provider: "GOOGLE", consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });
  if (consumed.count !== 1) return { kind: "error", code: "state_invalid", message: "This authorization link expired or was already used. Start the connection again." };
  if (params.error) {
    await audit({ userId, action: "google.authorization_denied", entityType: "ConnectedAccount", metadata: { error: params.error.slice(0, 60) } });
    return params.error === "access_denied" ? { kind: "cancelled" } : { kind: "error", code: params.error.slice(0, 60), message: "Google returned an authorization error." };
  }
  if (!params.code) return { kind: "error", code: "missing_code", message: "Google did not return an authorization code." };

  try {
    const tokens = await exchangeGoogleCode(await requireGoogleApp(userId), params.code);
    if (!tokens.scopes.includes(GMAIL_SEND_SCOPE)) {
      await revokeGoogleToken(tokens.accessToken);
      return { kind: "error", code: "scope_missing", message: 'Google did not grant "Send email on your behalf". Connect again and keep that box ticked.' };
    }
    const identity = await fetchGoogleUserInfo(tokens.accessToken);
    const owner = await db.connectedAccount.findUnique({ where: { provider_providerAccountId: { provider: "GOOGLE", providerAccountId: identity.sub } } });
    if (owner && owner.userId !== userId && owner.status !== "DISCONNECTED") {
      await revokeGoogleToken(tokens.accessToken);
      return { kind: "error", code: "account_in_use", message: "This Google account is already connected to another user of this app." };
    }
    const previous = await db.connectedAccount.findFirst({ where: { ...activeAccountWhere(userId), NOT: { providerAccountId: identity.sub } } });

    const account = await db.$transaction(async (tx) => {
      if (previous) {
        // One Gmail per user: switching accounts replaces the previous one.
        await tx.oAuthCredential.deleteMany({ where: { connectedAccountId: previous.id } });
        await tx.connectedAccount.update({ where: { id: previous.id }, data: { status: "DISCONNECTED", disconnectedAt: new Date() } });
      }
      const keep = owner && owner.userId === userId ? (await tx.oAuthCredential.findUnique({ where: { connectedAccountId: owner.id } }))?.refreshTokenEnc : null;
      const data = {
        userId,
        provider: "GOOGLE" as const,
        memberUrn: `google:${identity.sub}`,
        displayName: identity.name ?? null,
        email: identity.email.toLowerCase(),
        pictureUrl: identity.picture ?? null,
        scopes: tokens.scopes,
        status: "CONNECTED" as const,
        expiresAt: null,
        connectedAt: new Date(),
        disconnectedAt: null,
        lastError: null,
        ownershipConfirmedAt: new Date(),
      };
      const saved = await tx.connectedAccount.upsert({
        where: { provider_providerAccountId: { provider: "GOOGLE", providerAccountId: identity.sub } },
        create: { providerAccountId: identity.sub, ...data },
        update: data,
      });
      await storeGoogleTokens(tx, saved.id, tokens, keep);
      return saved;
    });
    await audit({ userId, action: "google.connected", entityType: "ConnectedAccount", entityId: account.id, metadata: { scopes: tokens.scopes } });
    return { kind: "connected", email: account.email ?? identity.email };
  } catch (error) {
    if (error instanceof AppError) return { kind: "error", code: error.code, message: error.message };
    logger.error("google.callback_failed", { error });
    return { kind: "error", code: "unexpected", message: "The Gmail connection failed unexpectedly. Try again." };
  }
}

/** A valid access token for Gmail, refreshed when needed. Throws PERMISSION_RESTRICTED when a reconnect is required. */
export async function getGmailAccess(userId: string, now = new Date()): Promise<{ accountId: string; email: string; name: string | null; accessToken: string }> {
  const account = await getGoogleAccount(userId);
  if (!account || !account.email) throw new AppError("PERMISSION_RESTRICTED", "Gmail is not connected. Connect it in Settings → Email.");
  if (account.status !== "CONNECTED") throw new AppError("PERMISSION_RESTRICTED", "Your Gmail access was removed or expired. Reconnect it in Settings → Email.");
  if (!account.scopes.includes(GMAIL_SEND_SCOPE)) throw new AppError("PERMISSION_RESTRICTED", "Gmail sending was not allowed. Reconnect in Settings → Email and allow sending.");
  const cred = await db.oAuthCredential.findUnique({ where: { connectedAccountId: account.id } });
  if (!cred) throw new AppError("PERMISSION_RESTRICTED", "Gmail is not connected. Connect it in Settings → Email.");

  if (cred.expiresAt && cred.expiresAt.getTime() > now.getTime() + 60_000) {
    return { accountId: account.id, email: account.email, name: account.displayName, accessToken: decryptSecret(cred.accessTokenEnc, aad(account.id, "access")) };
  }
  if (!cred.refreshTokenEnc) throw new AppError("PERMISSION_RESTRICTED", "Your Gmail access expired. Reconnect it in Settings → Email.");
  const refreshed = await refreshGoogleToken(await requireGoogleApp(userId), decryptSecret(cred.refreshTokenEnc, aad(account.id, "refresh")), now);
  if ("revoked" in refreshed) {
    await db.connectedAccount.update({ where: { id: account.id }, data: { status: "REVOKED", lastError: `Google refused the refresh (${refreshed.reason}).` } });
    await audit({ userId, action: "google.access_revoked", entityType: "ConnectedAccount", entityId: account.id, metadata: { reason: refreshed.reason } });
    throw new AppError("PERMISSION_RESTRICTED", "Google no longer allows sending (access removed or expired). Reconnect Gmail in Settings → Email.");
  }
  await db.$transaction((tx) => storeGoogleTokens(tx, account.id, refreshed, cred.refreshTokenEnc));
  return { accountId: account.id, email: account.email, name: account.displayName, accessToken: refreshed.accessToken };
}

export async function disconnectGoogle(userId: string) {
  const account = await getGoogleAccount(userId);
  if (!account) return { disconnected: false };
  const cred = await db.oAuthCredential.findUnique({ where: { connectedAccountId: account.id } });
  let revoked = false;
  if (cred) {
    const token = cred.refreshTokenEnc ? decryptSecret(cred.refreshTokenEnc, aad(account.id, "refresh")) : decryptSecret(cred.accessTokenEnc, aad(account.id, "access"));
    revoked = await revokeGoogleToken(token);
  }
  await db.$transaction(async (tx) => {
    await tx.oAuthCredential.deleteMany({ where: { connectedAccountId: account.id } });
    await tx.connectedAccount.update({ where: { id: account.id }, data: { status: "DISCONNECTED", disconnectedAt: new Date() } });
  });
  await audit({ userId, action: "google.disconnected", entityType: "ConnectedAccount", entityId: account.id, metadata: { revokedAtGoogle: revoked } });
  return { disconnected: true, revokedAtGoogle: revoked };
}
