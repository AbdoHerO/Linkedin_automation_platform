import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { TriggerSource } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { composePublishText, computeContentHash } from "@/lib/content/hash";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { LinkedInApiError } from "@/lib/linkedin/errors";
import { publishToLinkedIn, type PublishMedia } from "@/lib/linkedin/publisher";
import { getAccessToken } from "@/lib/linkedin/token-store";
import { logger } from "@/lib/logger";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { readAssetData } from "@/lib/storage";
import { getValidApproval } from "@/services/approvals";
import { getConnectionStatus, getPersonalAccount } from "@/services/linkedin-connection";
import { notify } from "@/services/notifications";
import { autoPublishOn } from "@/services/jobs";
import { assertPolicyAllows } from "@/services/policies";

/** An IN_PROGRESS attempt older than this is treated as an unknown outcome (never blindly retried). */
const STALE_ATTEMPT_MS = 10 * 60 * 1000;

export interface PublishOptions {
  trigger: TriggerSource;
  /**
   * USER-scheduled publications were authorized by the owner's explicit scheduling action. AUTO_PUBLISH = scheduled
   * by the global Auto Publish switch (still requires the switch ON and the PUBLISH_POST policy on Automatic).
   */
  scheduledBy?: "USER" | "WORKFLOW" | "AUTO_PUBLISH";
  workflowId?: string | null;
  workflowExecutionId?: string | null;
  scheduledJobId?: string | null;
  /** "Publish now" requires an explicit confirmation from the UI. */
  confirmed?: boolean;
}

export interface PreflightResult {
  ok: boolean;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
}

/**
 * Before any external write: account connection, provider permission, current approval,
 * content version (hash), workflow configuration and idempotency (Part 9).
 */
export async function publishPreflight(userId: string, postId: string, options: PublishOptions): Promise<PreflightResult> {
  const checks: PreflightResult["checks"] = [];
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null }, include: { currentVersion: true } });
  if (!post?.currentVersion) return { ok: false, checks: [{ name: "Post", ok: false, detail: "Post not found or empty." }] };

  const connection = await getConnectionStatus(userId);
  checks.push({
    name: "Account connection",
    ok: connection.connected,
    detail: connection.connected ? `Connected as ${connection.displayName ?? connection.memberUrn}` : "LinkedIn is not connected or the authorization expired.",
  });
  checks.push({
    name: "Provider permission",
    ok: connection.canPublish,
    detail: connection.canPublish ? "w_member_social granted, ownership confirmed." : connection.issues.join(" ") || "Publishing is not permitted.",
  });

  const approval = await getValidApproval(userId, postId);
  checks.push({
    name: "Current approval",
    ok: Boolean(approval),
    detail: approval ? `Approved ${approval.decidedAt?.toISOString() ?? ""}` : "No approval for the current version.",
  });
  const assets = await db.postAsset.findMany({ where: { postId, deletedAt: null }, select: { id: true } });
  const hash = computeContentHash({
    content: post.currentVersion.content,
    hashtags: post.currentVersion.hashtags,
    format: post.format,
    assetIds: assets.map((a) => a.id),
  });
  checks.push({
    name: "Content version",
    ok: Boolean(approval) && approval!.postVersionId === post.currentVersionId && approval!.contentHash === hash,
    detail: `Version ${post.currentVersion.versionNumber}, hash ${hash.slice(0, 12)}…`,
  });

  const automated = options.trigger !== "USER" && options.scheduledBy !== "USER";
  let workflowAllows = false;
  if (automated && options.scheduledBy === "AUTO_PUBLISH") {
    workflowAllows = await autoPublishOn(userId);
  } else if (automated && options.workflowId) {
    const wf = await db.automationWorkflow.findFirst({ where: { id: options.workflowId, userId, deletedAt: null } });
    workflowAllows = Boolean(wf?.enabled && wf.allowAutoPublish);
  }
  try {
    await assertPolicyAllows(userId, "PUBLISH_POST", { automated, workflowAllowsAutoPublish: workflowAllows });
    checks.push({ name: "Workflow configuration", ok: true, detail: automated ? "Automatic publishing explicitly enabled." : "Owner-initiated publication." });
  } catch (error) {
    checks.push({ name: "Workflow configuration", ok: false, detail: error instanceof AppError ? error.message : "Blocked by policy." });
  }

  const attempts = await db.publishingAttempt.findMany({
    where: { postId, postVersionId: post.currentVersionId ?? undefined },
    select: { status: true, startedAt: true },
  });
  const blocking = attempts.find(
    (a) => a.status === "SUCCEEDED" || a.status === "UNKNOWN" || (a.status === "IN_PROGRESS" && Date.now() - a.startedAt.getTime() < STALE_ATTEMPT_MS),
  );
  checks.push({
    name: "Idempotency",
    ok: !blocking,
    detail: blocking ? `An attempt for this version is ${blocking.status.toLowerCase().replace("_", " ")}.` : "No conflicting attempt for this version.",
  });
  return { ok: checks.every((c) => c.ok), checks };
}

function mapPublishError(error: unknown): { message: string; code: string; ambiguous: boolean; retryable: boolean; status: number | null; body: unknown } {
  if (error instanceof LinkedInApiError) {
    return { message: error.message, code: error.kind, ambiguous: error.ambiguous, retryable: error.retryable, status: error.status, body: error.body };
  }
  if (error instanceof AppError) {
    return { message: error.message, code: error.code, ambiguous: false, retryable: false, status: null, body: null };
  }
  return { message: "Unexpected error while publishing.", code: "UNEXPECTED", ambiguous: true, retryable: false, status: null, body: null };
}

function sanitizeBody(body: unknown): Prisma.InputJsonValue | undefined {
  if (body === null || body === undefined) return undefined;
  try {
    return JSON.parse(JSON.stringify(body).slice(0, 4000)) as Prisma.InputJsonValue;
  } catch {
    return { note: "unserializable response" };
  }
}

/**
 * Publish the post's CURRENT approved version to the owner's personal LinkedIn profile.
 * Never publishes rejected or unapproved content; never publishes the same approved version twice.
 */
export async function publishPost(userId: string, postId: string, options: PublishOptions) {
  if (options.trigger === "USER" && !options.confirmed) {
    throw new AppError("VALIDATION", "Publishing requires explicit confirmation.");
  }
  const preflight = await publishPreflight(userId, postId, options);
  if (!preflight.ok) {
    const failed = preflight.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`);
    // Re-publishing an already published version is a no-op rather than an error.
    const done = await db.publishingAttempt.findFirst({ where: { postId, userId, status: "SUCCEEDED" }, orderBy: { finishedAt: "desc" } });
    if (done && failed.every((f) => f.startsWith("Idempotency") || f.startsWith("Current approval") || f.startsWith("Content version"))) {
      const post = await db.post.findUnique({ where: { id: postId }, select: { status: true } });
      if (post?.status === "PUBLISHED") return { attempt: done, alreadyPublished: true as const };
    }
    throw new AppError("APPROVAL_REQUIRED", `Cannot publish: ${failed.join(" | ")}`);
  }

  await enforceRateLimit(`publish:${userId}`, LIMITS.publish.limit, LIMITS.publish.windowSeconds, "publications today");
  const settings = await db.userSettings.findUnique({ where: { userId } });
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const publishedToday = await db.publishingAttempt.count({ where: { userId, status: "SUCCEEDED", finishedAt: { gte: startOfDay } } });
  if (publishedToday >= (settings?.maxPublishesPerDay ?? 5)) {
    throw new AppError("RATE_LIMITED", `Daily publishing limit (${settings?.maxPublishesPerDay ?? 5}) reached. Adjust it in Settings if intended.`);
  }

  const approval = (await getValidApproval(userId, postId))!;
  const account = (await getPersonalAccount(userId))!;
  const post = await db.post.findUniqueOrThrow({
    where: { id: postId },
    include: { currentVersion: true, assets: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } } },
  });
  const version = post.currentVersion!;
  const baseKey = `publish:${post.id}:${version.id}:${approval.id}`;

  // Claim: atomically move the post into PUBLISHING (prevents concurrent double publishing).
  const attempt = await db.$transaction(async (tx) => {
    const claimed = await tx.post.updateMany({
      where: { id: post.id, status: { in: ["APPROVED", "SCHEDULED", "FAILED"] } },
      data: { status: "PUBLISHING" },
    });
    if (claimed.count !== 1) throw new AppError("CONFLICT", "This post is already being published or is not in an approved state.");
    const previous = await tx.publishingAttempt.count({ where: { postVersionId: version.id, approvalId: approval.id } });
    const created = await tx.publishingAttempt.create({
      data: {
        userId,
        postId: post.id,
        postVersionId: version.id,
        approvalId: approval.id,
        connectedAccountId: account.id,
        idempotencyKey: `${baseKey}:${previous + 1}`,
        provider: settings?.linkedinPublishApi === "UGC" ? "LINKEDIN_UGC_API" : "LINKEDIN_POSTS_API",
        attemptNumber: previous + 1,
        triggeredBy: options.trigger,
        workflowExecutionId: options.workflowExecutionId ?? null,
        scheduledJobId: options.scheduledJobId ?? null,
        requestSummary: {
          format: post.format,
          characters: version.content.length,
          hashtags: version.hashtags.length,
          assets: post.assets.length,
          contentHash: approval.contentHash,
          versionNumber: version.versionNumber,
        },
      },
    });
    await audit(
      {
        userId,
        actorType: options.trigger === "USER" ? "USER" : options.trigger === "WORKFLOW" ? "WORKFLOW" : "SYSTEM",
        action: "publishing.attempt_started",
        entityType: "PublishingAttempt",
        entityId: created.id,
        metadata: { postId: post.id, postVersionId: version.id, approvalId: approval.id, trigger: options.trigger },
      },
      tx,
    );
    return created;
  });

  try {
    const token = await getAccessToken(account.id);
    let media: PublishMedia | null = null;
    const asset = post.assets[0];
    if (post.format !== "TEXT") {
      if (!asset) throw new AppError("VALIDATION", `A ${post.format.toLowerCase()} post needs an attached file.`);
      media = {
        kind: post.format as PublishMedia["kind"],
        data: new Uint8Array(await readAssetData(asset)),
        mimeType: asset.mimeType,
        altText: asset.altText,
        title: asset.title ?? asset.fileName,
        existingUrn: asset.linkedinAssetUrn,
      };
    }
    const outcome = await publishToLinkedIn({
      token,
      authorUrn: account.memberUrn,
      text: composePublishText(version.content, version.hashtags),
      format: post.format,
      media,
      preference: settings?.linkedinPublishApi === "UGC" ? "UGC" : "POSTS",
      ugcFallbackOnDenied: settings?.ugcFallbackOnDenied ?? true,
    });

    await db.$transaction(async (tx) => {
      await tx.publishingAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "SUCCEEDED",
          provider: outcome.api === "UGC" ? "LINKEDIN_UGC_API" : "LINKEDIN_POSTS_API",
          responseStatus: outcome.status,
          responseBody: { urn: outcome.urn, notes: outcome.notes, fallbackUsed: outcome.fallbackUsed },
          linkedinPostUrn: outcome.urn,
          linkedinPostUrl: outcome.url,
          finishedAt: new Date(),
        },
      });
      const publishedPost = await tx.post.update({
        where: { id: post.id },
        data: { status: "PUBLISHED", publishedAt: new Date(), linkedinPostUrn: outcome.urn, linkedinPostUrl: outcome.url, scheduledAt: null, connectedAccountId: account.id },
      });
      if (publishedPost.carouselId) {
        await tx.carousel.updateMany({ where: { id: publishedPost.carouselId, userId }, data: { status: "POSTED" } });
      }
      if (asset && outcome.mediaUrn) {
        await tx.postAsset.update({ where: { id: asset.id }, data: { linkedinAssetUrn: outcome.mediaUrn, linkedinUploadedAt: new Date() } });
      }
      await tx.contentCalendarItem.updateMany({ where: { postId: post.id }, data: { status: "PUBLISHED" } });
      await tx.scheduledJob.updateMany({
        where: { postId: post.id, type: "PUBLISH_POST", status: "PENDING" },
        data: { status: "CANCELLED", lastError: "Already published." },
      });
      await audit(
        {
          userId,
          actorType: options.trigger === "USER" ? "USER" : "SYSTEM",
          action: "publishing.succeeded",
          entityType: "PublishingAttempt",
          entityId: attempt.id,
          metadata: { postId: post.id, urn: outcome.urn, api: outcome.api, fallbackUsed: outcome.fallbackUsed },
        },
        tx,
      );
    });
    await notify(userId, { type: "PUBLISH_SUCCEEDED", title: "Post published on LinkedIn", body: post.title, link: `/publishing?post=${post.id}` });
    return { attempt: { ...attempt, status: "SUCCEEDED" as const, linkedinPostUrl: outcome.url }, alreadyPublished: false as const };
  } catch (error) {
    const mapped = mapPublishError(error);
    const status = mapped.ambiguous ? "UNKNOWN" : "FAILED";
    await db.$transaction(async (tx) => {
      await tx.publishingAttempt.update({
        where: { id: attempt.id },
        data: {
          status,
          responseStatus: mapped.status,
          responseBody: sanitizeBody(mapped.body),
          errorCode: mapped.code,
          errorMessage: mapped.ambiguous
            ? `${mapped.message} The outcome is unknown: check your LinkedIn profile, then mark this attempt as published or not published before retrying.`
            : mapped.message,
          finishedAt: new Date(),
        },
      });
      await tx.post.update({ where: { id: post.id }, data: { status: "FAILED" } });
      await audit(
        {
          userId,
          actorType: options.trigger === "USER" ? "USER" : "SYSTEM",
          action: mapped.ambiguous ? "publishing.outcome_unknown" : "publishing.failed",
          entityType: "PublishingAttempt",
          entityId: attempt.id,
          metadata: { postId: post.id, code: mapped.code, status: mapped.status },
        },
        tx,
      );
    });
    if (mapped.code === "UNAUTHORIZED") {
      await db.connectedAccount.update({ where: { id: account.id }, data: { status: "REVOKED", lastError: mapped.message } });
    }
    logger.warn("publishing.failed", { postId: post.id, code: mapped.code, ambiguous: mapped.ambiguous });
    await notify(userId, {
      type: "PUBLISH_FAILED",
      title: mapped.ambiguous ? "Publishing outcome unknown — please verify" : "Publishing failed",
      body: `${post.title}: ${mapped.message}`,
      link: `/publishing?post=${post.id}`,
    });
    throw new AppError(mapped.code === "RATE_LIMITED" ? "RATE_LIMITED" : "PROVIDER_ERROR", mapped.message, { retryable: mapped.retryable, ambiguous: mapped.ambiguous });
  }
}

/** Owner resolves an UNKNOWN attempt after checking LinkedIn manually. */
export async function resolveUnknownAttempt(
  userId: string,
  attemptId: string,
  resolution: { published: true; url: string } | { published: false },
) {
  const attempt = await db.publishingAttempt.findFirst({ where: { id: attemptId, userId } });
  if (!attempt) throw notFound("Publishing attempt");
  if (attempt.status !== "UNKNOWN" && !(attempt.status === "IN_PROGRESS" && Date.now() - attempt.startedAt.getTime() > STALE_ATTEMPT_MS)) {
    throw new AppError("CONFLICT", "Only attempts with an unknown outcome can be resolved manually.");
  }
  await db.$transaction(async (tx) => {
    if (resolution.published) {
      const url = resolution.url.trim();
      if (!/^https:\/\/(www\.)?linkedin\.com\//i.test(url)) throw new AppError("VALIDATION", "Enter the LinkedIn post URL.");
      const urnMatch = url.match(/urn:li:(?:share|ugcPost|activity):\d+/);
      await tx.publishingAttempt.update({
        where: { id: attemptId },
        data: { status: "SUCCEEDED", linkedinPostUrl: url, linkedinPostUrn: urnMatch?.[0] ?? null, errorMessage: "Confirmed published manually by owner." },
      });
      const publishedPost = await tx.post.update({
        where: { id: attempt.postId },
        data: { status: "PUBLISHED", publishedAt: new Date(), linkedinPostUrl: url, linkedinPostUrn: urnMatch?.[0] ?? null },
      });
      if (publishedPost.carouselId) {
        await tx.carousel.updateMany({ where: { id: publishedPost.carouselId, userId }, data: { status: "POSTED" } });
      }
    } else {
      await tx.publishingAttempt.update({ where: { id: attemptId }, data: { status: "FAILED", errorMessage: "Owner confirmed the post was not published." } });
      await tx.post.update({ where: { id: attempt.postId }, data: { status: "FAILED" } });
    }
    await audit(
      { userId, action: "publishing.unknown_resolved", entityType: "PublishingAttempt", entityId: attemptId, metadata: { published: resolution.published } },
      tx,
    );
  });
}

export async function listPublishingHistory(userId: string, take = 100) {
  return db.publishingAttempt.findMany({
    where: { userId },
    orderBy: { startedAt: "desc" },
    take,
    include: {
      post: { select: { id: true, title: true, status: true, format: true } },
      postVersion: { select: { versionNumber: true } },
    },
  });
}
