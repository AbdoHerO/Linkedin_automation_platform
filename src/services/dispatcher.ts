import "server-only";

import type { ScheduledJob } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { runDueDailyContent } from "@/services/content";
import { runDueWeeklyNews } from "@/services/weekly-news";
import { pruneRateLimitBuckets } from "@/lib/rate-limit";
import { backoffMs } from "@/services/jobs";
import { sweepConnectionExpiry } from "@/services/linkedin-connection";
import { notify } from "@/services/notifications";
import { publishPost } from "@/services/publishing";
import { emitDueCalendarEvents, emitWorkflowEvent, processExecution, startDueScheduledWorkflows } from "@/services/workflows/engine";

/**
 * Job dispatcher — invoked by Trigger.dev (delayed runs + sweeper), the protected cron endpoint
 * (/api/cron/dispatch) or the local worker (`npm run jobs:worker`). The database is the source of truth.
 * Claiming uses FOR UPDATE SKIP LOCKED so concurrent dispatchers never run the same job twice.
 */

const STALE_LOCK_MS = 15 * 60_000;

async function claimDueJobs(limit: number, workerId: string, jobId?: string): Promise<ScheduledJob[]> {
  if (jobId) {
    return db.$queryRaw<ScheduledJob[]>`
      UPDATE "ScheduledJob" SET "status" = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${workerId}, "attempts" = "attempts" + 1, "updatedAt" = now()
      WHERE "id" = ${jobId} AND "status" = 'PENDING' AND "runAt" <= now() + interval '30 seconds'
      RETURNING *`;
  }
  return db.$queryRaw<ScheduledJob[]>`
    UPDATE "ScheduledJob" SET "status" = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${workerId}, "attempts" = "attempts" + 1, "updatedAt" = now()
    WHERE "id" IN (
      SELECT "id" FROM "ScheduledJob"
      WHERE "status" = 'PENDING' AND "runAt" <= now()
      ORDER BY "runAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *`;
}

async function recoverStaleJobs() {
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  // Publishing jobs are NOT blindly re-run: the publishing engine's attempt records decide.
  return db.scheduledJob.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: staleBefore } },
    data: { status: "PENDING", lockedAt: null, lockedBy: null, lastError: "Recovered after a stale lock." },
  });
}

async function runJob(job: ScheduledJob) {
  const payload = (job.payload ?? {}) as Record<string, unknown>;
  switch (job.type) {
    case "PUBLISH_POST": {
      const postId = String(payload.postId ?? job.postId ?? "");
      const scheduledBy = payload.scheduledBy === "WORKFLOW" ? "WORKFLOW" : payload.scheduledBy === "AUTO_PUBLISH" ? "AUTO_PUBLISH" : "USER";
      await publishPost(job.userId, postId, {
        trigger: "SCHEDULE",
        scheduledBy,
        workflowId: (payload.workflowId as string | null) ?? null,
        scheduledJobId: job.id,
      });
      return;
    }
    case "RUN_WORKFLOW": {
      await processExecution(String(payload.executionId));
      return;
    }
    case "CHECK_CONNECTIONS": {
      const expiring = await sweepConnectionExpiry();
      for (const e of expiring) {
        await emitWorkflowEvent(e.userId, "EXPIRING_CONNECTION", { accountId: e.accountId, dedupe: new Date().toISOString().slice(0, 10) });
      }
      return;
    }
  }
}

async function finishJob(job: ScheduledJob, error: unknown) {
  if (!error) {
    await db.scheduledJob.update({ where: { id: job.id }, data: { status: "COMPLETED", completedAt: new Date(), lockedAt: null, lockedBy: null } });
    return;
  }
  const message = error instanceof AppError ? error.message : "Unexpected error.";
  const details = error instanceof AppError ? (error.details ?? {}) : {};
  // Publishing: never auto-retry ambiguous or non-retryable failures (duplicate-post risk).
  const retryable =
    job.type === "PUBLISH_POST"
      ? Boolean((details as { retryable?: boolean }).retryable) && !(details as { ambiguous?: boolean }).ambiguous
      : !(error instanceof AppError && ["POLICY_BLOCKED", "APPROVAL_REQUIRED", "VALIDATION", "PERMISSION_RESTRICTED"].includes(error.code));
  if (retryable && job.attempts < job.maxAttempts) {
    await db.scheduledJob.update({
      where: { id: job.id },
      data: { status: "PENDING", runAt: new Date(Date.now() + backoffMs(job.attempts)), lastError: message, lockedAt: null, lockedBy: null },
    });
    return;
  }
  await db.scheduledJob.update({ where: { id: job.id }, data: { status: "FAILED", lastError: message, lockedAt: null, lockedBy: null } });
  if (job.type !== "PUBLISH_POST") {
    // Publishing failures already notify from the publishing engine.
    await notify(job.userId, { type: "SYSTEM", severity: "ERROR", title: "Background job failed", body: message.slice(0, 300), link: "/automations" });
  }
}

export interface DispatchSummary {
  recovered: number;
  scheduledWorkflowsStarted: number;
  calendarEventsFired: number;
  dailyPostsGenerated: number;
  weeklyNewsGenerated: number;
  jobsRun: number;
  failures: number;
}

export async function dispatchDueJobs(opts: { limit?: number; workerId?: string } = {}): Promise<DispatchSummary> {
  const workerId = opts.workerId ?? `worker-${process.pid}`;
  const recovered = (await recoverStaleJobs()).count;
  const scheduledWorkflowsStarted = await startDueScheduledWorkflows();
  const calendarEventsFired = await emitDueCalendarEvents();
  // Content workspace: one AI post per posting day (claimed atomically, so concurrent dispatchers can't double it).
  const dailyPostsGenerated = await runDueDailyContent().catch((error) => {
    logger.warn("dispatcher.daily_content_failed", { error });
    return 0;
  });
  // Weekly tech news: one post on the chosen day (claimed atomically as well).
  const weeklyNewsGenerated = await runDueWeeklyNews().catch((error) => {
    logger.warn("dispatcher.weekly_news_failed", { error });
    return 0;
  });

  // Ensure a connection-expiry check runs at most once per hour.
  const hourKey = new Date().toISOString().slice(0, 13);
  const owners = await db.user.findMany({ select: { id: true } });
  if (owners.length) {
    // INSERT ... ON CONFLICT DO NOTHING — safe when several dispatchers run concurrently.
    await db.scheduledJob.createMany({
      data: owners.map((owner) => ({
        userId: owner.id,
        type: "CHECK_CONNECTIONS" as const,
        runAt: new Date(),
        idempotencyKey: `check-connections:${owner.id}:${hourKey}`,
      })),
      skipDuplicates: true,
    });
  }

  const jobs = await claimDueJobs(opts.limit ?? 10, workerId);
  let failures = 0;
  // Sequential on purpose: external writes run one at a time.
  for (const job of jobs) {
    try {
      await runJob(job);
      await finishJob(job, null);
    } catch (error) {
      failures += 1;
      logger.warn("dispatcher.job_failed", { jobId: job.id, type: job.type });
      await finishJob(job, error);
    }
  }
  if (Math.random() < 0.05) await pruneRateLimitBuckets();
  return { recovered, scheduledWorkflowsStarted, calendarEventsFired, dailyPostsGenerated, weeklyNewsGenerated, jobsRun: jobs.length, failures };
}

/** Run one specific job (Trigger.dev delayed run). Safe to call more than once. */
export async function runJobById(jobId: string, workerId = "trigger") {
  const [job] = await claimDueJobs(1, workerId, jobId);
  if (!job) return { ran: false };
  try {
    await runJob(job);
    await finishJob(job, null);
    return { ran: true, ok: true };
  } catch (error) {
    await finishJob(job, error);
    return { ran: true, ok: false };
  }
}
