import { db } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto/encryption";
import { ensureDefaultPolicies } from "@/services/policies";

/** TRUNCATE (does not fire the row-level immutability triggers) every application table. */
export async function resetDatabase() {
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (!tables.length) return;
  const list = tables.map((t) => `"${t.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

export async function createUser(email = `owner-${Math.random().toString(36).slice(2)}@example.com`) {
  const user = await db.user.create({
    data: { email, name: "Test Owner", passwordHash: "scrypt$1$1$1$AA==$AA==", settings: { create: { timezone: "UTC" } } },
  });
  await ensureDefaultPolicies(user.id);
  return user;
}

export async function connectLinkedIn(
  userId: string,
  opts: { sub?: string; scopes?: string[]; ownershipConfirmed?: boolean; expiresInDays?: number; token?: string } = {},
) {
  const sub = opts.sub ?? `sub-${Math.random().toString(36).slice(2)}`;
  const account = await db.connectedAccount.create({
    data: {
      userId,
      providerAccountId: sub,
      memberUrn: `urn:li:person:${sub}`,
      displayName: "Test Member",
      scopes: opts.scopes ?? ["openid", "profile", "email", "w_member_social"],
      status: "CONNECTED",
      ownershipConfirmedAt: opts.ownershipConfirmed === false ? null : new Date(),
      expiresAt: new Date(Date.now() + (opts.expiresInDays ?? 50) * 86_400_000),
    },
  });
  const enc = encryptSecret(opts.token ?? "test-access-token-value-123456", `oauth:${account.id}:access`);
  await db.oAuthCredential.create({
    data: {
      connectedAccountId: account.id,
      accessTokenEnc: enc.ciphertext,
      keyId: enc.keyId,
      scope: (opts.scopes ?? ["openid", "profile", "email", "w_member_social"]).join(" "),
      expiresAt: account.expiresAt,
    },
  });
  return account;
}
