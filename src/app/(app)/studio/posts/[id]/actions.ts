"use server";

import { z } from "zod";

import { applyHumanized, auditPost, proposeHumanization } from "@/agents/content-agent";
import { runAction } from "@/lib/actions";
import { requestApproval } from "@/services/approvals";
import { archivePost, createVersion, deletePostAsset, duplicatePost, restoreVersion, setPostFormat, updatePostMeta } from "@/services/posts";

const id = z.string().min(1).max(64);
const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);
const categoryEnum = z.enum(["EDUCATIONAL", "STORYTELLING", "PERSONAL_BRAND", "PROFESSIONAL_OPINION", "INDUSTRY_INSIGHT", "CASE_STUDY", "QUESTION", "LEAD_GENERATION", "PROMOTIONAL", "PROOF", "OTHER"]);

export async function saveVersionAction(input: { postId: string; content: string; hashtags: string[]; cta?: string | null; selectedHookIndex?: number | null }) {
  return runAction(async (user) => {
    const data = z
      .object({
        postId: id,
        content: z.string().max(3000),
        hashtags: z.array(z.string().max(80)).max(10),
        cta: z.string().max(300).nullable().optional(),
        selectedHookIndex: z.number().int().min(0).max(2).nullable().optional(),
      })
      .parse(input);
    const res = await createVersion(user.id, data.postId, {
      content: data.content,
      hashtags: data.hashtags,
      cta: data.cta ?? null,
      selectedHookIndex: data.selectedHookIndex ?? null,
      source: "MANUAL_EDIT",
      changeNote: "Edited in the editor.",
    });
    return { changed: res.changed, invalidated: res.invalidated, versionNumber: res.version.versionNumber };
  });
}

export async function updateMetaAction(input: { postId: string; title: string; category: string; language: string; tone: string; targetAudience: string }) {
  return runAction(async (user) => {
    const data = z
      .object({ postId: id, title: z.string().trim().min(1).max(200), category: categoryEnum, language: languageEnum, tone: z.string().max(80), targetAudience: z.string().max(200) })
      .parse(input);
    await updatePostMeta(user.id, data.postId, {
      title: data.title,
      category: data.category,
      language: data.language,
      tone: data.tone || null,
      targetAudience: data.targetAudience || null,
    });
  });
}

export async function proposeHumanizeAction(input: { postId: string; aiRewrite: boolean }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, aiRewrite: z.boolean() }).parse(input);
    return proposeHumanization({ userId: user.id }, data.postId, { aiRewrite: data.aiRewrite });
  }, { refresh: false });
}

export async function applyHumanizeAction(input: { postId: string; text: string; basedOnVersionId: string; accepted: number; total: number }) {
  return runAction(async (user) => {
    const data = z
      .object({ postId: id, text: z.string().min(1).max(3000), basedOnVersionId: id, accepted: z.number().int().min(0), total: z.number().int().min(0) })
      .parse(input);
    const res = await applyHumanized({ userId: user.id }, data.postId, {
      text: data.text,
      basedOnVersionId: data.basedOnVersionId,
      acceptedChanges: data.accepted,
      totalChanges: data.total,
    });
    return { versionNumber: res.version.versionNumber, invalidated: res.invalidated };
  });
}

export async function auditAction(input: { postId: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id }).parse(input);
    const report = await auditPost({ userId: user.id }, data.postId);
    return { overallScore: report.overallScore };
  });
}

export async function requestApprovalAction(input: { postId: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id }).parse(input);
    const approval = await requestApproval(user.id, data.postId);
    return { approvalId: approval.id };
  });
}

export async function duplicateAction(input: { postId: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id }).parse(input);
    const post = await duplicatePost(user.id, data.postId);
    return { postId: post.id };
  }, { refresh: false });
}

export async function restoreVersionAction(input: { postId: string; versionId: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, versionId: id }).parse(input);
    const res = await restoreVersion(user.id, data.postId, data.versionId);
    return { versionNumber: res.version.versionNumber };
  });
}

export async function archiveAction(input: { postId: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id }).parse(input);
    await archivePost(user.id, data.postId);
  }, { refresh: false });
}

export async function setFormatAction(input: { postId: string; format: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, format: z.enum(["TEXT", "IMAGE", "VIDEO", "DOCUMENT"]) }).parse(input);
    await setPostFormat(user.id, data.postId, data.format);
  });
}

export async function deleteAssetAction(input: { assetId: string }) {
  return runAction(async (user) => {
    const data = z.object({ assetId: id }).parse(input);
    await deletePostAsset(user.id, data.assetId);
  });
}
