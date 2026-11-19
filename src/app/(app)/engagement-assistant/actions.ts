"use server";

import { z } from "zod";

import { draftComment, draftCommentBatch, draftFollowUpComment, editCommentText, triageReplies } from "@/agents/engagement-agent";
import { MAX_COMMENTS_PER_BATCH, parseBatchPosts, parsePastedComments } from "@/lib/engagement/formats";
import { runAction } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import {
  approveCommentPublication,
  discardCommentDraft,
  markCommentPostedManually,
  publishCommentViaApi,
  requestCommentApproval,
  selectCommentOption,
} from "@/services/comments";
import { createLeadFromReply, discardReplyDraft, markReplyPostedManually, saveReplyEdit, selectReplySuggestion } from "@/services/replies";

const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);
const idSchema = z.string().trim().min(1).max(64);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

// ---------------------------------------------------------------------------------------------
// Comments (Module 10)
// ---------------------------------------------------------------------------------------------

const commentSchema = z.object({
  postText: z.string().trim().min(20, "Paste the post text (at least a sentence).").max(6000),
  postUrl: optionalText(2000),
  authorName: optionalText(120),
  authorRole: optionalText(200),
  angle: optionalText(2000),
  language: languageEnum,
  optionCount: z.union([z.literal(2), z.literal(3)]).default(2),
});

export async function draftCommentAction(input: z.input<typeof commentSchema>) {
  return runAction(
    async (user) => {
      const data = commentSchema.parse(input);
      return draftComment({ userId: user.id }, data);
    },
    { refresh: false },
  );
}

const batchSchema = z.object({
  raw: z.string().max(80_000),
  angle: optionalText(2000),
  language: languageEnum,
});

export async function draftCommentBatchAction(input: z.input<typeof batchSchema>) {
  return runAction(
    async (user) => {
      const data = batchSchema.parse(input);
      const { posts } = parseBatchPosts(data.raw);
      return draftCommentBatch({ userId: user.id }, { posts, angle: data.angle, language: data.language });
    },
    { refresh: false },
  );
}

const followUpSchema = z.object({
  parentId: idSchema,
  reply: z.string().trim().min(2, "Paste the reply you got.").max(3000),
  replierName: optionalText(120),
});

export async function draftFollowUpAction(input: z.input<typeof followUpSchema>) {
  return runAction(async (user) => {
    const data = followUpSchema.parse(input);
    return draftFollowUpComment({ userId: user.id }, data);
  });
}

export async function selectCommentOptionAction(input: { id: string; index: number }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, index: z.number().int().min(0).max(5) }).parse(input);
    await selectCommentOption(user.id, data.id, data.index);
  });
}

export async function editCommentAction(input: { id: string; text: string }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, text: z.string().trim().min(1, "The comment cannot be empty.").max(1250) }).parse(input);
    await editCommentText({ userId: user.id }, data.id, data.text);
  });
}

export async function markCommentPostedAction(input: { id: string }) {
  return runAction(async (user) => {
    await markCommentPostedManually(user.id, idSchema.parse(input.id));
  });
}

export async function discardCommentAction(input: { id: string }) {
  return runAction(async (user) => {
    await discardCommentDraft(user.id, idSchema.parse(input.id));
  });
}

export async function requestCommentApprovalAction(input: { id: string }) {
  return runAction(async (user) => {
    const approval = await requestCommentApproval(user.id, idSchema.parse(input.id));
    return { approvalId: approval.id };
  });
}

export async function approveCommentAction(input: { approvalId: string; expectedText: string }) {
  return runAction(async (user) => {
    const data = z.object({ approvalId: idSchema, expectedText: z.string().max(1250) }).parse(input);
    await approveCommentPublication(user.id, data.approvalId, data.expectedText);
  });
}

export async function publishCommentAction(input: { id: string; confirmed: boolean }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, confirmed: z.literal(true, { error: "Confirm before publishing." }) }).parse(input);
    return publishCommentViaApi(user.id, data.id, { confirmed: data.confirmed });
  });
}

// ---------------------------------------------------------------------------------------------
// Replies (Module 11)
// ---------------------------------------------------------------------------------------------

const rowSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  role: optionalText(200),
  text: z.string().trim().min(1, "Comment text is required.").max(3000),
});

const repliesSchema = z.object({
  postId: optionalText(64),
  postText: optionalText(6000),
  threadUrl: optionalText(2000),
  mode: z.enum(["paste", "rows"]),
  pasted: z.string().max(200_000).optional(),
  rows: z.array(rowSchema).max(MAX_COMMENTS_PER_BATCH).optional(),
  language: languageEnum,
});

export async function triageRepliesAction(input: z.input<typeof repliesSchema>) {
  return runAction(
    async (user) => {
      const data = repliesSchema.parse(input);
      const comments = data.mode === "paste" ? parsePastedComments(data.pasted ?? "").comments : (data.rows ?? []);
      if (!comments.length) throw new AppError("VALIDATION", "No comments found. Use one block per comment: first line \"Name — Role\", then the comment.");
      return triageReplies(
        { userId: user.id },
        { postId: data.postId, postText: data.postText, threadUrl: data.threadUrl, comments, language: data.language },
      );
    },
    { refresh: false },
  );
}

export async function selectReplyAction(input: { id: string; index: number }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, index: z.number().int().min(0).max(3) }).parse(input);
    await selectReplySuggestion(user.id, data.id, data.index);
  });
}

export async function editReplyAction(input: { id: string; text: string }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, text: z.string().trim().min(1).max(1250) }).parse(input);
    await saveReplyEdit(user.id, data.id, data.text);
  });
}

export async function markReplyPostedAction(input: { id: string }) {
  return runAction(async (user) => {
    await markReplyPostedManually(user.id, idSchema.parse(input.id));
  });
}

export async function discardReplyAction(input: { id: string }) {
  return runAction(async (user) => {
    await discardReplyDraft(user.id, idSchema.parse(input.id));
  });
}

export async function createLeadFromReplyAction(input: { id: string }) {
  return runAction(async (user) => {
    const lead = await createLeadFromReply(user.id, idSchema.parse(input.id));
    return { leadId: lead.id, fullName: lead.fullName };
  });
}
