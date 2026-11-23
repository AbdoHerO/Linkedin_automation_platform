import "server-only";

import type { ActorType } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { computeContentHash } from "@/lib/content/hash";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { notify } from "@/services/notifications";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Manual Approval Center (Module 8).
 * An approval is bound to ONE PostVersion and the SHA-256 of its publishable content.
 * Any new version invalidates it (see services/posts.ts). Every decision is written to the
 * append-only AuditLog.
 */

async function recomputeVersionHash(postVersionId: string) {
  const version = await db.postVersion.findUniqueOrThrow({
    where: { id: postVersionId },
    select: { content: true, hashtags: true, postId: true, post: { select: { format: true } } },
  });
  const assets = await db.postAsset.findMany({
    where: { postId: version.postId, deletedAt: null },
    select: { id: true },
  });
  return computeContentHash({
    content: version.content,
    hashtags: version.hashtags,
    format: version.post.format,
    assetIds: assets.map((a) => a.id),
  });
}

export async function requestApproval(
  userId: string,
  postId: string,
  opts: { actor?: ActorType; workflowExecutionId?: string | null; /** caller sends its own notification */ silent?: boolean } = {},
) {
  const actor = opts.actor ?? "USER";
  if (actor !== "USER") {
    await assertPolicyAllows(userId, "REQUEST_APPROVAL", { automated: true });
  }
  const post = await db.post.findFirst({
    where: { id: postId, userId, deletedAt: null },
    select: { id: true, title: true, status: true, currentVersionId: true },
  });
  if (!post) throw notFound("Post");
  if (!post.currentVersionId) throw new AppError("CONFLICT", "Post has no content yet.");
  if (["PUBLISHING", "PUBLISHED", "ARCHIVED"].includes(post.status)) {
    throw new AppError("CONFLICT", `A ${post.status.toLowerCase()} post cannot be sent for approval.`);
  }
  const existing = await db.approval.findFirst({
    where: { postId, postVersionId: post.currentVersionId, status: { in: ["PENDING", "APPROVED"] } },
  });
  if (existing) return existing;

  // Never let placeholder facts ({{your number}}) reach the approval queue.
  const current = await db.postVersion.findUniqueOrThrow({ where: { id: post.currentVersionId }, select: { content: true } });
  const placeholders = current.content.match(/\{\{[^}]{1,60}\}\}/g);
  if (placeholders?.length) {
    throw new AppError("VALIDATION", `Fill in the missing facts first: ${[...new Set(placeholders)].join(", ")}.`);
  }

  const contentHash = await recomputeVersionHash(post.currentVersionId);
  const approval = await db.$transaction(async (tx) => {
    const created = await tx.approval.create({
      data: {
        userId,
        postId,
        postVersionId: post.currentVersionId,
        contentHash,
        requestedBy: actor,
        workflowExecutionId: opts.workflowExecutionId ?? null,
      },
    });
    await tx.post.update({ where: { id: postId }, data: { status: "PENDING_APPROVAL" } });
    await tx.contentCalendarItem.updateMany({ where: { postId }, data: { status: "PENDING_APPROVAL" } });
    await audit(
      { userId, actorType: actor, action: "approval.requested", entityType: "Approval", entityId: created.id, metadata: { postId, postVersionId: post.currentVersionId } },
      tx,
    );
    return created;
  });
  if (actor !== "USER" && !opts.silent) {
    await notify(userId, {
      type: "APPROVAL_REQUIRED",
      title: "Draft ready for your approval",
      body: post.title,
      link: `/content?filter=review#post-${postId}`,
    });
  }
  return approval;
}

export interface DecisionInput {
  note?: string | null;
  /** The version the owner was looking at when deciding (prevents approving unseen content). */
  expectedVersionId: string;
  /**
   * Set by the global Auto Publish switch: the post passed the owner's rules, nobody clicked. Recorded with no
   * decider, the SYSTEM actor and an explicit note, so it is never mistaken for a manual approval.
   */
  auto?: boolean;
}

export async function approve(userId: string, approvalId: string, input: DecisionInput) {
  // Decide inside the transaction, throw AFTER commit so an invalidation is persisted.
  const outcome = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Approval" WHERE id = ${approvalId} FOR UPDATE`;
    const approval = await tx.approval.findFirst({ where: { id: approvalId, userId } });
    if (!approval) throw notFound("Approval");
    if (approval.status !== "PENDING") throw new AppError("CONFLICT", `This approval is already ${approval.status.toLowerCase()}.`);
    if (!approval.postId || !approval.postVersionId) throw new AppError("CONFLICT", "Approval has no post version.");
    await tx.$queryRaw`SELECT id FROM "Post" WHERE id = ${approval.postId} FOR UPDATE`;
    const post = await tx.post.findUniqueOrThrow({ where: { id: approval.postId }, select: { currentVersionId: true, status: true } });

    const hashNow = await recomputeVersionHash(approval.postVersionId);
    const approvalStale = post.currentVersionId !== approval.postVersionId || hashNow !== approval.contentHash;
    if (approvalStale) {
      await tx.approval.update({
        where: { id: approvalId },
        data: { status: "INVALIDATED", invalidatedAt: new Date(), invalidationReason: "Content changed before approval." },
      });
      await audit({ userId, action: "approval.invalidated", entityType: "Approval", entityId: approvalId, metadata: { reason: "stale_on_approve" } }, tx);
      return { kind: "stale" as const };
    }
    // The owner was looking at a different version than the one awaiting approval.
    if (input.expectedVersionId !== approval.postVersionId) return { kind: "unseen" as const };

    const updated = await tx.approval.update({
      where: { id: approvalId },
      data: { status: "APPROVED", decidedAt: new Date(), decidedById: input.auto ? null : userId, decisionNote: input.note ?? null },
    });
    await tx.post.update({ where: { id: approval.postId }, data: { status: "APPROVED" } });
    await tx.contentCalendarItem.updateMany({ where: { postId: approval.postId }, data: { status: "APPROVED" } });
    await audit(
      {
        userId,
        actorType: input.auto ? "SYSTEM" : "USER",
        action: input.auto ? "approval.auto_approved" : "approval.approved",
        entityType: "Approval",
        entityId: approvalId,
        metadata: { postId: approval.postId, postVersionId: approval.postVersionId, contentHash: approval.contentHash },
      },
      tx,
    );
    return { kind: "approved" as const, updated };
  });

  if (outcome.kind === "stale") {
    throw new AppError("CONFLICT", "The content changed since this approval was requested. Review the latest version and request approval again.");
  }
  if (outcome.kind === "unseen") {
    throw new AppError("CONFLICT", "You were viewing a different version. Review the current version before approving.");
  }
  return outcome.updated;
}

export async function reject(userId: string, approvalId: string, input: DecisionInput) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Approval" WHERE id = ${approvalId} FOR UPDATE`;
    const approval = await tx.approval.findFirst({ where: { id: approvalId, userId } });
    if (!approval) throw notFound("Approval");
    if (approval.status !== "PENDING" && approval.status !== "APPROVED") {
      throw new AppError("CONFLICT", `This approval is already ${approval.status.toLowerCase()}.`);
    }
    const updated = await tx.approval.update({
      where: { id: approvalId },
      data: { status: "REJECTED", decidedAt: new Date(), decidedById: userId, decisionNote: input.note ?? null },
    });
    if (approval.postId) {
      await tx.post.update({ where: { id: approval.postId }, data: { status: "REJECTED", scheduledAt: null } });
      await tx.scheduledJob.updateMany({
        where: { postId: approval.postId, type: "PUBLISH_POST", status: "PENDING" },
        data: { status: "CANCELLED", lastError: "Approval rejected." },
      });
      await tx.contentCalendarItem.updateMany({ where: { postId: approval.postId }, data: { status: "DRAFTED" } });
    }
    await audit(
      { userId, action: "approval.rejected", entityType: "Approval", entityId: approvalId, metadata: { postId: approval.postId, note: input.note ?? null } },
      tx,
    );
    return updated;
  });
}

/** "Save as draft": take a pending/approved item out of the queue without rejecting the content. */
export async function withdrawApproval(userId: string, approvalId: string) {
  await db.$transaction(async (tx) => {
    const approval = await tx.approval.findFirst({ where: { id: approvalId, userId } });
    if (!approval) throw notFound("Approval");
    if (approval.status !== "PENDING" && approval.status !== "APPROVED") throw new AppError("CONFLICT", "Nothing to withdraw.");
    await tx.approval.update({
      where: { id: approvalId },
      data: { status: "INVALIDATED", invalidatedAt: new Date(), invalidationReason: "Moved back to drafts by the owner." },
    });
    if (approval.postId) {
      await tx.post.update({ where: { id: approval.postId }, data: { status: "DRAFT", scheduledAt: null } });
      await tx.scheduledJob.updateMany({
        where: { postId: approval.postId, type: "PUBLISH_POST", status: "PENDING" },
        data: { status: "CANCELLED", lastError: "Moved back to drafts." },
      });
      await tx.contentCalendarItem.updateMany({ where: { postId: approval.postId }, data: { status: "DRAFTED" } });
    }
    await audit({ userId, action: "approval.withdrawn", entityType: "Approval", entityId: approvalId }, tx);
  });
}

/**
 * The approval that authorizes publishing the post's CURRENT version, re-verified against a
 * freshly computed content hash. Returns null when no valid approval exists.
 */
export async function getValidApproval(userId: string, postId: string) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null }, select: { currentVersionId: true } });
  if (!post?.currentVersionId) return null;
  const approval = await db.approval.findFirst({
    where: { postId, userId, status: "APPROVED", postVersionId: post.currentVersionId },
    orderBy: { decidedAt: "desc" },
  });
  if (!approval) return null;
  const hashNow = await recomputeVersionHash(post.currentVersionId);
  return hashNow === approval.contentHash ? approval : null;
}

export async function listApprovalQueue(userId: string, status: "PENDING" | "APPROVED" | "REJECTED" | "INVALIDATED" | "ALL" = "PENDING") {
  return db.approval.findMany({
    where: { userId, ...(status === "ALL" ? {} : { status }) },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      post: {
        select: {
          id: true,
          title: true,
          status: true,
          origin: true,
          format: true,
          category: true,
          language: true,
          scheduledAt: true,
          qualityScore: true,
          humanScore: true,
          currentVersionId: true,
          connectedAccount: { select: { displayName: true } },
        },
      },
      postVersion: { select: { id: true, versionNumber: true, content: true, hashtags: true, auditReport: true, detectorReport: true, createdAt: true } },
    },
  });
}
