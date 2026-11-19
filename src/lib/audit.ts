import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ActorType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { logger, redact } from "@/lib/logger";

export interface AuditEntry {
  userId?: string | null;
  actorType?: ActorType;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

type TxClient = Pick<Prisma.TransactionClient, "auditLog">;

/**
 * Append an immutable audit record. Metadata is redacted (no tokens/secrets ever stored).
 * Pass `tx` to write inside the same transaction as the audited change.
 */
export async function audit(entry: AuditEntry, tx?: TxClient): Promise<void> {
  const client = tx ?? db;
  try {
    await client.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        actorType: entry.actorType ?? "USER",
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ? (redact(entry.metadata) as Prisma.InputJsonValue) : undefined,
      },
    });
  } catch (error) {
    // Inside a transaction the caller must see the failure; outside, never break the user flow.
    if (tx) throw error;
    logger.error("audit.write_failed", { action: entry.action, error });
  }
}
