import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type {
  ContentCategory,
  ContentLanguage,
  PostFormat,
  PostLength,
  PostOrigin,
  PostStatus,
  VersionSource,
} from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { computeContentHash, normalizeHashtags, normalizeNewlines } from "@/lib/content/hash";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";

type Tx = Prisma.TransactionClient;

export interface VersionInput {
  content: string;
  hashtags?: string[];
  cta?: string | null;
  hookAlternatives?: Prisma.InputJsonValue | null;
  selectedHookIndex?: number | null;
  source: VersionSource;
  changeNote?: string | null;
  aiMetadata?: Prisma.InputJsonValue | null;
  humanizerReport?: Prisma.InputJsonValue | null;
  detectorReport?: Prisma.InputJsonValue | null;
  auditReport?: Prisma.InputJsonValue | null;
  humanScore?: number | null;
  qualityScore?: number | null;
}

export interface CreatePostInput extends VersionInput {
  title: string;
  origin: PostOrigin;
  format?: PostFormat;
  category?: ContentCategory;
  language?: ContentLanguage;
  tone?: string | null;
  length?: PostLength | null;
  targetAudience?: string | null;
  sourceType?: string | null;
  sourceRef?: string | null;
  carouselId?: string | null;
}

export const MAX_POST_LENGTH = 3000;

function validateContent(content: string) {
  const text = normalizeNewlines(content);
  if (!text.trim()) throw new AppError("VALIDATION", "Post content cannot be empty.");
  if (text.length > MAX_POST_LENGTH) {
    throw new AppError("VALIDATION", `LinkedIn posts are limited to ${MAX_POST_LENGTH.toLocaleString()} characters (currently ${text.length.toLocaleString()}).`);
  }
  return text;
}

async function assetIdsFor(tx: Tx, postId: string): Promise<string[]> {
  const assets = await tx.postAsset.findMany({ where: { postId, deletedAt: null }, select: { id: true } });
  return assets.map((a) => a.id);
}

function jsonOrUndefined(v: Prisma.InputJsonValue | null | undefined) {
  return v === null || v === undefined ? undefined : v;
}

export async function createPost(userId: string, input: CreatePostInput) {
  const content = validateContent(input.content);
  const hashtags = normalizeHashtags(input.hashtags ?? []);
  const format = input.format ?? "TEXT";
  return db.$transaction(async (tx) => {
    const post = await tx.post.create({
      data: {
        userId,
        title: input.title.slice(0, 200) || "Untitled post",
        origin: input.origin,
        format,
        category: input.category ?? "OTHER",
        language: input.language ?? "EN",
        tone: input.tone ?? null,
        length: input.length ?? null,
        targetAudience: input.targetAudience ?? null,
        sourceType: input.sourceType ?? null,
        sourceRef: input.sourceRef ?? null,
        carouselId: input.carouselId ?? null,
        humanScore: input.humanScore ?? null,
        qualityScore: input.qualityScore ?? null,
      },
    });
    const version = await tx.postVersion.create({
      data: {
        postId: post.id,
        userId,
        versionNumber: 1,
        content,
        hashtags,
        cta: input.cta ?? null,
        hookAlternatives: jsonOrUndefined(input.hookAlternatives),
        selectedHookIndex: input.selectedHookIndex ?? null,
        contentHash: computeContentHash({ content, hashtags, format, assetIds: [] }),
        source: input.source,
        changeNote: input.changeNote ?? null,
        aiMetadata: jsonOrUndefined(input.aiMetadata),
        humanizerReport: jsonOrUndefined(input.humanizerReport),
        detectorReport: jsonOrUndefined(input.detectorReport),
        auditReport: jsonOrUndefined(input.auditReport),
        humanScore: input.humanScore ?? null,
        qualityScore: input.qualityScore ?? null,
      },
    });
    await tx.post.update({ where: { id: post.id }, data: { currentVersionId: version.id } });
    await audit(
      {
        userId,
        action: "post.created",
        entityType: "Post",
        entityId: post.id,
        metadata: { origin: input.origin, versionId: version.id, source: input.source },
      },
      tx,
    );
    return { ...post, currentVersionId: version.id, currentVersion: version };
  });
}

/** Statuses from which an edit returns the post to DRAFT (approval invalidated). */
const RESETTABLE: PostStatus[] = ["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "REJECTED", "FAILED"];

/**
 * Invalidate approvals that no longer match the post's current version, and cancel pending
 * scheduled publications. Runs inside the version-creating transaction.
 */
async function invalidateStaleApprovals(tx: Tx, userId: string, postId: string, currentVersionId: string, reason: string) {
  const stale = await tx.approval.findMany({
    where: { postId, status: { in: ["PENDING", "APPROVED"] }, NOT: { postVersionId: currentVersionId } },
    select: { id: true, status: true },
  });
  if (stale.length) {
    await tx.approval.updateMany({
      where: { id: { in: stale.map((a) => a.id) } },
      data: { status: "INVALIDATED", invalidatedAt: new Date(), invalidationReason: reason },
    });
    for (const a of stale) {
      await audit(
        { userId, action: "approval.invalidated", entityType: "Approval", entityId: a.id, metadata: { previous: a.status, reason, postId } },
        tx,
      );
    }
  }
  const jobs = await tx.scheduledJob.updateMany({
    where: { postId, type: "PUBLISH_POST", status: "PENDING" },
    data: { status: "CANCELLED", lastError: reason },
  });
  if (jobs.count) {
    await audit({ userId, action: "schedule.cancelled", entityType: "Post", entityId: postId, metadata: { reason, jobs: jobs.count } }, tx);
  }
  return { invalidated: stale.length, cancelledJobs: jobs.count };
}

export async function createVersion(userId: string, postId: string, input: VersionInput) {
  const content = validateContent(input.content);
  const hashtags = normalizeHashtags(input.hashtags ?? []);
  return db.$transaction(async (tx) => {
    // Lock the post row so concurrent edits/approvals serialize.
    await tx.$queryRaw`SELECT id FROM "Post" WHERE id = ${postId} FOR UPDATE`;
    const post = await tx.post.findFirst({
      where: { id: postId, userId, deletedAt: null },
      include: { currentVersion: true },
    });
    if (!post) throw notFound("Post");
    if (post.status === "PUBLISHING" || post.status === "PUBLISHED") {
      throw new AppError("CONFLICT", "This post is being published or already published; duplicate it to make changes.");
    }
    const assetIds = await assetIdsFor(tx, postId);
    const contentHash = computeContentHash({ content, hashtags, format: post.format, assetIds });
    const current = post.currentVersion;
    if (current && current.contentHash === contentHash && input.source === "MANUAL_EDIT") {
      return { post, version: current, changed: false, invalidated: 0 };
    }
    const last = await tx.postVersion.aggregate({ where: { postId }, _max: { versionNumber: true } });
    const version = await tx.postVersion.create({
      data: {
        postId,
        userId,
        versionNumber: (last._max.versionNumber ?? 0) + 1,
        content,
        hashtags,
        cta: input.cta ?? current?.cta ?? null,
        hookAlternatives: jsonOrUndefined(input.hookAlternatives ?? (current?.hookAlternatives as Prisma.InputJsonValue | null)),
        selectedHookIndex: input.selectedHookIndex ?? current?.selectedHookIndex ?? null,
        contentHash,
        source: input.source,
        changeNote: input.changeNote ?? null,
        aiMetadata: jsonOrUndefined(input.aiMetadata),
        humanizerReport: jsonOrUndefined(input.humanizerReport),
        detectorReport: jsonOrUndefined(input.detectorReport),
        auditReport: jsonOrUndefined(input.auditReport),
        humanScore: input.humanScore ?? null,
        qualityScore: input.qualityScore ?? null,
      },
    });
    const reset = RESETTABLE.includes(post.status);
    await tx.post.update({
      where: { id: postId },
      data: {
        currentVersionId: version.id,
        status: reset ? "DRAFT" : post.status,
        scheduledAt: reset ? null : post.scheduledAt,
        humanScore: input.humanScore ?? null,
        qualityScore: input.qualityScore ?? null,
      },
    });
    const { invalidated } = await invalidateStaleApprovals(
      tx,
      userId,
      postId,
      version.id,
      `Content changed (version ${version.versionNumber}).`,
    );
    if (reset) {
      await tx.contentCalendarItem.updateMany({ where: { postId }, data: { status: "DRAFTED" } });
    }
    await audit(
      {
        userId,
        action: "post.version_created",
        entityType: "Post",
        entityId: postId,
        metadata: { versionId: version.id, versionNumber: version.versionNumber, source: input.source, invalidatedApprovals: invalidated },
      },
      tx,
    );
    return { post, version, changed: true, invalidated };
  });
}

/** Attach analysis results (audit / detector) to an existing version without changing its content. */
export async function attachVersionAnalysis(
  userId: string,
  versionId: string,
  data: { auditReport?: Prisma.InputJsonValue; detectorReport?: Prisma.InputJsonValue; qualityScore?: number; humanScore?: number },
) {
  const version = await db.postVersion.findFirst({ where: { id: versionId, userId }, select: { id: true, postId: true } });
  if (!version) throw notFound("Version");
  await db.postVersion.update({ where: { id: versionId }, data });
  const post = await db.post.findFirst({ where: { id: version.postId, userId }, select: { currentVersionId: true } });
  if (post?.currentVersionId === versionId) {
    await db.post.update({
      where: { id: version.postId },
      data: {
        ...(data.qualityScore !== undefined ? { qualityScore: data.qualityScore } : {}),
        ...(data.humanScore !== undefined ? { humanScore: data.humanScore } : {}),
      },
    });
  }
}

/**
 * Media (assets) and format are part of the approved content hash. When they change, record a new
 * version with the same text so previous approvals are invalidated through the normal path.
 */
export async function recordMediaChange(userId: string, postId: string, note: string) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null }, include: { currentVersion: true } });
  if (!post?.currentVersion) return null;
  return createVersion(userId, postId, {
    content: post.currentVersion.content,
    hashtags: post.currentVersion.hashtags,
    cta: post.currentVersion.cta,
    source: "MANUAL_EDIT",
    changeNote: note,
  });
}

export async function setPostFormat(userId: string, postId: string, format: PostFormat) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null } });
  if (!post) throw notFound("Post");
  if (post.status === "PUBLISHING" || post.status === "PUBLISHED") throw new AppError("CONFLICT", "This post can no longer be changed.");
  if (post.format === format) return;
  await db.post.update({ where: { id: postId }, data: { format } });
  await recordMediaChange(userId, postId, `Format changed to ${format}.`);
}

export async function deletePostAsset(userId: string, assetId: string) {
  const asset = await db.postAsset.findFirst({ where: { id: assetId, userId, deletedAt: null } });
  if (!asset) throw notFound("File");
  if (asset.postId) {
    const post = await db.post.findUnique({ where: { id: asset.postId }, select: { status: true } });
    if (post && (post.status === "PUBLISHING" || post.status === "PUBLISHED")) throw new AppError("CONFLICT", "This post can no longer be changed.");
  }
  await db.postAsset.update({ where: { id: assetId }, data: { deletedAt: new Date() } });
  await audit({ userId, action: "asset.removed", entityType: "PostAsset", entityId: assetId });
  if (asset.postId) await recordMediaChange(userId, asset.postId, "Media removed.");
}

export async function updatePostMeta(
  userId: string,
  postId: string,
  data: { title?: string; category?: ContentCategory; language?: ContentLanguage; tone?: string | null; targetAudience?: string | null },
) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null }, select: { id: true } });
  if (!post) throw notFound("Post");
  await db.post.update({ where: { id: postId }, data });
  await audit({ userId, action: "post.meta_updated", entityType: "Post", entityId: postId, metadata: { fields: Object.keys(data) } });
}

export async function getPost(userId: string, postId: string) {
  const post = await db.post.findFirst({
    where: { id: postId, userId, deletedAt: null },
    include: {
      currentVersion: true,
      versions: { orderBy: { versionNumber: "desc" } },
      approvals: { orderBy: { createdAt: "desc" }, take: 20 },
      publishingAttempts: { orderBy: { startedAt: "desc" }, take: 20 },
      assets: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } },
      calendarItem: true,
      scheduledJobs: { where: { status: { in: ["PENDING", "RUNNING"] } }, orderBy: { runAt: "asc" } },
    },
  });
  if (!post) throw notFound("Post");
  return post;
}

export interface PostFilters {
  status?: PostStatus | "ALL";
  search?: string;
  category?: ContentCategory | "ALL";
  take?: number;
}

export async function listPosts(userId: string, filters: PostFilters = {}) {
  const where: Prisma.PostWhereInput = { userId, deletedAt: null };
  if (filters.status && filters.status !== "ALL") where.status = filters.status;
  if (filters.category && filters.category !== "ALL") where.category = filters.category;
  if (filters.search?.trim()) {
    where.OR = [
      { title: { contains: filters.search.trim(), mode: "insensitive" } },
      { currentVersion: { content: { contains: filters.search.trim(), mode: "insensitive" } } },
    ];
  }
  return db.post.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: filters.take ?? 100,
    include: { currentVersion: { select: { content: true, versionNumber: true, hashtags: true } } },
  });
}

export async function duplicatePost(userId: string, postId: string) {
  const source = await getPost(userId, postId);
  const v = source.currentVersion;
  if (!v) throw new AppError("CONFLICT", "Post has no content to duplicate.");
  return createPost(userId, {
    title: `${source.title} (copy)`,
    origin: source.origin === "MANUAL" ? "MANUAL" : "AI_ASSISTED",
    format: "TEXT",
    category: source.category,
    language: source.language,
    tone: source.tone,
    length: source.length,
    targetAudience: source.targetAudience,
    content: v.content,
    hashtags: v.hashtags,
    cta: v.cta,
    hookAlternatives: (v.hookAlternatives as Prisma.InputJsonValue | null) ?? null,
    selectedHookIndex: v.selectedHookIndex,
    source: "DUPLICATE",
    changeNote: `Duplicated from post ${source.id} v${v.versionNumber}`,
  });
}

export async function restoreVersion(userId: string, postId: string, versionId: string) {
  const version = await db.postVersion.findFirst({ where: { id: versionId, postId, userId } });
  if (!version) throw notFound("Version");
  return createVersion(userId, postId, {
    content: version.content,
    hashtags: version.hashtags,
    cta: version.cta,
    source: "RESTORE",
    changeNote: `Restored from version ${version.versionNumber}`,
  });
}

export async function archivePost(userId: string, postId: string) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null } });
  if (!post) throw notFound("Post");
  if (post.status === "PUBLISHING") throw new AppError("CONFLICT", "Wait for publishing to finish before archiving.");
  await db.$transaction(async (tx) => {
    await tx.post.update({ where: { id: postId }, data: { status: "ARCHIVED", deletedAt: new Date() } });
    await invalidateStaleApprovals(tx, userId, postId, "__none__", "Post archived.");
    await tx.contentCalendarItem.updateMany({ where: { postId }, data: { postId: null, status: "PLANNED" } });
    await audit({ userId, action: "post.archived", entityType: "Post", entityId: postId }, tx);
  });
}

export function exportPostText(post: { title: string; currentVersion: { content: string; hashtags: string[] } | null }, format: "md" | "txt") {
  const content = post.currentVersion?.content ?? "";
  const tags = post.currentVersion?.hashtags ?? [];
  const body = tags.length ? `${content}\n\n${tags.map((t) => `#${t}`).join(" ")}` : content;
  return format === "md" ? `# ${post.title}\n\n${body}\n` : `${body}\n`;
}
