"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { approveNow, generateContentPost, setAutoPublish, updateDailySettings } from "@/services/content";
import { markNotificationsRead } from "@/services/notifications";
import { generatePostImage, removePostImage } from "@/services/post-images";
import { archivePost } from "@/services/posts";
import { generateWeeklyNewsNow, updateWeeklyNewsSettings } from "@/services/weekly-news";
import { emitWorkflowEvent } from "@/services/workflows/engine";

const id = z.string().min(1).max(64);
const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);

const generateSchema = z.object({
  idea: z.string().trim().max(4000).optional(),
  language: languageEnum.optional(),
  length: z.enum(["SHORT", "MEDIUM", "LONG"]).optional(),
  category: z.string().max(40).optional(),
  tone: z.string().trim().max(80).optional(),
  hookFormulaId: z.number().int().min(1).max(21).nullable().optional(),
});

/** Step 1 of "Generate post": the text (Claude). The image is a second request (keeps each under the proxy timeout). */
export async function generateContentAction(input: z.input<typeof generateSchema>) {
  return runAction(async (user) => {
    const res = await generateContentPost({ userId: user.id }, generateSchema.parse(input));
    return { postId: res.post.id, title: res.post.title, source: res.source, needsInput: res.needsInput };
  });
}

export async function generateImageAction(input: { postId: string; mode: "auto" | "template" | "ai" }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, mode: z.enum(["auto", "template", "ai"]) }).parse(input);
    return generatePostImage({ userId: user.id }, data.postId, data.mode);
  });
}

export async function removeImageAction(input: { postId: string }) {
  return runAction(async (user) => removePostImage(user.id, z.object({ postId: id }).parse(input).postId), { message: "Image removed." });
}

export async function approveNowAction(input: { postId: string; versionId: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, versionId: id }).parse(input);
    const approval = await approveNow(user.id, data.postId, data.versionId);
    // Event for "New approved draft" workflows (they still obey policies and auto-publish switches).
    if (approval.postId) await emitWorkflowEvent(user.id, "APPROVED_DRAFT", { postId: approval.postId, approvalId: approval.id });
    return { ok: true };
  }, { message: "Approved. Publish it now or schedule it." });
}

export async function setAutoPublishAction(input: { on: boolean }) {
  return runAction(async (user) => setAutoPublish(user.id, z.object({ on: z.boolean() }).parse(input).on));
}

const dailySchema = z.object({
  dailyGeneration: z.boolean().optional(),
  postingDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  postingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 08:30.").optional(),
  contentTopics: z.array(z.string().trim().max(160)).max(20).optional(),
  imageMode: z.enum(["auto", "template", "ai", "none"]).optional(),
  autoPublishMinQuality: z.number().int().min(0).max(100).optional(),
  autoPublishMinHuman: z.number().int().min(0).max(100).optional(),
});

export async function updateDailySettingsAction(input: z.input<typeof dailySchema>) {
  return runAction(async (user) => updateDailySettings(user.id, dailySchema.parse(input)), { message: "Daily posts settings saved." });
}

export async function archiveContentAction(input: { postId: string }) {
  return runAction(async (user) => {
    await archivePost(user.id, z.object({ postId: id }).parse(input).postId);
  });
}

export async function markNotificationsReadAction() {
  return runAction(async (user) => markNotificationsRead(user.id), { message: "Notifications marked as read." });
}

const weeklyNewsSchema = z.object({
  enabled: z.boolean().optional(),
  day: z.number().int().min(0).max(6).optional(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 10:00.").optional(),
  sources: z.array(z.enum(["HACKER_NEWS", "DEV_TO", "THE_HACKER_NEWS"])).min(1, "Choose at least one source.").max(3).optional(),
  tags: z.array(z.string().trim().max(30)).max(12).optional(),
});

export async function updateWeeklyNewsAction(input: z.input<typeof weeklyNewsSchema>) {
  return runAction(async (user) => {
    await updateWeeklyNewsSettings(user.id, weeklyNewsSchema.parse(input));
  }, { message: "Weekly tech news settings saved." });
}

/** Writes this week's news post now, as a draft for review (it does not replace the automatic weekly run). */
export async function generateWeeklyNewsNowAction() {
  return runAction(async (user) => {
    const res = await generateWeeklyNewsNow(user.id);
    return { postId: res.postId, stories: res.stories, issues: res.issues, sourceErrors: res.sourceErrors };
  });
}
