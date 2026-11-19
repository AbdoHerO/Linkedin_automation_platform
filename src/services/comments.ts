import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ApprovalStatus, CommentType, DraftStatus, PolicyMode } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound, type ErrorCode } from "@/lib/errors";
import { COMMENT_PUBLISH_UNAVAILABLE_MESSAGE, commentContentHash, createComment } from "@/lib/linkedin/comments-api";
import { LinkedInApiError } from "@/lib/linkedin/errors";
import { getAccessToken } from "@/lib/linkedin/token-store";
import { logger } from "@/lib/logger";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getConnectionStatus, type ConnectionStatus } from "@/services/linkedin-connection";
import { evaluatePolicy, getPolicyMode } from "@/services/policies";

/**
 * Comment Assistant (Module 10) persistence and the comment publishing gate.
 *
 * Comments are drafts the owner posts by hand ("Mark as posted manually"). Publishing through the
 * LinkedIn API is possible ONLY when the connected account was granted `w_member_social_feed`
 * (Community Management API — not granted today) AND an APPROVED `PUBLISH_COMMENT` approval is
 * bound to the hash of the exact text, target post and parent comment. Comments are never
 * published automatically and never retried blindly.
 */

type Tx = Prisma.TransactionClient;

export interface DetectorSummaryJson {
  humanScore: number;
  verdict: string;
  weakest: string | null;
  checks: Array<{ name: string; score: number; detail: string; applicable: boolean }>;
  disclaimer?: string;
}

/** One stored comment option (after the deterministic humanizer). */
export interface StoredCommentOption {
  type: CommentType;
  text: string;
  reason: string;
  humanScore: number | null;
  detector: DetectorSummaryJson | null;
  artefactsRemoved: number;
  flags: Array<{ name: string; fix: string }>;
}

export interface NewCommentDraft {
  sourcePostText: string;
  sourcePostUrl?: string | null;
  sourcePostUrn?: string | null;
  sourceAuthorName?: string | null;
  sourceAuthorRole?: string | null;
  analysis: Prisma.InputJsonValue;
  options: StoredCommentOption[];
  selectedIndex?: number | null;
  selectedText?: string | null;
  commentType?: CommentType | null;
  isFollowUp?: boolean;
  parentId?: string | null;
  humanScore?: number | null;
  aiMetadata?: Prisma.InputJsonValue | null;
}

export const MAX_FOLLOW_UPS_PER_THREAD = 2;
const EDITABLE: DraftStatus[] = ["DRAFT", "APPROVED"];
const COMMENT_PUBLISH_DAILY_LIMIT = 20;

export async function createCommentDrafts(userId: string, drafts: NewCommentDraft[], meta: { action: string; batchId?: string | null }) {
  if (!drafts.length) return [];
  return db.$transaction(async (tx) => {
    const created = [];
    for (const d of drafts) {
      const row = await tx.commentDraft.create({
        data: {
          userId,
          sourcePostText: d.sourcePostText,
          sourcePostUrl: d.sourcePostUrl ?? null,
          sourcePostUrn: d.sourcePostUrn ?? null,
          sourceAuthorName: d.sourceAuthorName?.trim() || null,
          sourceAuthorRole: d.sourceAuthorRole?.trim() || null,
          analysis: d.analysis,
          options: d.options as unknown as Prisma.InputJsonValue,
          selectedIndex: d.selectedIndex ?? null,
          selectedText: d.selectedText ?? null,
          commentType: d.commentType ?? null,
          isFollowUp: d.isFollowUp ?? false,
          parentId: d.parentId ?? null,
          humanScore: d.humanScore ?? null,
          aiMetadata: d.aiMetadata ?? undefined,
        },
      });
      created.push(row);
    }
    await audit(
      {
        userId,
        action: meta.action,
        entityType: "CommentDraft",
        entityId: created.length === 1 ? created[0].id : null,
        metadata: { count: created.length, batchId: meta.batchId ?? null, ids: created.map((c) => c.id) },
      },
      tx,
    );
    return created;
  });
}

async function findOwned(userId: string, id: string) {
  const draft = await db.commentDraft.findFirst({ where: { id, userId, deletedAt: null } });
  if (!draft) throw notFound("Comment draft");
  return draft;
}

export function readOptions(value: Prisma.JsonValue | null | undefined): StoredCommentOption[] {
  return Array.isArray(value) ? (value as unknown as StoredCommentOption[]) : [];
}

export async function getCommentDraft(userId: string, id: string) {
  const draft = await db.commentDraft.findFirst({
    where: { id, userId, deletedAt: null },
    include: { parent: true },
  });
  if (!draft) throw notFound("Comment draft");
  return draft;
}

const activeApprovals = {
  where: { status: { in: ["PENDING", "APPROVED"] } },
  orderBy: { createdAt: "desc" },
  take: 1,
} satisfies Prisma.CommentDraft$approvalsArgs;

/** A top-level draft with its follow-up thread (max two levels) and its active approval. */
const threadInclude = {
  approvals: activeApprovals,
  followUps: {
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    include: {
      approvals: activeApprovals,
      followUps: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { approvals: activeApprovals } },
    },
  },
} satisfies Prisma.CommentDraftInclude;

export async function listCommentDrafts(userId: string, opts: { take?: number; excludeIds?: string[] } = {}) {
  return db.commentDraft.findMany({
    where: { userId, deletedAt: null, isFollowUp: false, ...(opts.excludeIds?.length ? { id: { notIn: opts.excludeIds } } : {}) },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 40,
    include: threadInclude,
  });
}

/** One top-level draft with its follow-up thread (for the "latest draft" view). */
export async function getCommentThread(userId: string, id: string) {
  return db.commentDraft.findFirst({
    where: { id, userId, deletedAt: null, isFollowUp: false },
    include: threadInclude,
  });
}

/** The drafts of one batch-mode engagement round, in post order. */
export async function listCommentBatch(userId: string, batchId: string) {
  const rows = await db.commentDraft.findMany({
    where: { userId, deletedAt: null, isFollowUp: false, analysis: { path: ["batchId"], equals: batchId } },
    orderBy: { createdAt: "asc" },
    include: threadInclude,
  });
  return rows.sort(
    (a, b) => ((a.analysis as { postNumber?: number } | null)?.postNumber ?? 0) - ((b.analysis as { postNumber?: number } | null)?.postNumber ?? 0),
  );
}

/** Number of owner follow-ups above (and including) this draft in its thread: root = 0. */
export async function followUpDepth(userId: string, id: string): Promise<number> {
  let depth = 0;
  let current = await db.commentDraft.findFirst({ where: { id, userId }, select: { isFollowUp: true, parentId: true } });
  while (current?.isFollowUp && current.parentId && depth < 10) {
    depth += 1;
    current = await db.commentDraft.findFirst({ where: { id: current.parentId, userId }, select: { isFollowUp: true, parentId: true } });
  }
  return depth;
}

/** The thread's top-level comment URN (parentComment for API replies: LinkedIn flattens to two levels). */
async function rootPublishedCommentUrn(client: Tx | typeof db, userId: string, draft: { isFollowUp: boolean; parentId: string | null }) {
  if (!draft.isFollowUp) return null;
  let parentId = draft.parentId;
  for (let i = 0; i < 10 && parentId; i++) {
    const parent = await client.commentDraft.findFirst({
      where: { id: parentId, userId },
      select: { isFollowUp: true, parentId: true, publishedCommentUrn: true },
    });
    if (!parent) return null;
    if (!parent.isFollowUp) return parent.publishedCommentUrn;
    parentId = parent.parentId;
  }
  return null;
}

async function invalidateCommentApprovals(tx: Tx, userId: string, draftId: string, reason: string) {
  const stale = await tx.approval.findMany({
    where: { userId, commentDraftId: draftId, status: { in: ["PENDING", "APPROVED"] } },
    select: { id: true, status: true },
  });
  if (!stale.length) return 0;
  await tx.approval.updateMany({
    where: { id: { in: stale.map((a) => a.id) } },
    data: { status: "INVALIDATED", invalidatedAt: new Date(), invalidationReason: reason },
  });
  for (const a of stale) {
    await audit({ userId, action: "approval.invalidated", entityType: "Approval", entityId: a.id, metadata: { previous: a.status, reason, commentDraftId: draftId } }, tx);
  }
  return stale.length;
}

export async function selectCommentOption(userId: string, id: string, index: number) {
  const draft = await findOwned(userId, id);
  if (!EDITABLE.includes(draft.status)) throw new AppError("CONFLICT", `A ${draft.status.toLowerCase().replace("_", " ")} comment cannot be changed.`);
  const options = readOptions(draft.options);
  const option = options[index];
  if (!option) throw new AppError("VALIDATION", "That option does not exist.");
  return db.$transaction(async (tx) => {
    const changed = draft.selectedText !== option.text;
    if (changed) await invalidateCommentApprovals(tx, userId, id, "A different comment option was selected.");
    const updated = await tx.commentDraft.update({
      where: { id },
      data: {
        selectedIndex: index,
        selectedText: option.text,
        commentType: option.type,
        humanScore: option.humanScore === null ? null : Math.round(option.humanScore),
        status: changed ? "DRAFT" : draft.status,
      },
    });
    await audit({ userId, action: "comment.option_selected", entityType: "CommentDraft", entityId: id, metadata: { index, type: option.type } }, tx);
    return updated;
  });
}

/** Save the owner's edited text (the selected comment). Any approval of the previous text is invalidated. */
export async function saveCommentEdit(userId: string, id: string, text: string, humanScore: number | null) {
  const value = text.replace(/\r\n?/g, "\n").trim();
  if (!value) throw new AppError("VALIDATION", "The comment cannot be empty.");
  if (value.length > 1250) throw new AppError("VALIDATION", `LinkedIn comments are limited to 1,250 characters (currently ${value.length.toLocaleString()}).`);
  const draft = await findOwned(userId, id);
  if (!EDITABLE.includes(draft.status)) throw new AppError("CONFLICT", "Posted or discarded comments cannot be edited.");
  if (draft.selectedText === value) return draft;
  return db.$transaction(async (tx) => {
    await invalidateCommentApprovals(tx, userId, id, "The comment text was edited.");
    const updated = await tx.commentDraft.update({
      where: { id },
      data: { selectedText: value, humanScore: humanScore === null ? null : Math.round(humanScore), status: "DRAFT" },
    });
    await audit({ userId, action: "comment.edited", entityType: "CommentDraft", entityId: id, metadata: { characters: value.length } }, tx);
    return updated;
  });
}

export async function markCommentPostedManually(userId: string, id: string) {
  const draft = await findOwned(userId, id);
  if (!EDITABLE.includes(draft.status)) throw new AppError("CONFLICT", `This comment is already ${draft.status.toLowerCase().replace("_", " ")}.`);
  if (!draft.selectedText?.trim()) throw new AppError("VALIDATION", "Choose the option you posted first.");
  return db.$transaction(async (tx) => {
    await invalidateCommentApprovals(tx, userId, id, "Posted manually by the owner.");
    const updated = await tx.commentDraft.update({ where: { id }, data: { status: "POSTED_MANUALLY" } });
    await audit({ userId, action: "comment.posted_manually", entityType: "CommentDraft", entityId: id, metadata: { type: draft.commentType } }, tx);
    return updated;
  });
}

export async function discardCommentDraft(userId: string, id: string) {
  const draft = await findOwned(userId, id);
  if (!EDITABLE.includes(draft.status)) throw new AppError("CONFLICT", "Only drafts can be discarded.");
  return db.$transaction(async (tx) => {
    await invalidateCommentApprovals(tx, userId, id, "Comment discarded.");
    const updated = await tx.commentDraft.update({ where: { id }, data: { status: "DISCARDED" } });
    await audit({ userId, action: "comment.discarded", entityType: "CommentDraft", entityId: id }, tx);
    return updated;
  });
}

// ---------------------------------------------------------------------------------------------
// "Who you already commented on this week" (li-comment batch mode note)
// ---------------------------------------------------------------------------------------------

export function authorKey(name: string | null | undefined): string {
  return (name ?? "")
    .normalize("NFKC")
    .replace(/^@+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export interface CommentedAuthor {
  key: string;
  name: string;
  /** Comment drafts on this author's posts in the window (not discarded, follow-ups excluded). */
  total: number;
  /** Of those, marked posted manually or published. */
  posted: number;
  lastAt: Date;
}

export const COMMENT_HISTORY_DAYS = 7;

/** Authors the owner commented on (or drafted for) in the last 7 days, most frequent first. */
export async function listCommentedAuthors(userId: string, opts: { days?: number; now?: Date } = {}): Promise<CommentedAuthor[]> {
  const now = opts.now ?? new Date();
  const since = new Date(now.getTime() - (opts.days ?? COMMENT_HISTORY_DAYS) * 86_400_000);
  const rows = await db.commentDraft.findMany({
    where: { userId, deletedAt: null, isFollowUp: false, createdAt: { gte: since }, status: { not: "DISCARDED" }, sourceAuthorName: { not: null } },
    select: { sourceAuthorName: true, status: true, createdAt: true },
  });
  const map = new Map<string, CommentedAuthor>();
  for (const r of rows) {
    const key = authorKey(r.sourceAuthorName);
    if (!key) continue;
    const entry = map.get(key) ?? { key, name: r.sourceAuthorName!.trim(), total: 0, posted: 0, lastAt: r.createdAt };
    entry.total += 1;
    if (r.status === "POSTED_MANUALLY" || r.status === "PUBLISHED") entry.posted += 1;
    if (r.createdAt > entry.lastAt) entry.lastAt = r.createdAt;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || b.lastAt.getTime() - a.lastAt.getTime());
}

// ---------------------------------------------------------------------------------------------
// API publishing gate (w_member_social_feed + approval bound to the content hash)
// ---------------------------------------------------------------------------------------------

export interface CommentPublishGateInput {
  policyMode: PolicyMode;
  connection: Pick<ConnectionStatus, "connected" | "canPublishComments" | "ownershipConfirmed" | "memberUrn">;
  draft: { status: DraftStatus; selectedText: string | null; sourcePostUrn: string | null; isFollowUp: boolean };
  parentCommentUrn: string | null;
  currentHash: string | null;
  approval: { status: ApprovalStatus; contentHash: string } | null;
}

export type CommentPublishGate = { ok: true } | { ok: false; code: ErrorCode; message: string };

/** Pure decision: may this comment be published through the LinkedIn API right now? */
export function evaluateCommentPublish(input: CommentPublishGateInput): CommentPublishGate {
  if (!input.connection.canPublishComments) return { ok: false, code: "PERMISSION_RESTRICTED", message: COMMENT_PUBLISH_UNAVAILABLE_MESSAGE };
  const policyReason = evaluatePolicy("PUBLISH_COMMENT", input.policyMode, { automated: false });
  if (policyReason) return { ok: false, code: "POLICY_BLOCKED", message: policyReason };
  if (!input.connection.connected) {
    return { ok: false, code: "PERMISSION_RESTRICTED", message: "LinkedIn is not connected or the authorization expired. Reconnect in Integrations." };
  }
  if (!input.connection.ownershipConfirmed || !input.connection.memberUrn) {
    return { ok: false, code: "PERMISSION_RESTRICTED", message: "Confirm this is your personal LinkedIn profile before publishing." };
  }
  if (input.draft.status === "PUBLISHED" || input.draft.status === "POSTED_MANUALLY") return { ok: false, code: "CONFLICT", message: "This comment was already posted." };
  if (input.draft.status === "DISCARDED") return { ok: false, code: "CONFLICT", message: "This comment was discarded." };
  if (!input.draft.selectedText?.trim()) return { ok: false, code: "VALIDATION", message: "Choose the option to publish first." };
  if (!input.draft.sourcePostUrn) {
    return { ok: false, code: "VALIDATION", message: "Add the LinkedIn post URL so the comment can target the post (activity, share or ugcPost URN)." };
  }
  if (input.draft.isFollowUp && !input.parentCommentUrn) {
    return { ok: false, code: "VALIDATION", message: "API replies need the parent comment to have been published through the API. Post this follow-up yourself." };
  }
  if (!input.approval || input.approval.status !== "APPROVED") {
    return { ok: false, code: "APPROVAL_REQUIRED", message: "Approve this exact comment before publishing it." };
  }
  if (!input.currentHash || input.approval.contentHash !== input.currentHash) {
    return { ok: false, code: "APPROVAL_REQUIRED", message: "The comment changed after it was approved. Approve the current text." };
  }
  return { ok: true };
}

export interface CommentPublishingStatus {
  available: boolean;
  canPublishComments: boolean;
  connected: boolean;
  message: string | null;
}

export async function getCommentPublishingStatus(userId: string): Promise<CommentPublishingStatus> {
  const connection = await getConnectionStatus(userId);
  if (!connection.canPublishComments) {
    return { available: false, canPublishComments: false, connected: connection.connected, message: COMMENT_PUBLISH_UNAVAILABLE_MESSAGE };
  }
  const ready = connection.connected && connection.ownershipConfirmed;
  return {
    available: ready,
    canPublishComments: true,
    connected: connection.connected,
    message: ready ? null : "The comment permission is granted, but LinkedIn is disconnected, expired or not confirmed as your profile.",
  };
}

async function hashFor(client: Tx | typeof db, userId: string, draft: { selectedText: string | null; sourcePostUrn: string | null; isFollowUp: boolean; parentId: string | null }) {
  const parentCommentUrn = await rootPublishedCommentUrn(client, userId, draft);
  const hash = draft.selectedText ? commentContentHash({ text: draft.selectedText, postUrn: draft.sourcePostUrn, parentCommentUrn }) : null;
  return { hash, parentCommentUrn };
}

/** Owner asks to publish the selected text through the API (only possible with w_member_social_feed). */
export async function requestCommentApproval(userId: string, id: string) {
  const draft = await findOwned(userId, id);
  if (!EDITABLE.includes(draft.status)) throw new AppError("CONFLICT", "Only drafts can be sent for approval.");
  const connection = await getConnectionStatus(userId);
  if (!connection.canPublishComments) throw new AppError("PERMISSION_RESTRICTED", COMMENT_PUBLISH_UNAVAILABLE_MESSAGE);
  if (!draft.selectedText?.trim()) throw new AppError("VALIDATION", "Choose the option you want to publish first.");
  if (!draft.sourcePostUrn) throw new AppError("VALIDATION", "Add the LinkedIn post URL so the comment can target the post.");
  const { hash } = await hashFor(db, userId, draft);
  const existing = await db.approval.findFirst({
    where: { userId, commentDraftId: id, action: "PUBLISH_COMMENT", status: { in: ["PENDING", "APPROVED"] }, contentHash: hash! },
  });
  if (existing) return existing;
  return db.$transaction(async (tx) => {
    await invalidateCommentApprovals(tx, userId, id, "Superseded by a new approval request.");
    const approval = await tx.approval.create({
      data: { userId, action: "PUBLISH_COMMENT", commentDraftId: id, contentHash: hash!, requestedBy: "USER" },
    });
    await audit({ userId, action: "approval.requested", entityType: "Approval", entityId: approval.id, metadata: { commentDraftId: id, kind: "comment" } }, tx);
    return approval;
  });
}

/**
 * The owner approves the exact text they are looking at (`expectedText`). Stale approvals are
 * invalidated (persisted) and then reported, mirroring services/approvals.ts.
 */
export async function approveCommentPublication(userId: string, approvalId: string, expectedText: string) {
  const outcome = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Approval" WHERE id = ${approvalId} FOR UPDATE`;
    const approval = await tx.approval.findFirst({ where: { id: approvalId, userId, action: "PUBLISH_COMMENT" } });
    if (!approval?.commentDraftId) throw notFound("Approval");
    if (approval.status !== "PENDING") throw new AppError("CONFLICT", `This approval is already ${approval.status.toLowerCase()}.`);
    const draft = await tx.commentDraft.findFirst({ where: { id: approval.commentDraftId, userId, deletedAt: null } });
    if (!draft) throw notFound("Comment draft");
    const { hash, parentCommentUrn } = await hashFor(tx, userId, draft);
    if (!hash || hash !== approval.contentHash || !EDITABLE.includes(draft.status)) {
      await tx.approval.update({
        where: { id: approvalId },
        data: { status: "INVALIDATED", invalidatedAt: new Date(), invalidationReason: "Comment changed before approval." },
      });
      await audit({ userId, action: "approval.invalidated", entityType: "Approval", entityId: approvalId, metadata: { reason: "stale_on_approve", commentDraftId: draft.id } }, tx);
      return { kind: "stale" as const };
    }
    if (commentContentHash({ text: expectedText, postUrn: draft.sourcePostUrn, parentCommentUrn }) !== hash) return { kind: "unseen" as const };
    const updated = await tx.approval.update({
      where: { id: approvalId },
      data: { status: "APPROVED", decidedAt: new Date(), decidedById: userId },
    });
    await tx.commentDraft.update({ where: { id: draft.id }, data: { status: "APPROVED" } });
    await audit(
      { userId, action: "approval.approved", entityType: "Approval", entityId: approvalId, metadata: { commentDraftId: draft.id, contentHash: hash, kind: "comment" } },
      tx,
    );
    return { kind: "approved" as const, updated };
  });
  if (outcome.kind === "stale") throw new AppError("CONFLICT", "The comment changed since approval was requested. Review the current text and request approval again.");
  if (outcome.kind === "unseen") throw new AppError("CONFLICT", "You were looking at a different text. Reload and approve the current comment.");
  return outcome.updated;
}

/**
 * Publish an approved comment through POST /rest/socialActions/{urn}/comments.
 * Runs ONLY when canPublishComments is true and an APPROVED PUBLISH_COMMENT approval matches the
 * current content hash. A failed or ambiguous write is never retried automatically.
 */
export async function publishCommentViaApi(userId: string, id: string, opts: { confirmed: boolean }) {
  if (!opts.confirmed) throw new AppError("VALIDATION", "Publishing a comment requires explicit confirmation.");
  const draft = await findOwned(userId, id);
  const [policyMode, connection, { hash, parentCommentUrn }] = await Promise.all([
    getPolicyMode(userId, "PUBLISH_COMMENT"),
    getConnectionStatus(userId),
    hashFor(db, userId, draft),
  ]);
  const approval = await db.approval.findFirst({
    where: { userId, commentDraftId: id, action: "PUBLISH_COMMENT", status: "APPROVED" },
    orderBy: { decidedAt: "desc" },
  });
  const gate = evaluateCommentPublish({
    policyMode,
    connection,
    draft,
    parentCommentUrn,
    currentHash: hash,
    approval: approval ? { status: approval.status, contentHash: approval.contentHash } : null,
  });
  if (!gate.ok) throw new AppError(gate.code, gate.message);

  await enforceRateLimit(`comment-publish:${userId}`, COMMENT_PUBLISH_DAILY_LIMIT, 24 * 60 * 60, "comment publications today");
  // Claim atomically so two clicks cannot publish the same comment twice.
  const claimed = await db.commentDraft.updateMany({
    where: { id, userId, status: "APPROVED", publishedCommentUrn: null },
    data: { status: "PUBLISHED" },
  });
  if (claimed.count !== 1) throw new AppError("CONFLICT", "This comment is already being published or is no longer approved.");
  await audit({ userId, action: "comment.publish_started", entityType: "CommentDraft", entityId: id, metadata: { approvalId: approval!.id } });

  try {
    const token = await getAccessToken(connection.accountId!);
    const result = await createComment({
      token,
      actorUrn: connection.memberUrn!,
      postUrn: draft.sourcePostUrn!,
      text: draft.selectedText!,
      parentCommentUrn,
    });
    await db.commentDraft.update({ where: { id }, data: { publishedCommentUrn: result.urn } });
    await audit({
      userId,
      action: "comment.published",
      entityType: "CommentDraft",
      entityId: id,
      metadata: { approvalId: approval!.id, urn: result.urn, status: result.status, postUrn: draft.sourcePostUrn },
    });
    return { urn: result.urn };
  } catch (error) {
    const ambiguous = error instanceof LinkedInApiError ? error.ambiguous : !(error instanceof AppError);
    await db.$transaction(async (tx) => {
      await tx.commentDraft.update({ where: { id }, data: { status: ambiguous ? "DRAFT" : "APPROVED" } });
      if (ambiguous) {
        await tx.approval.update({
          where: { id: approval!.id },
          data: { status: "INVALIDATED", invalidatedAt: new Date(), invalidationReason: "Publishing outcome unknown; verify on LinkedIn before approving again." },
        });
      }
      await audit(
        {
          userId,
          action: ambiguous ? "comment.publish_outcome_unknown" : "comment.publish_failed",
          entityType: "CommentDraft",
          entityId: id,
          metadata: { code: error instanceof LinkedInApiError ? error.kind : error instanceof AppError ? error.code : "UNEXPECTED" },
        },
        tx,
      );
    });
    logger.warn("comment.publish_failed", { commentDraftId: id, ambiguous });
    if (error instanceof AppError) throw error;
    const base = error instanceof LinkedInApiError ? error.message : "Unexpected error while publishing the comment.";
    throw new AppError(
      error instanceof LinkedInApiError && error.kind === "RATE_LIMITED" ? "RATE_LIMITED" : "PROVIDER_ERROR",
      ambiguous ? `${base} The outcome is unknown: check the post on LinkedIn. If the comment is there, mark it as posted manually; otherwise approve it again.` : base,
    );
  }
}
