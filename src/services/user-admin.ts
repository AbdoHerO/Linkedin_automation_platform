import "server-only";

import { audit } from "@/lib/audit";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { randomToken, sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ensureDefaultPolicies } from "@/services/policies";

/**
 * Multi-user: the owner (and admins) invite people with a one-time link; each person gets their own private workspace
 * (posts, jobs, CV, voice, people, LinkedIn connection, AI agent tokens, their own API keys). Nothing is shared between users
 * except the keys an owner or admin saved "for everyone" in Settings → API keys (same callback URLs for everyone).
 */
export const INVITE_DAYS = 7;
const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

export function isAdminRole(role: string): boolean {
  return ADMIN_ROLES.has(role);
}

async function requireAdmin(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, disabledAt: true } });
  if (!user || user.disabledAt || !isAdminRole(user.role)) throw new AppError("FORBIDDEN", "Only the owner or an admin can manage users.");
  return user;
}

export async function listUsers(adminId: string) {
  await requireAdmin(adminId);
  const users = await db.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      lastLoginAt: true,
      disabledAt: true,
      connectedAccounts: { where: { provider: "LINKEDIN", status: { not: "DISCONNECTED" } }, select: { displayName: true, status: true }, take: 1 },
      _count: { select: { posts: true, jobs: true, apiTokens: { where: { revokedAt: null } } } },
    },
  });
  return users.map(({ connectedAccounts, _count, ...u }) => ({
    ...u,
    linkedin: connectedAccounts[0] ?? null,
    posts: _count.posts,
    jobs: _count.jobs,
    activeTokens: _count.apiTokens,
  }));
}

export async function listInvites(adminId: string) {
  await requireAdmin(adminId);
  return db.userInvite.findMany({
    where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, role: true, expiresAt: true, createdAt: true, invitedBy: { select: { name: true } } },
  });
}

export interface InviteInput {
  name: string;
  email: string;
  role: "ADMIN" | "MEMBER";
}

/** Returns the one-time link token. It is shown once to the admin, who sends the link to the person. */
export async function createInvite(adminId: string, input: InviteInput) {
  const admin = await requireAdmin(adminId);
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 120);
  const email = input.email.trim().toLowerCase();
  if (!name) throw new AppError("VALIDATION", "Enter the person's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new AppError("VALIDATION", "Enter a valid email address.");
  if (input.role === "ADMIN" && admin.role !== "OWNER") throw new AppError("FORBIDDEN", "Only the owner can invite admins.");
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) throw new AppError("CONFLICT", "Someone already has an account with this email.");

  // A new invite for the same email replaces the previous pending one.
  await db.userInvite.updateMany({ where: { email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  const token = randomToken(32);
  const invite = await db.userInvite.create({
    data: { name, email, role: input.role, tokenHash: sha256Hex(token), invitedById: admin.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
    select: { id: true, expiresAt: true },
  });
  await audit({ userId: admin.id, action: "user.invited", entityType: "UserInvite", entityId: invite.id, metadata: { email, role: input.role } });
  return { id: invite.id, token, expiresAt: invite.expiresAt };
}

export async function revokeInvite(adminId: string, inviteId: string) {
  await requireAdmin(adminId);
  const res = await db.userInvite.updateMany({ where: { id: inviteId, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!res.count) throw new AppError("NOT_FOUND", "This invite no longer exists.");
  await audit({ userId: adminId, action: "user.invite_revoked", entityType: "UserInvite", entityId: inviteId });
  return { revoked: true };
}

/** For the public /invite/[token] page: who is invited, or null when the link is invalid, used, revoked or expired. */
export async function getInviteByToken(token: string) {
  if (!token || token.length > 200) return null;
  const invite = await db.userInvite.findUnique({
    where: { tokenHash: sha256Hex(token) },
    select: { id: true, name: true, email: true, role: true, expiresAt: true, acceptedAt: true, revokedAt: true },
  });
  if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt.getTime() <= Date.now()) return null;
  return { id: invite.id, name: invite.name, email: invite.email, role: invite.role };
}

export async function acceptInvite(input: { token: string; name: string; password: string }) {
  const weak = validatePasswordStrength(input.password);
  if (weak) throw new AppError("VALIDATION", weak);
  const invite = await getInviteByToken(input.token);
  if (!invite) throw new AppError("FORBIDDEN", "This invitation link is invalid or has expired. Ask for a new one.");
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 120) || invite.name;
  const passwordHash = await hashPassword(input.password);

  const user = await db.$transaction(async (tx) => {
    const claimed = await tx.userInvite.updateMany({ where: { id: invite.id, acceptedAt: null, revokedAt: null }, data: { acceptedAt: new Date() } });
    if (claimed.count !== 1) throw new AppError("FORBIDDEN", "This invitation was already used.");
    if (await tx.user.findUnique({ where: { email: invite.email }, select: { id: true } })) {
      throw new AppError("CONFLICT", "An account with this email already exists. Sign in instead.");
    }
    const created = await tx.user.create({
      data: { name, email: invite.email, passwordHash, role: invite.role === "ADMIN" ? "ADMIN" : "MEMBER", settings: { create: {} } },
    });
    const org = await tx.organization.create({ data: { name: `${name}'s workspace`, slug: `ws-${created.id.slice(-10)}` } });
    await tx.organizationMembership.create({ data: { organizationId: org.id, userId: created.id, role: "OWNER" } });
    await audit({ userId: created.id, action: "user.invite_accepted", entityType: "User", entityId: created.id, metadata: { inviteId: invite.id, role: created.role } }, tx);
    return created;
  });
  await ensureDefaultPolicies(user.id);
  return { id: user.id, email: user.email };
}

export async function setUserDisabled(adminId: string, userId: string, disabled: boolean) {
  const admin = await requireAdmin(adminId);
  if (userId === admin.id) throw new AppError("VALIDATION", "You cannot disable your own account.");
  const target = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
  if (!target) throw new AppError("NOT_FOUND", "User not found.");
  if (target.role === "OWNER") throw new AppError("FORBIDDEN", "The owner account cannot be disabled.");
  if (target.role === "ADMIN" && admin.role !== "OWNER") throw new AppError("FORBIDDEN", "Only the owner can disable an admin.");
  await db.user.update({ where: { id: userId }, data: { disabledAt: disabled ? new Date() : null } });
  await audit({ userId: admin.id, action: disabled ? "user.disabled" : "user.enabled", entityType: "User", entityId: userId });
  return { disabled };
}

export async function setUserRole(adminId: string, userId: string, role: "ADMIN" | "MEMBER") {
  const admin = await requireAdmin(adminId);
  if (admin.role !== "OWNER") throw new AppError("FORBIDDEN", "Only the owner can change roles.");
  const target = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
  if (!target) throw new AppError("NOT_FOUND", "User not found.");
  if (target.role === "OWNER") throw new AppError("FORBIDDEN", "The owner's role cannot be changed.");
  await db.user.update({ where: { id: userId }, data: { role } });
  await audit({ userId: admin.id, action: "user.role_changed", entityType: "User", entityId: userId, metadata: { role } });
  return { role };
}
