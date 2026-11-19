import "server-only";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  resetAt: Date;
}

/**
 * Fixed-window rate limiter backed by PostgreSQL (works across serverless instances).
 * Atomic increment via INSERT ... ON CONFLICT DO UPDATE ... RETURNING.
 */
export async function hitRateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const rows = await db.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimitBucket" ("key", "windowStart", "count")
    VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart")
    DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
    RETURNING "count"
  `;
  const count = Number(rows[0]?.count ?? 1);
  return { allowed: count <= limit, count, limit, resetAt: new Date(windowStart.getTime() + windowMs) };
}

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number, what = "requests") {
  const result = await hitRateLimit(key, limit, windowSeconds);
  if (!result.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      `Too many ${what}. Try again after ${result.resetAt.toISOString().slice(11, 16)} UTC.`,
    );
  }
  return result;
}

/** Housekeeping: delete expired windows (called by the scheduler). */
export async function pruneRateLimitBuckets(olderThanHours = 48) {
  const cutoff = new Date(Date.now() - olderThanHours * 3600_000);
  await db.rateLimitBucket.deleteMany({ where: { windowStart: { lt: cutoff } } });
}

/** Per-feature limits (per user). Conservative defaults protect API spend and provider quotas. */
export const LIMITS = {
  login: { limit: 10, windowSeconds: 15 * 60 },
  ai: { limit: 60, windowSeconds: 60 * 60 },
  publish: { limit: 10, windowSeconds: 24 * 60 * 60 },
  oauth: { limit: 10, windowSeconds: 60 * 60 },
  upload: { limit: 60, windowSeconds: 60 * 60 },
} as const;
