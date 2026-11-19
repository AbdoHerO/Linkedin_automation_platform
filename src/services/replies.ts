import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { DraftStatus, ReplyBucket } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import type { DetectorSummaryJson } from "@/services/comments";
import { createLead } from "@/services/leads";

/**
 * Reply Handler (Module 11) persistence. One triage run = one `batchId`; every comment gets a
 * ReplyDraft row (NOISE included, so the counts and the "why skipped" stay visible).
 * Replies are pasted by the owner ("Mark as replied manually"); nothing is posted for them.
 */

export interface StoredReplySuggestion {
  text: string;
  angle: string;
  humanScore: number | null;
  detector: DetectorSummaryJson | null;
}

export interface ReplyBatchMeta {
  threadSummary: string;
  followUpSuggestions: string[];
  notes: string[];
  counts: Record<ReplyBucket, number>;
  total: number;
  language: string;
  postExcerpt: string;
}

export interface NewReplyDraft {
  commenterName: string;
  commenterRole: string | null;
  commentText: string;
  bucket: ReplyBucket;
  priority: number;
  suggestions: StoredReplySuggestion[];
  followUpSuggestion: string | null;
  aiMetadata: Prisma.InputJsonValue;
}

const EDITABLE: DraftStatus[] = ["DRAFT", "APPROVED"];

/** "VP Sales at Acme" → { jobTitle: "VP Sales", company: "Acme" } (best effort, for lead creation). */
export function splitRoleCompany(role: string | null | undefined): { jobTitle: string | null; company: string | null } {
  const value = (role ?? "").trim();
  if (!value) return { jobTitle: null, company: null };
  const m = value.match(/^(.+?)\s+(?:at|@|chez)\s+(.+)$/i);
  if (m) return { jobTitle: m[1].trim().slice(0, 200), company: m[2].trim().slice(0, 200) };
  return { jobTitle: value.slice(0, 200), company: null };
}

export function nameKey(name: string | null | undefined): string {
  return (name ?? "").normalize("NFKC").replace(/^@+/, "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Commenters who already appear in earlier reply batches (li-reply "keep: relationship"). */
export async function returningCommenters(userId: string, names: string[]): Promise<Set<string>> {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (!unique.length) return new Set();
  const rows = await db.replyDraft.findMany({
    where: { userId, OR: unique.map((n) => ({ commenterName: { equals: n, mode: "insensitive" as const } })) },
    select: { commenterName: true },
    distinct: ["commenterName"],
  });
  return new Set(rows.map((r) => nameKey(r.commenterName)));
}

/** The owner's own post (ownership-checked) to use as the thread's context. */
export async function getOwnerPostForReplies(userId: string, postId: string) {
  const post = await db.post.findFirst({
    where: { id: postId, userId, deletedAt: null },
    select: { id: true, title: true, language: true, linkedinPostUrl: true, currentVersion: { select: { content: true } } },
  });
  if (!post) throw notFound("Post");
  return post;
}

export async function listPostsForReplies(userId: string) {
  return db.post.findMany({
    where: { userId, deletedAt: null, currentVersionId: { not: null } },
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
    take: 50,
    select: { id: true, title: true, status: true, language: true, linkedinPostUrl: true },
  });
}

export async function createReplyBatch(
  userId: string,
  input: { batchId: string; postId: string | null; threadUrl: string | null; drafts: NewReplyDraft[] },
) {
  if (!input.drafts.length) throw new AppError("VALIDATION", "Add at least one comment.");
  return db.$transaction(async (tx) => {
    if (input.postId) {
      const post = await tx.post.findFirst({ where: { id: input.postId, userId, deletedAt: null }, select: { id: true } });
      if (!post) throw notFound("Post");
    }
    await tx.replyDraft.createMany({
      data: input.drafts.map((d) => ({
        userId,
        batchId: input.batchId,
        postId: input.postId,
        threadUrl: input.threadUrl,
        commenterName: d.commenterName.slice(0, 120),
        commenterRole: d.commenterRole?.slice(0, 200) ?? null,
        commentText: d.commentText,
        bucket: d.bucket,
        priority: d.priority,
        suggestions: d.suggestions as unknown as Prisma.InputJsonValue,
        followUpSuggestion: d.followUpSuggestion,
        aiMetadata: d.aiMetadata,
      })),
    });
    const counts = input.drafts.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.bucket]: (acc[d.bucket] ?? 0) + 1 }), {});
    await audit(
      { userId, action: "reply.batch_triaged", entityType: "ReplyDraft", entityId: input.batchId, metadata: { batchId: input.batchId, total: input.drafts.length, counts, postId: input.postId } },
      tx,
    );
    return { batchId: input.batchId, total: input.drafts.length };
  });
}

export async function getReplyBatch(userId: string, batchId: string) {
  const rows = await db.replyDraft.findMany({
    where: { userId, batchId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    include: { post: { select: { id: true, title: true, linkedinPostUrl: true } }, lead: { select: { id: true, fullName: true } } },
  });
  if (!rows.length) throw notFound("Reply batch");
  return rows;
}

export function readReplyBatchMeta(aiMetadata: Prisma.JsonValue | null): ReplyBatchMeta | null {
  const meta = aiMetadata as { batch?: ReplyBatchMeta } | null;
  return meta?.batch ?? null;
}

export async function listReplyBatches(userId: string, take = 20) {
  const groups = await db.replyDraft.groupBy({
    by: ["batchId"],
    where: { userId },
    _count: { _all: true },
    _max: { createdAt: true },
    orderBy: { _max: { createdAt: "desc" } },
    take,
  });
  if (!groups.length) return [];
  const ids = groups.map((g) => g.batchId);
  const [bucketCounts, firsts, replied] = await Promise.all([
    db.replyDraft.groupBy({ by: ["batchId", "bucket"], where: { userId, batchId: { in: ids } }, _count: { _all: true } }),
    db.replyDraft.findMany({
      where: { userId, batchId: { in: ids } },
      distinct: ["batchId"],
      orderBy: { createdAt: "asc" },
      select: { batchId: true, threadUrl: true, aiMetadata: true, post: { select: { id: true, title: true } } },
    }),
    db.replyDraft.groupBy({ by: ["batchId"], where: { userId, batchId: { in: ids }, status: "POSTED_MANUALLY" }, _count: { _all: true } }),
  ]);
  return groups.map((g) => {
    const first = firsts.find((f) => f.batchId === g.batchId);
    const counts = Object.fromEntries(bucketCounts.filter((b) => b.batchId === g.batchId).map((b) => [b.bucket, b._count._all])) as Partial<Record<ReplyBucket, number>>;
    return {
      batchId: g.batchId,
      total: g._count._all,
      createdAt: g._max.createdAt!,
      counts,
      replied: replied.find((r) => r.batchId === g.batchId)?._count._all ?? 0,
      postTitle: first?.post?.title ?? null,
      postExcerpt: readReplyBatchMeta(first?.aiMetadata ?? null)?.postExcerpt ?? null,
      threadUrl: first?.threadUrl ?? null,
    };
  });
}

async function findOwned(userId: string, id: string) {
  const row = await db.replyDraft.findFirst({ where: { id, userId } });
  if (!row) throw notFound("Reply draft");
  return row;
}

export function readSuggestions(value: Prisma.JsonValue | null | undefined): StoredReplySuggestion[] {
  return Array.isArray(value) ? (value as unknown as StoredReplySuggestion[]) : [];
}

export async function selectReplySuggestion(userId: string, id: string, index: number) {
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", "This reply is already handled.");
  const suggestion = readSuggestions(row.suggestions)[index];
  if (!suggestion) throw new AppError("VALIDATION", "That suggestion does not exist.");
  await db.replyDraft.update({ where: { id }, data: { selectedText: suggestion.text } });
  await audit({ userId, action: "reply.selected", entityType: "ReplyDraft", entityId: id, metadata: { index } });
}

export async function saveReplyEdit(userId: string, id: string, text: string) {
  const value = text.replace(/\r\n?/g, "\n").trim();
  if (!value) throw new AppError("VALIDATION", "The reply cannot be empty.");
  if (value.length > 1250) throw new AppError("VALIDATION", "LinkedIn replies are limited to 1,250 characters.");
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", "This reply is already handled.");
  await db.replyDraft.update({ where: { id }, data: { selectedText: value } });
  await audit({ userId, action: "reply.edited", entityType: "ReplyDraft", entityId: id, metadata: { characters: value.length } });
}

export async function markReplyPostedManually(userId: string, id: string) {
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", "This reply is already handled.");
  const text = row.selectedText ?? readSuggestions(row.suggestions)[0]?.text ?? null;
  await db.replyDraft.update({ where: { id }, data: { status: "POSTED_MANUALLY", selectedText: text } });
  await audit({ userId, action: "reply.replied_manually", entityType: "ReplyDraft", entityId: id, metadata: { bucket: row.bucket } });
}

export async function discardReplyDraft(userId: string, id: string) {
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", "This reply is already handled.");
  await db.replyDraft.update({ where: { id }, data: { status: "DISCARDED" } });
  await audit({ userId, action: "reply.discarded", entityType: "ReplyDraft", entityId: id, metadata: { bucket: row.bucket } });
}

/** "Create lead" on a LEAD reply: goes through services/leads.createLead (IMPORT_LEAD policy, source REPLY_TRIAGE). */
export async function createLeadFromReply(userId: string, id: string) {
  const row = await db.replyDraft.findFirst({ where: { id, userId }, include: { lead: true, post: { select: { title: true } } } });
  if (!row) throw notFound("Reply draft");
  if (row.lead && !row.lead.deletedAt) return row.lead;
  const { jobTitle, company } = splitRoleCompany(row.commenterRole);
  const lead = await createLead(userId, {
    fullName: row.commenterName,
    jobTitle,
    company,
    source: "REPLY_TRIAGE",
    notes: `Commented on your post${row.post?.title ? ` "${row.post.title}"` : ""}: "${row.commentText.slice(0, 500)}"`,
  });
  await db.replyDraft.update({ where: { id }, data: { leadId: lead.id } });
  await audit({ userId, action: "reply.lead_created", entityType: "ReplyDraft", entityId: id, metadata: { leadId: lead.id } });
  return lead;
}
