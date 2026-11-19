/**
 * Reset the owner's password to a random temporary one (printed once in YOUR terminal).
 *   npm run user:reset-password -- owner@example.com
 * Sign in with it and change it in Settings → General.
 */
import { randomBytes } from "node:crypto";

import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run user:reset-password -- <email>");
    process.exit(1);
  }
  const { db } = await import("../src/lib/db");
  const { hashPassword } = await import("../src/lib/auth/password");
  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error("No user with that email.");
    process.exit(1);
  }
  const temporary = `${randomBytes(9).toString("base64url")}-A1!`;
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(temporary) } });
  await db.auditLog.create({ data: { userId: user.id, actorType: "SYSTEM", action: "auth.password_reset_cli", entityType: "User", entityId: user.id } });
  console.log(`Temporary password for ${email}: ${temporary}`);
  console.log("Sign in and change it immediately in Settings → General.");
  await db.$disconnect();
}

void main();
