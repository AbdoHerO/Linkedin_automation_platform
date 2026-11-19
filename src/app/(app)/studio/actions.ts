"use server";

import { z } from "zod";

import { generateAngles, generatePostDraft } from "@/agents/content-agent";
import { runAction } from "@/lib/actions";
import { createPost } from "@/services/posts";

const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);
const categoryEnum = z.enum([
  "EDUCATIONAL",
  "STORYTELLING",
  "PERSONAL_BRAND",
  "PROFESSIONAL_OPINION",
  "INDUSTRY_INSIGHT",
  "CASE_STUDY",
  "QUESTION",
  "LEAD_GENERATION",
  "PROMOTIONAL",
  "PROOF",
  "OTHER",
]);

const generateSchema = z.object({
  idea: z.string().trim().min(5, "Describe the idea in at least a few words.").max(4000),
  language: languageEnum,
  category: categoryEnum.optional(),
  length: z.enum(["SHORT", "MEDIUM", "LONG"]),
  tone: z.string().trim().max(80).optional(),
  targetAudience: z.string().trim().max(200).optional(),
  cta: z.string().trim().max(200).optional(),
  angle: z.string().trim().max(600).optional(),
  hookFormulaId: z.number().int().min(1).max(21).nullable().optional(),
});

export async function generateDraftAction(input: z.input<typeof generateSchema>) {
  return runAction(async (user) => {
    const data = generateSchema.parse(input);
    const res = await generatePostDraft({ userId: user.id }, { ...data, save: true });
    return { postId: res.post!.id, title: res.post!.title, needsInput: res.draft.needsInput.length };
  }, { refresh: false });
}

export async function generateAnglesAction(input: { idea: string; language: string; targetAudience?: string }) {
  return runAction(async (user) => {
    const data = z
      .object({ idea: z.string().trim().min(5).max(4000), language: languageEnum, targetAudience: z.string().max(200).optional() })
      .parse(input);
    return generateAngles({ userId: user.id }, data);
  }, { refresh: false });
}

const manualSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(3000),
  language: languageEnum,
  category: categoryEnum,
});

export async function createManualPostAction(input: z.input<typeof manualSchema>) {
  return runAction(async (user) => {
    const data = manualSchema.parse(input);
    const post = await createPost(user.id, {
      title: data.title,
      origin: "MANUAL",
      content: data.content,
      language: data.language,
      category: data.category,
      source: "MANUAL_EDIT",
      changeNote: "Written manually.",
    });
    return { postId: post.id };
  }, { refresh: false });
}
