import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { JobType } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { triggerScheduledJob } from "@/lib/jobs/trigger-client";
import { getValidApproval } from "@/services/approvals";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { assertPolicyAllows } from "@/services/policies";

export interface EnqueueInput {
  userId: string;
  type: JobType;
  runAt: Date;
  idempotencyKey: string;
  payload?: Prisma.InputJsonValue;
  postId?: string | null;
  workflowId?: string | null;
  maxAttempts?: number;
}

/** Idempotent enqueue: the same key never creates a second job (duplicate prevention). */
export async function enqueueJob(input: EnqueueInput) {
  const existing = await db.scheduledJob.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) {
    if (existing.status === "PENDING" && existing.runAt.getTime() !== input.runAt.getTime()) {
      return db.scheduledJob.update({ where: { id: existing.id }, data: { runAt: input.runAt } });
    }
    if (existing.status === "CANCELLED") {
      const revived = await db.scheduledJob.update({
        where: { id: existing.id },
        data: { status: "PENDING", runAt: input.runAt, attempts: 0, lastError: null, payload: input.payload },
      });
      await dispatchToTrigger(revived.id, revived.runAt, `${revived.idempotencyKey}:r${Date.now()}`);
      return revived;
    }
    return existing;
  }
  try {
    const job = await db.scheduledJob.create({
      data: {
        userId: input.userId,
        type: input.type,
        runAt: input.runAt,
        idempotencyKey: input.idempotencyKey,
        payload: input.payload,
        postId: input.postId ?? null,
        workflowId: input.workflowId ?? null,
        maxAttempts: input.maxAttempts ?? 3,
      },
    });
    await dispatchToTrigger(job.id, job.runAt, job.idempotencyKey);
    return job;
  } catch (error) {
    // Unique violation from a concurrent enqueue with the same key -> return the winner.
    const winner = await db.scheduledJob.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (winner) return winner;
    throw error;
  }
}

async function dispatchToTrigger(jobId: string, runAt: Date, key: string) {
  const runId = await triggerScheduledJob(jobId, runAt, key);
  if (runId) await db.scheduledJob.update({ where: { id: jobId }, data: { externalRunId: runId } });
}

/**
 * Schedule an APPROVED post. Owner scheduling counts as explicit authorization for that exact
 * version and time. Workflow scheduling additionally requires PUBLISH_POST = AUTOMATIC and the
 * workflow's allowAutoPublish flag (checked again at execution time).
 */
export async function schedulePost(
  userId: string,
  postId: string,
  runAt: Date,
  opts: { scheduledBy: "USER" | "WORKFLOW" | "AUTO_PUBLISH"; workflowId?: string | null; workflowAllowsAutoPublish?: boolean },
) {
  if (runAt.getTime() < Date.now() - 60_000) throw new AppError("VALIDATION", "Choose a time in the future.");
  if (opts.scheduledBy === "AUTO_PUBLISH") {
    // The global Auto Publish switch stands in for a workflow's own opt-in; the PUBLISH_POST policy still applies.
    await assertPolicyAllows(userId, "PUBLISH_POST", { automated: true, workflowAllowsAutoPublish: await autoPublishOn(userId) });
  } else if (opts.scheduledBy === "WORKFLOW") {
    await assertPolicyAllows(userId, "PUBLISH_POST", { automated: true, workflowAllowsAutoPublish: opts.workflowAllowsAutoPublish });
  } else {
    await assertPolicyAllows(userId, "PUBLISH_POST", { automated: false });
  }
  const approval = await getValidApproval(userId, postId);
  if (!approval) throw new AppError("APPROVAL_REQUIRED", "Only approved posts can be scheduled. Approve the current version first.");
  const connection = await getConnectionStatus(userId);
  if (!connection.canPublish) {
    throw new AppError("PERMISSION_RESTRICTED", `LinkedIn publishing is not available: ${connection.issues.join(" ") || "connect LinkedIn first."}`);
  }
  const key = `publish-job:${postId}:${approval.postVersionId}:${approval.id}`;
  const job = await enqueueJob({
    userId,
    type: "PUBLISH_POST",
    runAt,
    idempotencyKey: key,
    payload: { postId, approvalId: approval.id, postVersionId: approval.postVersionId, scheduledBy: opts.scheduledBy, workflowId: opts.workflowId ?? null },
    postId,
    workflowId: opts.workflowId ?? null,
    maxAttempts: 3,
  });
  await db.post.update({ where: { id: postId }, data: { status: "SCHEDULED", scheduledAt: runAt } });
  await db.contentCalendarItem.updateMany({ where: { postId }, data: { status: "SCHEDULED" } });
  await audit({
    userId,
    actorType: opts.scheduledBy === "USER" ? "USER" : opts.scheduledBy === "AUTO_PUBLISH" ? "SYSTEM" : "WORKFLOW",
    action: "schedule.created",
    entityType: "Post",
    entityId: postId,
    metadata: { runAt: runAt.toISOString(), jobId: job.id, approvalId: approval.id },
  });
  return job;
}

/** The owner's global Auto Publish switch (Content page). */
export async function autoPublishOn(userId: string): Promise<boolean> {
  const s = await db.userSettings.findUnique({ where: { userId }, select: { autoPublish: true } });
  return Boolean(s?.autoPublish);
}

export async function cancelScheduledPost(userId: string, postId: string) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null } });
  if (!post) throw notFound("Post");
  const result = await db.scheduledJob.updateMany({
    where: { postId, userId, type: "PUBLISH_POST", status: "PENDING" },
    data: { status: "CANCELLED", lastError: "Cancelled by owner." },
  });
  if (post.status === "SCHEDULED") {
    await db.post.update({ where: { id: postId }, data: { status: "APPROVED", scheduledAt: null } });
    await db.contentCalendarItem.updateMany({ where: { postId }, data: { status: "APPROVED" } });
  }
  await audit({ userId, action: "schedule.cancelled", entityType: "Post", entityId: postId, metadata: { jobs: result.count } });
  return result.count;
}

export async function listUpcomingJobs(userId: string, take = 20) {
  return db.scheduledJob.findMany({
    where: { userId, status: { in: ["PENDING", "RUNNING"] } },
    orderBy: { runAt: "asc" },
    take,
    include: { post: { select: { id: true, title: true } } },
  });
}

export function backoffMs(attempt: number): number {
  return Math.min(60, 2 ** attempt) * 60_000;
}
