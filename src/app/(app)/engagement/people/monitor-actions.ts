"use server";

import { z } from "zod";

import { analyzeEngagementImport, checkThread } from "@/agents/insights-agent";
import { runAction } from "@/lib/actions";
import { addEngagerToCrm, createEngagementImport, deleteEngagementImport, fetchEngagementViaApify } from "@/services/engagement-monitor";

const id = z.string().min(1).max(64);
const optionalText = (max: number) => z.string().max(max).optional();

const importSchema = z.object({
  kind: z.enum(["ENGAGERS", "COMMENT_THREAD"]),
  postUrl: optionalText(500),
  postText: optionalText(10_000),
  rawText: z.string().min(1, "Paste the engagement data").max(100_000, "Pasted text is limited to 100,000 characters"),
  ownerName: optionalText(120),
  defaultType: z.enum(["liker", "commenter", "reposter", "unknown"]).optional(),
});

export async function createEngagementImportAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = importSchema.parse(input);
      const row = await createEngagementImport(user.id, { ...data, postUrl: data.postUrl || null, postText: data.postText || null, ownerName: data.ownerName || null });
      return { id: row.id };
    },
    { message: "Engagement saved" },
  );
}

export async function analyzeEngagementAction(importId: string, input: unknown) {
  return runAction(
    async (user) => {
      const { icp } = z.object({ icp: optionalText(3000) }).parse(input ?? {});
      const analysis = await analyzeEngagementImport({ userId: user.id }, id.parse(importId), { icp: icp || null });
      return { tiers: analysis.tiers };
    },
    { message: "Grouped by who you want to reach" },
  );
}

export async function addEngagerToCrmAction(importId: string, index: number) {
  return runAction(async (user) => {
    const res = await addEngagerToCrm(user.id, id.parse(importId), z.number().int().min(1).max(10_000).parse(index));
    return { leadId: res.lead.id, alreadyAdded: res.alreadyAdded };
  });
}

export async function deleteEngagementImportAction(importId: string) {
  return runAction(
    async (user) => {
      await deleteEngagementImport(user.id, id.parse(importId));
      return null;
    },
    { message: "Import deleted" },
  );
}

const isoDate = z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid date and time");

const threadSchema = z.object({
  postUrl: optionalText(500),
  postAuthor: z.string().trim().min(1, "Who wrote the post?").max(120),
  postAuthorHeadline: optionalText(300),
  postText: optionalText(10_000),
  myComment: z.string().trim().min(1, "Paste your comment").max(3000),
  commentedAt: isoDate,
  authorReply: optionalText(3000),
  authorRepliedAt: z.union([z.literal(""), isoDate]).optional(),
  myRepliesInThread: z.number().int().min(0).max(20).default(0),
  authorDeletedReply: z.boolean().default(false),
  language: z.enum(["EN", "FR", "AR", "DARIJA"]).default("EN"),
});

export async function checkThreadAction(input: unknown) {
  return runAction(async (user) => {
    const data = threadSchema.parse(input);
    return checkThread(
      { userId: user.id },
      {
        ...data,
        postUrl: data.postUrl || null,
        postText: data.postText || null,
        postAuthorHeadline: data.postAuthorHeadline || null,
        authorReply: data.authorReply || null,
        commentedAt: new Date(data.commentedAt),
        authorRepliedAt: data.authorRepliedAt ? new Date(data.authorRepliedAt) : null,
      },
    );
  });
}

const fetchSchema = z.object({
  kind: z.enum(["ENGAGERS", "COMMENT_THREAD"]),
  postUrl: z.string().trim().min(1, "Enter your post URL").max(500),
  ownPostConfirmed: z.boolean(),
  maxItems: z.number().int().min(1).max(200).default(50),
  ownerName: optionalText(120),
});

export async function fetchViaApifyAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = fetchSchema.parse(input);
      const row = await fetchEngagementViaApify(user.id, { ...data, ownerName: data.ownerName || null });
      return { id: row.id };
    },
    { message: "Fetched via Apify (third-party data)" },
  );
}
