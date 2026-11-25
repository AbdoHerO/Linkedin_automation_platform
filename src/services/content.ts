import "server-only";

import { auditPost, generatePostDraft, type AgentContext } from "@/agents/content-agent";
import type { Prisma } from "@/generated/prisma/client";
import type { ContentLanguage, PostStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { formatInZone, getZonedParts, isValidTimeZone, zonedToUtc } from "@/lib/time";
import { approve, requestApproval } from "@/services/approvals";
import { cancelScheduledPost, schedulePost } from "@/services/jobs";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { notify } from "@/services/notifications";
import { setPolicyMode } from "@/services/policies";
import { generatePostImage, type ImageMode } from "@/services/post-images";

/**
 * The Content workspace (docs/REDESIGN_PLAN.md §4): one feed for every post from idea to publication, the global
 * Auto Publish switch and the daily generation. It composes the existing services; approval, scheduling and
 * publishing rules are unchanged (an approval is bound to the exact version; LinkedIn confirms every publication).
 */

// ------------------------------------------------------------------ feed

export const CONTENT_FILTERS = ["review", "ready", "scheduled", "published", "failed", "all"] as const;
export type ContentFilter = (typeof CONTENT_FILTERS)[number];

const FILTER_STATUSES: Record<ContentFilter, PostStatus[]> = {
  review: ["DRAFT", "PENDING_APPROVAL", "REJECTED"],
  ready: ["APPROVED"],
  scheduled: ["SCHEDULED", "PUBLISHING"],
  published: ["PUBLISHED"],
  failed: ["FAILED"],
  all: ["DRAFT", "PENDING_APPROVAL", "REJECTED", "APPROVED", "SCHEDULED", "PUBLISHING", "PUBLISHED", "FAILED"],
};

export function parseContentFilter(value: string | undefined): ContentFilter {
  return (CONTENT_FILTERS as readonly string[]).includes(value ?? "") ? (value as ContentFilter) : "review";
}

const PLACEHOLDER = /\{\{[^}]{1,60}\}\}/g;

export interface ContentCard {
  id: string;
  title: string;
  status: PostStatus;
  origin: string;
  language: ContentLanguage;
  format: string;
  text: string;
  hashtags: string[];
  currentVersionId: string | null;
  versionNumber: number | null;
  placeholders: string[];
  qualityScore: number | null;
  humanScore: number | null;
  image: { assetId: string; alt: string | null; kind: "ai" | "template" } | null;
  scheduledAt: Date | null;
  publishedAt: Date | null;
  linkedinPostUrl: string | null;
  autoScheduled: boolean;
  pendingApprovalId: string | null;
  lastError: string | null;
  metrics: { impressions: number | null; reactions: number | null; comments: number | null } | null;
  updatedAt: Date;
}

export async function listContentFeed(userId: string, filter: ContentFilter, take = 60) {
  const posts = await db.post.findMany({
    where: { userId, deletedAt: null, status: { in: FILTER_STATUSES[filter] } },
    orderBy: filter === "scheduled" ? [{ scheduledAt: "asc" }] : filter === "published" ? [{ publishedAt: "desc" }] : [{ updatedAt: "desc" }],
    take,
    include: {
      currentVersion: { select: { id: true, content: true, hashtags: true, versionNumber: true } },
      assets: { where: { kind: "IMAGE", deletedAt: null }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, altText: true, title: true } },
      approvals: { where: { status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, postVersionId: true } },
      publishingAttempts: { orderBy: { startedAt: "desc" }, take: 1, select: { status: true, errorMessage: true } },
      metricSnapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { impressions: true, reactions: true, comments: true } },
    },
  });
  const autoJobs = await db.scheduledJob.findMany({
    where: { userId, type: "PUBLISH_POST", status: "PENDING", postId: { in: posts.map((p) => p.id) } },
    select: { postId: true, payload: true },
  });
  const auto = new Set(autoJobs.filter((j) => (j.payload as { scheduledBy?: string } | null)?.scheduledBy === "AUTO_PUBLISH").map((j) => j.postId));

  return posts.map<ContentCard>((p) => {
    const text = p.currentVersion?.content ?? "";
    const approval = p.approvals[0];
    const attempt = p.publishingAttempts[0];
    const img = p.assets[0];
    return {
      id: p.id,
      title: p.title,
      status: p.status,
      origin: p.origin,
      language: p.language,
      format: p.format,
      text,
      hashtags: p.currentVersion?.hashtags ?? [],
      currentVersionId: p.currentVersionId,
      versionNumber: p.currentVersion?.versionNumber ?? null,
      placeholders: [...new Set(text.match(PLACEHOLDER) ?? [])],
      qualityScore: p.qualityScore,
      humanScore: p.humanScore,
      image: img ? { assetId: img.id, alt: img.altText, kind: img.title === "AI image" ? "ai" : "template" } : null,
      scheduledAt: p.scheduledAt,
      publishedAt: p.publishedAt,
      linkedinPostUrl: p.linkedinPostUrl,
      autoScheduled: auto.has(p.id),
      pendingApprovalId: approval && approval.postVersionId === p.currentVersionId ? approval.id : null,
      lastError: p.status === "FAILED" ? (attempt?.errorMessage ?? "Publishing failed.") : null,
      metrics: p.metricSnapshots[0] ?? null,
      updatedAt: p.updatedAt,
    };
  });
}

export async function countContentFeed(userId: string): Promise<Record<ContentFilter, number>> {
  const grouped = await db.post.groupBy({ by: ["status"], where: { userId, deletedAt: null }, _count: { _all: true } });
  const byStatus = new Map(grouped.map((g) => [g.status, g._count._all]));
  const sum = (f: ContentFilter) => FILTER_STATUSES[f].reduce((n, s) => n + (byStatus.get(s) ?? 0), 0);
  return { review: sum("review"), ready: sum("ready"), scheduled: sum("scheduled"), published: sum("published"), failed: sum("failed"), all: sum("all") };
}

// ------------------------------------------------------------------ today strip + settings

export interface ContentSettings {
  autoPublish: boolean;
  autoPublishMinQuality: number;
  autoPublishMinHuman: number;
  dailyGeneration: boolean;
  postingDays: number[];
  postingTime: string;
  contentTopics: string[];
  imageMode: string;
  timezone: string;
  defaultLanguage: ContentLanguage;
}

export async function getContentSettings(userId: string): Promise<ContentSettings> {
  const s = await db.userSettings.upsert({ where: { userId }, create: { userId }, update: {} });
  return {
    autoPublish: s.autoPublish,
    autoPublishMinQuality: s.autoPublishMinQuality,
    autoPublishMinHuman: s.autoPublishMinHuman,
    dailyGeneration: s.dailyGeneration,
    postingDays: s.postingDays,
    postingTime: s.postingTime,
    contentTopics: s.contentTopics,
    imageMode: s.imageMode,
    timezone: isValidTimeZone(s.timezone) ? s.timezone : "UTC",
    defaultLanguage: s.defaultLanguage,
  };
}

export async function getToday(userId: string) {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const [counts, next, publishedWeek, notifications, jobMatches, connection, settings] = await Promise.all([
    countContentFeed(userId),
    db.post.findFirst({
      where: { userId, deletedAt: null, status: "SCHEDULED", scheduledAt: { gte: new Date(now.getTime() - 3_600_000) } },
      orderBy: { scheduledAt: "asc" },
      select: { id: true, title: true, scheduledAt: true },
    }),
    db.post.count({ where: { userId, deletedAt: null, status: "PUBLISHED", publishedAt: { gte: weekAgo } } }),
    db.notification.findMany({ where: { userId, readAt: null }, orderBy: { createdAt: "desc" }, take: 3, select: { id: true, title: true, body: true, link: true, severity: true, createdAt: true } }),
    db.jobOpportunity.count({ where: { userId, deletedAt: null, stage: "NEW", matchScore: { gte: 70 } } }),
    getConnectionStatus(userId),
    getContentSettings(userId),
  ]);
  return { counts, next, publishedWeek, notifications, jobMatches, connection: { canPublish: connection.canPublish, issues: connection.issues }, settings };
}

export type DailySettingsInput = Partial<
  Pick<ContentSettings, "dailyGeneration" | "postingDays" | "postingTime" | "contentTopics" | "imageMode" | "autoPublishMinQuality" | "autoPublishMinHuman">
>;

export async function updateDailySettings(userId: string, input: DailySettingsInput) {
  const data: Prisma.UserSettingsUpdateInput = {};
  if (input.dailyGeneration !== undefined) data.dailyGeneration = input.dailyGeneration;
  if (input.postingDays) data.postingDays = [...new Set(input.postingDays.filter((d) => d >= 0 && d <= 6))].sort();
  if (input.postingTime) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.postingTime)) throw new AppError("VALIDATION", "Posting time must look like 08:30.");
    data.postingTime = input.postingTime;
  }
  if (input.contentTopics) data.contentTopics = input.contentTopics.map((t) => t.trim()).filter(Boolean).slice(0, 20);
  if (input.imageMode) {
    if (!["auto", "template", "ai", "none"].includes(input.imageMode)) throw new AppError("VALIDATION", "Unknown image mode.");
    data.imageMode = input.imageMode;
  }
  if (input.autoPublishMinQuality !== undefined) data.autoPublishMinQuality = Math.max(0, Math.min(100, Math.round(input.autoPublishMinQuality)));
  if (input.autoPublishMinHuman !== undefined) data.autoPublishMinHuman = Math.max(0, Math.min(100, Math.round(input.autoPublishMinHuman)));
  if (data.dailyGeneration === true) {
    const s = await getContentSettings(userId);
    const topics = (input.contentTopics ?? s.contentTopics).filter(Boolean);
    if (!topics.length) {
      const ideas = await db.contentIdea.count({ where: { userId, deletedAt: null, status: { in: ["NEW", "PLANNED"] } } });
      if (!ideas) throw new AppError("VALIDATION", "Add at least one topic so the daily posts have something to talk about.");
    }
  }
  await db.userSettings.upsert({ where: { userId }, create: { userId }, update: data });
  await audit({ userId, action: "settings.daily_content_updated", entityType: "UserSettings", metadata: { keys: Object.keys(data) } });
}

/**
 * The global Auto Publish switch. ON: the "Publish post" policy becomes Automatic and daily posts that pass the
 * rules are approved and scheduled by the system. OFF: back to "Approval required"; posts the switch had scheduled
 * are unscheduled (they stay approved, ready for a manual publish).
 */
export async function setAutoPublish(userId: string, on: boolean) {
  if (on) {
    const connection = await getConnectionStatus(userId);
    if (!connection.canPublish) {
      throw new AppError("PERMISSION_RESTRICTED", `Connect LinkedIn first (Settings → LinkedIn connection). ${connection.issues.join(" ")}`.trim());
    }
    await setPolicyMode(userId, "PUBLISH_POST", "AUTOMATIC");
    await db.userSettings.upsert({ where: { userId }, create: { userId, autoPublish: true, autoPublishEnabledAt: new Date() }, update: { autoPublish: true, autoPublishEnabledAt: new Date() } });
    await audit({ userId, action: "content.auto_publish_on", entityType: "UserSettings" });
    return { cancelled: 0 };
  }
  await db.userSettings.upsert({ where: { userId }, create: { userId }, update: { autoPublish: false } });
  await setPolicyMode(userId, "PUBLISH_POST", "APPROVAL_REQUIRED");
  const jobs = await db.scheduledJob.findMany({ where: { userId, type: "PUBLISH_POST", status: "PENDING" }, select: { postId: true, payload: true } });
  let cancelled = 0;
  for (const job of jobs) {
    if ((job.payload as { scheduledBy?: string } | null)?.scheduledBy === "AUTO_PUBLISH" && job.postId) {
      cancelled += await cancelScheduledPost(userId, job.postId);
    }
  }
  await audit({ userId, action: "content.auto_publish_off", entityType: "UserSettings", metadata: { cancelled } });
  return { cancelled };
}

// ------------------------------------------------------------------ one-click approval

/** Approve the version the owner is looking at, in one click (creates the approval request if needed). */
export async function approveNow(userId: string, postId: string, expectedVersionId: string) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null }, select: { currentVersionId: true } });
  if (!post) throw notFound("Post");
  if (post.currentVersionId !== expectedVersionId) throw new AppError("CONFLICT", "This post changed since you opened it. Review the latest version, then approve.");
  const approval = await requestApproval(userId, postId);
  if (approval.status === "APPROVED") return approval;
  return approve(userId, approval.id, { expectedVersionId });
}

// ------------------------------------------------------------------ generation

export interface GenerateContentInput {
  idea?: string;
  language?: ContentLanguage;
  length?: "SHORT" | "MEDIUM" | "LONG";
  category?: string;
  tone?: string;
  hookFormulaId?: number | null;
}

/** Where a post idea comes from when the owner leaves the idea empty (and for the daily posts). */
async function pickTopic(userId: string): Promise<{ idea: string; source: string; calendarItemId?: string; ideaId?: string }> {
  const s = await getContentSettings(userId);
  const now = new Date();
  const slot = await db.contentCalendarItem.findFirst({
    where: { userId, postId: null, status: "PLANNED", scheduledFor: { gte: new Date(now.getTime() - 12 * 3_600_000), lte: new Date(now.getTime() + 3 * 86_400_000) } },
    orderBy: { scheduledFor: "asc" },
  });
  if (slot) return { idea: [slot.angle, slot.theme ? `Theme: ${slot.theme}` : "", slot.ctaSuggestion ? `CTA: ${slot.ctaSuggestion}` : ""].filter(Boolean).join("\n"), source: "calendar", calendarItemId: slot.id };
  const idea = await db.contentIdea.findFirst({ where: { userId, deletedAt: null, status: "NEW", source: { not: "REPURPOSE" } }, orderBy: { createdAt: "asc" } });
  if (idea) return { idea: [idea.title, idea.angle].filter(Boolean).join("\n"), source: "idea bank", ideaId: idea.id };
  const topics = s.contentTopics.filter(Boolean);
  if (topics.length) {
    const made = await db.post.count({ where: { userId } });
    return { idea: `Write about: ${topics[made % topics.length]}. Use a real fact from my career facts if one fits.`, source: "your topics" };
  }
  const voice = await db.voiceProfile.findUnique({ where: { userId }, select: { positions: true } });
  if (voice?.positions.length) return { idea: `Share my position: ${voice.positions[Math.floor(now.getTime() / 86_400_000) % voice.positions.length]}`, source: "your positions" };
  throw new AppError("VALIDATION", "Type an idea, or add a few topics in Daily posts so the AI knows what to write about.");
}

export async function generateContentPost(ctx: AgentContext, input: GenerateContentInput) {
  const settings = await getContentSettings(ctx.userId);
  const typed = input.idea?.trim() ?? "";
  const picked = typed.length >= 5 ? null : await pickTopic(ctx.userId);
  const res = await generatePostDraft(ctx, {
    idea: typed.length >= 5 ? typed : picked!.idea,
    language: input.language ?? settings.defaultLanguage,
    length: input.length ?? "MEDIUM",
    category: input.category,
    tone: input.tone,
    hookFormulaId: input.hookFormulaId ?? null,
    save: true,
    origin: ctx.automated ? "WORKFLOW" : "AI_GENERATED",
    calendarItemId: picked?.calendarItemId ?? null,
  });
  if (picked?.ideaId) await db.contentIdea.update({ where: { id: picked.ideaId }, data: { status: "DRAFTED" } }).catch(() => {});
  return { post: res.post!, source: picked?.source ?? "your idea", needsInput: res.draft.needsInput.length };
}

// ------------------------------------------------------------------ daily posts (called by the dispatcher)

function minutesOf(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 8) * 60 + (m ?? 0);
}

/**
 * One post per posting day, generated about two hours before the posting time. Auto Publish ON + rules passed →
 * approved by the system and scheduled at the posting time; otherwise it waits in "Needs review".
 * Idempotent: the day is claimed atomically before any AI call.
 */
export async function runDueDailyContent(now = new Date()) {
  const owners = await db.userSettings.findMany({ where: { dailyGeneration: true }, select: { userId: true } });
  let generated = 0;
  for (const { userId } of owners) {
    const s = await getContentSettings(userId);
    const parts = getZonedParts(now, s.timezone);
    if (!s.postingDays.includes(parts.weekday)) continue;
    const postAt = minutesOf(s.postingTime);
    if (parts.hour * 60 + parts.minute < Math.max(5 * 60, postAt - 120)) continue;
    const startOfDay = zonedToUtc(parts.year, parts.month, parts.day, 0, 0, s.timezone);
    const claim = await db.userSettings.updateMany({
      where: { userId, OR: [{ lastDailyGenerationAt: null }, { lastDailyGenerationAt: { lt: startOfDay } }] },
      data: { lastDailyGenerationAt: now },
    });
    if (claim.count !== 1) continue;
    try {
      await produceDailyPost(userId, s, zonedToUtc(parts.year, parts.month, parts.day, Math.floor(postAt / 60), postAt % 60, s.timezone));
      generated += 1;
    } catch (error) {
      logger.warn("daily_content.failed", { userId, code: error instanceof AppError ? error.code : "UNKNOWN" });
      await notify(userId, {
        type: "SYSTEM",
        severity: "ERROR",
        title: "Today's post could not be generated",
        body: (error instanceof AppError ? error.message : "Unexpected error.").slice(0, 300),
        link: "/content",
      });
    }
  }
  return generated;
}

async function produceDailyPost(userId: string, s: ContentSettings, postingAt: Date) {
  const ctx: AgentContext = { userId, automated: true };
  const { post } = await generateContentPost(ctx, {});
  if (s.imageMode !== "none") {
    await generatePostImage(ctx, post.id, s.imageMode as ImageMode).catch((error) =>
      logger.warn("daily_content.image_failed", { postId: post.id, code: error instanceof AppError ? error.code : "UNKNOWN" }),
    );
  }
  await finishAutomatedPost(userId, post.id, s, postingAt, { label: "Today's post" });
}

/**
 * The end of every system-written post (daily posts, weekly tech news): audit it, then either approve and schedule
 * it at `postingAt` (Auto Publish ON and every rule passed) or leave it in "Needs review" with a notification that
 * says why. `extraReasons` are checks of the caller that also block Auto Publish.
 */
export async function finishAutomatedPost(
  userId: string,
  postId: string,
  s: ContentSettings,
  postingAt: Date,
  opts: { label: string; extraReasons?: string[] },
) {
  const ctx: AgentContext = { userId, automated: true };
  const report = await auditPost(ctx, postId).catch(() => null);
  const fresh = await db.post.findUniqueOrThrow({ where: { id: postId }, select: { currentVersionId: true, qualityScore: true, humanScore: true, title: true, currentVersion: { select: { content: true } } } });
  const placeholders = fresh.currentVersion?.content.match(PLACEHOLDER) ?? [];
  const quality = fresh.qualityScore ?? (report as { overallScore?: number } | null)?.overallScore ?? 0;
  const human = fresh.humanScore ?? 0;

  const reasons: string[] = [];
  if (!s.autoPublish) reasons.push("Auto Publish is off");
  if (placeholders.length) reasons.push(`missing facts: ${[...new Set(placeholders)].join(", ")}`);
  if (quality < s.autoPublishMinQuality) reasons.push(`quality ${quality} < ${s.autoPublishMinQuality}`);
  if (human < s.autoPublishMinHuman) reasons.push(`human score ${human} < ${s.autoPublishMinHuman}`);
  reasons.push(...(opts.extraReasons ?? []));
  if (s.autoPublish) {
    const connection = await getConnectionStatus(userId);
    if (!connection.canPublish) reasons.push("LinkedIn is not ready to publish");
  }

  if (reasons.length === 0 && fresh.currentVersionId) {
    const approval = await requestApproval(userId, postId, { actor: "SYSTEM", silent: true });
    await approve(userId, approval.id, {
      expectedVersionId: fresh.currentVersionId,
      auto: true,
      note: `Auto Publish: quality ${quality} ≥ ${s.autoPublishMinQuality}, human score ${human} ≥ ${s.autoPublishMinHuman}, no missing facts.`,
    });
    const runAt = postingAt.getTime() > Date.now() + 5 * 60_000 ? postingAt : new Date(Date.now() + 10 * 60_000);
    await schedulePost(userId, postId, runAt, { scheduledBy: "AUTO_PUBLISH" });
    await notify(userId, {
      type: "DRAFTS_READY",
      severity: "SUCCESS",
      title: `${opts.label} is scheduled for ${formatInZone(runAt, s.timezone, { hour: "2-digit", minute: "2-digit" })}`,
      body: `${fresh.title} — Auto Publish approved it. You can still edit or unschedule it in Content.`,
      link: "/content?filter=scheduled",
    });
    return { scheduled: true as const, reasons };
  }
  if (!placeholders.length) await requestApproval(userId, postId, { actor: "SYSTEM", silent: true }).catch(() => null);
  await notify(userId, {
    type: "APPROVAL_REQUIRED",
    title: `${opts.label} is ready for your review`,
    body: `${fresh.title}${s.autoPublish ? ` — not auto-published: ${reasons.join("; ")}.` : ""}`,
    link: "/content?filter=review",
  });
  return { scheduled: false as const, reasons };
}
