"use server";

import { z } from "zod";

import { regeneratePost } from "@/agents/content-agent";
import { runAction } from "@/lib/actions";
import { approve, reject, withdrawApproval } from "@/services/approvals";
import { schedulePost } from "@/services/jobs";
import { publishPost, publishPreflight } from "@/services/publishing";
import { emitWorkflowEvent } from "@/services/workflows/engine";

const id = z.string().min(1).max(64);

export async function approveAction(input: { approvalId: string; expectedVersionId: string; note?: string }) {
  return runAction(async (user) => {
    const data = z.object({ approvalId: id, expectedVersionId: id, note: z.string().max(500).optional() }).parse(input);
    const approval = await approve(user.id, data.approvalId, { expectedVersionId: data.expectedVersionId, note: data.note ?? null });
    // Event for "New approved draft" workflows (they still obey policies and auto-publish switches).
    if (approval.postId) await emitWorkflowEvent(user.id, "APPROVED_DRAFT", { postId: approval.postId, approvalId: approval.id });
    return { approvalId: approval.id };
  });
}

export async function rejectAction(input: { approvalId: string; expectedVersionId: string; note?: string }) {
  return runAction(async (user) => {
    const data = z.object({ approvalId: id, expectedVersionId: id, note: z.string().max(500).optional() }).parse(input);
    await reject(user.id, data.approvalId, { expectedVersionId: data.expectedVersionId, note: data.note ?? null });
  });
}

export async function withdrawAction(input: { approvalId: string }) {
  return runAction(async (user) => {
    await withdrawApproval(user.id, z.object({ approvalId: id }).parse(input).approvalId);
  });
}

export async function regenerateAction(input: { postId: string }) {
  return runAction(async (user) => {
    const res = await regeneratePost({ userId: user.id }, z.object({ postId: id }).parse(input).postId);
    return { versionNumber: res.version.versionNumber };
  });
}

export async function scheduleAction(input: { postId: string; runAt: string }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, runAt: z.string().datetime({ offset: true }) }).parse(input);
    const job = await schedulePost(user.id, data.postId, new Date(data.runAt), { scheduledBy: "USER" });
    return { runAt: job.runAt.toISOString() };
  });
}

export async function preflightAction(input: { postId: string }) {
  return runAction(async (user) => publishPreflight(user.id, z.object({ postId: id }).parse(input).postId, { trigger: "USER", confirmed: true }), { refresh: false });
}

export async function publishNowAction(input: { postId: string; confirm: boolean }) {
  return runAction(async (user) => {
    const data = z.object({ postId: id, confirm: z.literal(true) }).parse(input);
    const res = await publishPost(user.id, data.postId, { trigger: "USER", confirmed: data.confirm });
    return { url: res.attempt.linkedinPostUrl ?? null, alreadyPublished: res.alreadyPublished };
  });
}
