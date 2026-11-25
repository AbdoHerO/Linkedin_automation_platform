import "server-only";

import { z } from "zod";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { approve, requestApproval } from "@/services/approvals";
import { CONTENT_FILTERS, generateContentPost, getContentSettings, getToday, listContentFeed, setAutoPublish, updateDailySettings } from "@/services/content";
import { cancelScheduledPost, schedulePost } from "@/services/jobs";
import { getGoogleStatus } from "@/services/google-connection";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { listNotifications, markNotificationsRead } from "@/services/notifications";
import { attachPostMedia, generatePostImage, removePostImage } from "@/services/post-images";
import { archivePost, createPost, createVersion, getPost } from "@/services/posts";
import { publishPost } from "@/services/publishing";
import { getSettings } from "@/services/settings";
import { generateWeeklyNewsNow, getWeeklyNewsSettings, updateWeeklyNewsSettings } from "@/services/weekly-news";
import { emitWorkflowEvent } from "@/services/workflows/engine";

import { defineTool } from "./define";

const id = z.string().trim().min(1).max(64);
const language = z.enum(["EN", "FR", "AR", "DARIJA"]);
const category = z.enum(["EDUCATIONAL", "STORYTELLING", "PERSONAL_BRAND", "PROFESSIONAL_OPINION", "INDUSTRY_INSIGHT", "CASE_STUDY", "QUESTION", "LEAD_GENERATION", "PROMOTIONAL", "PROOF", "OTHER"]);
const PLACEHOLDER = /\{\{[^}]+\}\}/g;

async function postSummary(userId: string, postId: string) {
  const post = await getPost(userId, postId);
  const v = post.currentVersion;
  const latestApproval = post.approvals[0] ?? null;
  return {
    id: post.id,
    title: post.title,
    status: post.status,
    format: post.format,
    language: post.language,
    category: post.category,
    currentVersion: v
      ? { id: v.id, number: v.versionNumber, content: v.content, hashtags: v.hashtags, cta: v.cta, hookAlternatives: v.hookAlternatives, humanScore: v.humanScore, qualityScore: v.qualityScore, createdAt: v.createdAt }
      : null,
    missingFacts: [...new Set(v?.content.match(PLACEHOLDER) ?? [])],
    approval: latestApproval ? { status: latestApproval.status, versionId: latestApproval.postVersionId, decidedAt: latestApproval.decidedAt, note: latestApproval.decisionNote } : null,
    images: post.assets.filter((a) => a.kind === "IMAGE").map((a) => ({ id: a.id, altText: a.altText })),
    scheduledAt: post.scheduledJobs[0]?.runAt ?? null,
    linkedinPostUrl: post.linkedinPostUrl,
    publishedAt: post.publishedAt,
    versions: post.versions.length,
    lastAttempt: post.publishingAttempts[0] ? { status: post.publishingAttempts[0].status, error: post.publishingAttempts[0].errorMessage } : null,
  };
}

export const CONTENT_TOOLS = [
  defineTool({
    name: "get_account",
    title: "Who am I",
    description:
      "The account this token acts for: name, language and timezone settings, LinkedIn connection (can it publish?), this token's permissions, and today's summary (posts waiting for review, next scheduled post, new job matches). Call this first.",
    scope: "read",
    input: {},
    async run(ctx) {
      const [user, settings, linkedin, today, gmail] = await Promise.all([
        db.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { name: true, email: true, role: true } }),
        getSettings(ctx.userId),
        getConnectionStatus(ctx.userId),
        getToday(ctx.userId),
        getGoogleStatus(ctx.userId),
      ]);
      return {
        user,
        settings: { timezone: settings.timezone, defaultLanguage: settings.defaultLanguage, defaultTone: settings.defaultTone, linkedinHandle: settings.linkedinHandle, monthlyAiBudgetUsd: settings.monthlyAiBudgetUsd },
        linkedin: { connected: linkedin.connected, canPublish: linkedin.canPublish, displayName: linkedin.displayName, status: linkedin.status, daysLeft: linkedin.daysLeft },
        gmail: { connected: gmail.connected, canSend: gmail.canSend, email: gmail.email },
        token: { name: ctx.tokenName, scopes: ctx.scopes },
        today,
      };
    },
  }),
  defineTool({
    name: "list_posts",
    title: "List posts",
    description: "Posts in the Content workspace, newest first. filter: review (drafts and posts waiting for approval), ready (approved), scheduled, published, failed, all.",
    scope: "read",
    input: { filter: z.enum(CONTENT_FILTERS).default("all"), limit: z.number().int().min(1).max(60).default(20) },
    async run(ctx, a) {
      const cards = await listContentFeed(ctx.userId, a.filter, a.limit);
      return cards.map((c) => ({ ...c, text: c.text.length > 600 ? `${c.text.slice(0, 600)}…` : c.text }));
    },
  }),
  defineTool({
    name: "get_post",
    title: "Get a post",
    description: "One post with its current version (full text, hashtags, the three hook options), missing facts ({{placeholders}}), approval state, image, schedule and LinkedIn link. currentVersion.id is what approve_post needs.",
    scope: "read",
    input: { postId: id },
    run: (ctx, a) => postSummary(ctx.userId, a.postId),
  }),
  defineTool({
    name: "generate_post",
    policy: "GENERATE_CONTENT",
    title: "Generate a post with AI",
    description:
      "Claude writes a LinkedIn post in the owner's voice, from their real career facts (missing facts become {{placeholders}}). Leave idea empty to let the app pick from the plan, idea bank or topics. Takes up to a minute; uses the AI budget. The post waits in review: it is never published by this tool.",
    scope: "write",
    input: {
      idea: z.string().trim().max(4000).optional(),
      language: language.optional(),
      length: z.enum(["SHORT", "MEDIUM", "LONG"]).optional(),
      category: category.optional(),
      tone: z.string().trim().max(80).optional(),
    },
    async run(ctx, a) {
      const res = await generateContentPost({ userId: ctx.userId }, a);
      return { postId: res.post.id, ideaFrom: res.source, missingFacts: res.needsInput, next: "Check it with get_post, fill any {{placeholders}} with edit_post, optionally add_post_image, then approve_post." };
    },
  }),
  defineTool({
    name: "create_post",
    policy: "SAVE_DRAFT",
    title: "Create a post from your own text",
    description: "Save a post written by the agent or the owner as a draft (no AI call). It waits in review.",
    scope: "write",
    input: { content: z.string().trim().min(1).max(3000), title: z.string().trim().max(200).optional(), language: language.optional(), category: category.optional() },
    async run(ctx, a) {
      const settings = await getSettings(ctx.userId);
      const post = await createPost(ctx.userId, {
        title: a.title || a.content.split(/\r?\n/)[0]!.slice(0, 80),
        origin: "MANUAL",
        content: a.content,
        language: a.language ?? settings.defaultLanguage,
        category: a.category ?? "OTHER",
        source: "MANUAL_EDIT",
        changeNote: `Written by AI agent "${ctx.tokenName}".`,
      });
      return { postId: post.id, versionId: post.currentVersionId };
    },
  }),
  defineTool({
    name: "edit_post",
    policy: "SAVE_DRAFT",
    title: "Edit a post (new version)",
    description: "Save new text (and optionally hashtags / call to action) as a new version. If the post was approved or scheduled, that approval is invalidated and the schedule cancelled: it must be approved again.",
    scope: "write",
    input: { postId: id, content: z.string().trim().min(1).max(3000), hashtags: z.array(z.string().max(80)).max(10).optional(), cta: z.string().max(300).nullable().optional() },
    async run(ctx, a) {
      const res = await createVersion(ctx.userId, a.postId, { content: a.content, hashtags: a.hashtags, cta: a.cta, source: "MANUAL_EDIT", changeNote: `Edited by AI agent "${ctx.tokenName}".` });
      return { postId: a.postId, versionId: res.version.id, versionNumber: res.version.versionNumber, changed: res.changed, approvalsInvalidated: res.invalidated };
    },
  }),
  defineTool({
    name: "add_post_image",
    policy: "GENERATE_CONTENT",
    title: "Add or replace the post image",
    description: "mode: template (a clean card with a number, quote or list from the post; free), ai (OpenAI illustration; needs the server's OpenAI key; paid), auto (the AI picks). Replaces any existing image and creates a new version (approval must be given again).",
    scope: "write",
    input: { postId: id, mode: z.enum(["auto", "template", "ai"]).default("auto") },
    run: (ctx, a) => generatePostImage({ userId: ctx.userId }, a.postId, a.mode),
  }),
  defineTool({
    name: "attach_post_media",
    policy: "SAVE_DRAFT",
    title: "Attach a ready-made image, GIF or PDF to a post",
    description:
      "Attach your own media to a post, replacing its current media: kind IMAGE (PNG, JPEG or animated GIF, max 8 MB; LinkedIn plays GIFs of up to 250 frames) or DOCUMENT (a PDF shown as a swipeable carousel, max 20 MB). base64 is the file content (a data: URL is accepted). The type is checked from the content. Creates a new version, so approve the post again afterwards.",
    scope: "write",
    input: {
      postId: id,
      kind: z.enum(["IMAGE", "DOCUMENT"]).default("IMAGE"),
      base64: z.string().min(16).max(28_500_000),
      fileName: z.string().trim().min(1).max(200),
      altText: z.string().max(1000).nullable().optional(),
      title: z.string().max(200).nullable().optional(),
    },
    run: (ctx, a) => attachPostMedia(ctx.userId, a.postId, { kind: a.kind, base64: a.base64, fileName: a.fileName, altText: a.altText ?? null, title: a.title ?? null }),
  }),
  defineTool({
    name: "remove_post_image",
    title: "Remove the post image",
    description: "Remove the image from a post (new version; approval must be given again).",
    scope: "write",
    input: { postId: id },
    run: (ctx, a) => removePostImage(ctx.userId, a.postId),
  }),
  defineTool({
    name: "delete_post",
    title: "Delete a post",
    description: "Archive a post that is not published (it leaves the workspace). Nothing on LinkedIn changes.",
    scope: "write",
    input: { postId: id },
    annotations: { destructiveHint: true },
    async run(ctx, a) {
      await archivePost(ctx.userId, a.postId);
      return { deleted: a.postId };
    },
  }),
  defineTool({
    name: "approve_post",
    policy: "REQUEST_APPROVAL",
    title: "Approve a post version",
    description:
      "Approve the exact version you reviewed (versionId = get_post currentVersion.id), in the owner's name, like clicking Approve. Refused while {{placeholders}} remain or if the post changed since. Approval does not publish: use publish_post_now or schedule_post.",
    scope: "approve",
    input: { postId: id, versionId: id, note: z.string().max(400).optional() },
    async run(ctx, a) {
      const post = await db.post.findFirst({ where: { id: a.postId, userId: ctx.userId, deletedAt: null }, select: { currentVersionId: true } });
      if (!post) throw new AppError("NOT_FOUND", "Post not found.");
      if (post.currentVersionId !== a.versionId) throw new AppError("CONFLICT", "This post changed since you read it. Call get_post again and approve the current version.");
      const approval = await requestApproval(ctx.userId, a.postId);
      if (approval.status === "APPROVED") return { approved: true, approvalId: approval.id, alreadyApproved: true };
      const done = await approve(ctx.userId, approval.id, { expectedVersionId: a.versionId, note: [`Approved by AI agent "${ctx.tokenName}".`, a.note].filter(Boolean).join(" ") });
      if (done.postId) await emitWorkflowEvent(ctx.userId, "APPROVED_DRAFT", { postId: done.postId, approvalId: done.id });
      return { approved: done.status === "APPROVED", approvalId: done.id };
    },
  }),
  defineTool({
    name: "publish_post_now",
    policy: "PUBLISH_POST",
    title: "Publish an approved post on LinkedIn now",
    description: "Publishes the approved current version on the owner's LinkedIn profile, after live checks (connection, approval bound to this exact version, daily limit, policies). This is visible to the owner's network.",
    scope: "publish",
    input: { postId: id },
    annotations: { destructiveHint: true, openWorldHint: true },
    async run(ctx, a) {
      const res = await publishPost(ctx.userId, a.postId, { trigger: "USER", confirmed: true });
      const post = await db.post.findUnique({ where: { id: a.postId }, select: { status: true, linkedinPostUrl: true } });
      return { status: post?.status, linkedinPostUrl: post?.linkedinPostUrl ?? null, alreadyPublished: "alreadyPublished" in res ? res.alreadyPublished : false };
    },
  }),
  defineTool({
    name: "schedule_post",
    policy: "PUBLISH_POST",
    title: "Schedule an approved post",
    description: "Schedule an approved post for a future time (ISO 8601 with offset, e.g. 2026-11-25T08:30:00+01:00). The same checks as publishing run again at that time.",
    scope: "publish",
    input: { postId: id, at: z.string().datetime({ offset: true }) },
    annotations: { openWorldHint: true },
    async run(ctx, a) {
      const job = await schedulePost(ctx.userId, a.postId, new Date(a.at), { scheduledBy: "USER" });
      return { scheduled: true, runAt: job.runAt, jobId: job.id };
    },
  }),
  defineTool({
    name: "unschedule_post",
    policy: "PUBLISH_POST",
    title: "Unschedule a post",
    description: "Cancel the scheduled publication of a post. It stays approved.",
    scope: "publish",
    input: { postId: id },
    async run(ctx, a) {
      const cancelled = await cancelScheduledPost(ctx.userId, a.postId);
      return { cancelled };
    },
  }),
  defineTool({
    name: "get_daily_posts_settings",
    title: "Daily posts settings",
    description: "Daily generation on/off, posting days (0=Sunday … 6=Saturday), posting time, topics, image style, Auto Publish state and its rules (minimum quality and human score).",
    scope: "read",
    input: {},
    run: (ctx) => getContentSettings(ctx.userId),
  }),
  defineTool({
    name: "update_daily_posts_settings",
    title: "Change daily posts settings",
    description: "Change any of: dailyGeneration, postingDays (0-6), postingTime (HH:MM), contentTopics, imageMode (auto|template|ai|none), autoPublishMinQuality, autoPublishMinHuman. Turning Auto Publish itself on or off is set_auto_publish.",
    scope: "write",
    input: {
      dailyGeneration: z.boolean().optional(),
      postingDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
      postingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      contentTopics: z.array(z.string().trim().max(160)).max(20).optional(),
      imageMode: z.enum(["auto", "template", "ai", "none"]).optional(),
      autoPublishMinQuality: z.number().int().min(0).max(100).optional(),
      autoPublishMinHuman: z.number().int().min(0).max(100).optional(),
    },
    async run(ctx, a) {
      await updateDailySettings(ctx.userId, a);
      return getContentSettings(ctx.userId);
    },
  }),
  defineTool({
    name: "get_weekly_news",
    title: "Weekly tech news settings",
    description: "The weekly tech-news post: on/off, day (0 = Sunday … 6 = Saturday) and local time, sources (HACKER_NEWS = news.ycombinator.com, DEV_TO = dev.to via the Forem API, THE_HACKER_NEWS = thehackernews.com) and the topic tags, plus the last automatic run.",
    scope: "read",
    input: {},
    run: (ctx) => getWeeklyNewsSettings(ctx.userId),
  }),
  defineTool({
    name: "update_weekly_news",
    policy: "GENERATE_CONTENT",
    title: "Change the weekly tech news settings",
    description: "Turn the weekly news post on or off and set its day, time, sources and DEV topic tags. On that day, about two hours before the time, the app reads the sources, picks 3-5 stories for the owner's topics and writes one post with the source links and an image card. It then follows Auto Publish: published at the time only if Auto Publish is ON and every rule passes, otherwise it waits for review.",
    scope: "write",
    input: {
      enabled: z.boolean().optional(),
      day: z.number().int().min(0).max(6).optional(),
      time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      sources: z.array(z.enum(["HACKER_NEWS", "DEV_TO", "THE_HACKER_NEWS"])).min(1).max(3).optional(),
      tags: z.array(z.string().trim().min(1).max(30)).min(1).max(12).optional(),
    },
    run: (ctx, a) => updateWeeklyNewsSettings(ctx.userId, a),
  }),
  defineTool({
    name: "generate_weekly_news",
    policy: "GENERATE_CONTENT",
    title: "Write this week's tech news post now",
    description: "Reads the week's news from the chosen sources and writes the weekly post now, with its image card, as a DRAFT for review (it is never approved or scheduled by this tool). Returns postId, the number of stories, source errors and failed checks. Takes up to a minute; uses two AI calls.",
    scope: "write",
    input: {},
    run: (ctx) => generateWeeklyNewsNow(ctx.userId),
  }),
  defineTool({
    name: "set_auto_publish",
    policy: "PUBLISH_POST",
    title: "Turn Auto Publish on or off",
    description: "ON: each system-written post (the daily AI posts and the weekly tech news post) that passes ALL the owner's rules (quality, human score, no missing facts, source links checked, LinkedIn ready) is approved by the system and scheduled. OFF cancels those automatic schedules. Requires LinkedIn to be connected.",
    scope: "publish",
    input: { on: z.boolean() },
    annotations: { openWorldHint: true },
    async run(ctx, a) {
      await setAutoPublish(ctx.userId, a.on);
      return getContentSettings(ctx.userId);
    },
  }),
  defineTool({
    name: "list_notifications",
    title: "Notifications",
    description: "Recent in-app notifications (posts ready, publications, failures, new job matches).",
    scope: "read",
    input: { limit: z.number().int().min(1).max(50).default(20) },
    run: (ctx, a) => listNotifications(ctx.userId, a.limit),
  }),
  defineTool({
    name: "mark_notifications_read",
    title: "Mark notifications read",
    description: "Mark the given notifications (or all when ids is omitted) as read.",
    scope: "write",
    input: { ids: z.array(id).max(100).optional() },
    async run(ctx, a) {
      await markNotificationsRead(ctx.userId, a.ids);
      return { ok: true };
    },
  }),
];
