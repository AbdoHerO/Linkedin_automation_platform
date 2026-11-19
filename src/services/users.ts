import "server-only";

import { audit } from "@/lib/audit";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { safeEqual } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { isProduction, readEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { ensureDefaultPolicies } from "@/services/policies";

export interface CreateOwnerInput {
  name: string;
  email: string;
  password: string;
  setupToken?: string;
}

/**
 * First-run owner creation. Allowed only while no user exists.
 * In production a SETUP_TOKEN must be configured and supplied (prevents a stranger from
 * claiming a freshly deployed instance).
 */
export async function createOwnerAccount(input: CreateOwnerInput) {
  const weak = validatePasswordStrength(input.password);
  if (weak) throw new AppError("VALIDATION", weak);

  if (isProduction()) {
    const expected = readEnv("SETUP_TOKEN");
    if (!expected) {
      throw new AppError(
        "CONFIG_MISSING",
        "SETUP_TOKEN must be configured in production before creating the owner account.",
      );
    }
    if (!input.setupToken || !safeEqual(input.setupToken, expected)) {
      throw new AppError("FORBIDDEN", "Invalid setup token.");
    }
  }

  const passwordHash = await hashPassword(input.password);

  const user = await db.$transaction(async (tx) => {
    // Serialize concurrent setup attempts.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(424242)`;
    const existing = await tx.user.count();
    if (existing > 0) {
      throw new AppError("FORBIDDEN", "Setup is already complete. Sign in instead.");
    }
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash,
        role: "OWNER",
        settings: { create: {} },
      },
    });
    const org = await tx.organization.create({
      data: { name: `${input.name}'s workspace`, slug: `ws-${created.id.slice(-10)}` },
    });
    await tx.organizationMembership.create({
      data: { organizationId: org.id, userId: created.id, role: "OWNER" },
    });
    await audit(
      { userId: created.id, action: "user.owner_created", entityType: "User", entityId: created.id },
      tx,
    );
    return created;
  });

  await ensureDefaultPolicies(user.id);
  return { id: user.id, email: user.email };
}
