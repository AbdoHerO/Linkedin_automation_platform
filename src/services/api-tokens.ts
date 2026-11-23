import "server-only";

import { audit } from "@/lib/audit";
import { randomToken, sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";

/**
 * Personal access tokens for AI agents (the MCP server at /api/mcp). Each token belongs to one user and acts as that
 * user, limited by its scopes. Only a SHA-256 hash is stored (tokens are 256-bit random, so a fast hash is enough);
 * the plain token is returned once, at creation.
 */
export const TOKEN_SCOPES = ["read", "write", "approve", "publish", "email"] as const;
export type TokenScope = (typeof TOKEN_SCOPES)[number];

export const SCOPE_INFO: Record<TokenScope, { label: string; description: string }> = {
  read: { label: "Read", description: "See your posts, jobs, CV, voice, career facts, people and notifications." },
  write: { label: "Write", description: "Generate and edit drafts, images, your voice, career facts, CV, jobs, documents and people. AI calls count against your budget." },
  approve: { label: "Approve posts", description: "Approve a post version in your name, exactly like clicking Approve." },
  publish: { label: "Publish on LinkedIn", description: "Publish now, schedule or unschedule approved posts on your LinkedIn profile, and switch Auto Publish." },
  email: { label: "Send email (Gmail)", description: "Send emails from your connected Gmail, e.g. an application to a recruiter. Also needs the \"Send email\" policy set to Automatic (it is Manual only by default)." },
};

export const TOKEN_PREFIX = "alk_";
export const MAX_ACTIVE_TOKENS = 20;

export interface CreateTokenInput {
  name: string;
  scopes: TokenScope[];
  /** null = never expires. */
  expiresInDays: number | null;
}

export async function createApiToken(userId: string, input: CreateTokenInput) {
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) throw new AppError("VALIDATION", "Give the token a name, e.g. the agent that will use it.");
  const scopes = [...new Set(input.scopes)].filter((s): s is TokenScope => (TOKEN_SCOPES as readonly string[]).includes(s));
  if (!scopes.length) throw new AppError("VALIDATION", "Choose at least one permission.");
  if (!scopes.includes("read")) scopes.unshift("read"); // every other scope needs to look things up
  if (input.expiresInDays !== null && (!Number.isInteger(input.expiresInDays) || input.expiresInDays < 1 || input.expiresInDays > 3650)) {
    throw new AppError("VALIDATION", "Expiry must be between 1 and 3650 days, or never.");
  }
  const active = await db.apiToken.count({ where: { userId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
  if (active >= MAX_ACTIVE_TOKENS) throw new AppError("VALIDATION", `You already have ${MAX_ACTIVE_TOKENS} active tokens. Revoke one first.`);

  const token = `${TOKEN_PREFIX}${randomToken(32)}`;
  const row = await db.apiToken.create({
    data: {
      userId,
      name,
      scopes,
      tokenHash: sha256Hex(token),
      prefix: token.slice(0, 10),
      expiresAt: input.expiresInDays === null ? null : new Date(Date.now() + input.expiresInDays * 86_400_000),
    },
    select: { id: true, prefix: true, scopes: true, expiresAt: true },
  });
  await audit({ userId, action: "api_token.created", entityType: "ApiToken", entityId: row.id, metadata: { name, scopes, expiresAt: row.expiresAt?.toISOString() ?? null } });
  return { id: row.id, token, prefix: row.prefix, scopes: row.scopes, expiresAt: row.expiresAt };
}

export async function listApiTokens(userId: string, now = new Date()) {
  const rows = await db.apiToken.findMany({
    where: { userId },
    orderBy: [{ revokedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
    select: { id: true, name: true, prefix: true, scopes: true, lastUsedAt: true, expiresAt: true, revokedAt: true, createdAt: true },
    take: 100,
  });
  return rows.map((t) => ({
    ...t,
    state: (t.revokedAt ? "revoked" : t.expiresAt && t.expiresAt.getTime() <= now.getTime() ? "expired" : "active") as "active" | "revoked" | "expired",
  }));
}

export async function revokeApiToken(userId: string, tokenId: string) {
  const row = await db.apiToken.findFirst({ where: { id: tokenId, userId }, select: { id: true, revokedAt: true, name: true } });
  if (!row) throw notFound("Token");
  if (row.revokedAt) return { revoked: true };
  await db.apiToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  await audit({ userId, action: "api_token.revoked", entityType: "ApiToken", entityId: row.id, metadata: { name: row.name } });
  return { revoked: true };
}

export interface TokenContext {
  userId: string;
  tokenId: string;
  tokenName: string;
  scopes: TokenScope[];
}

/** Resolves a bearer token to its user, or null (unknown, revoked, expired, or the user is disabled). */
export async function authenticateApiToken(raw: string | null | undefined): Promise<TokenContext | null> {
  const token = raw?.trim() ?? "";
  if (!token.startsWith(TOKEN_PREFIX) || token.length < 40 || token.length > 200) return null;
  const row = await db.apiToken.findUnique({
    where: { tokenHash: sha256Hex(token) },
    select: { id: true, name: true, scopes: true, userId: true, revokedAt: true, expiresAt: true, lastUsedAt: true, user: { select: { disabledAt: true } } },
  });
  if (!row || row.revokedAt || row.user.disabledAt) return null;
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.apiToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => null);
  }
  return { userId: row.userId, tokenId: row.id, tokenName: row.name, scopes: row.scopes.filter((s): s is TokenScope => (TOKEN_SCOPES as readonly string[]).includes(s)) };
}
