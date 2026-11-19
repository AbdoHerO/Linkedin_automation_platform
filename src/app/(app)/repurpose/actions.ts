"use server";

import { z } from "zod";

import { analyzeRepurposeSource, draftRepurposedPost, fetchArticleForRepurpose } from "@/agents/repurposing-agent";
import { runAction } from "@/lib/actions";
import { SOURCE_TYPES, deleteRepurposeSession } from "@/services/repurpose";

const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);
const idSchema = z.string().trim().min(1).max(64);

export async function fetchArticleAction(url: string) {
  return runAction(
    async (user) => {
      const data = z.string().trim().min(8, "Paste the article link.").max(2000).parse(url);
      return fetchArticleForRepurpose({ userId: user.id }, data);
    },
    { refresh: false },
  );
}

const analyzeSchema = z.object({
  sourceType: z.enum(SOURCE_TYPES),
  text: z.string().max(200_000).optional(),
  title: z.string().trim().max(200).optional(),
  sourceRef: z.string().trim().max(2000).optional(),
  fileName: z.string().trim().max(255).optional(),
  assetId: idSchema.optional(),
  ownership: z.enum(["OWN", "THIRD_PARTY"]),
  author: z.string().trim().max(200).optional(),
  language: languageEnum,
  audience: z.string().trim().max(300).optional(),
  postsTarget: z.number().int().min(4).max(6).optional(),
});

export async function analyzeSourceAction(input: z.input<typeof analyzeSchema>) {
  return runAction(async (user) => {
    const data = analyzeSchema.parse(input);
    return analyzeRepurposeSource({ userId: user.id }, data);
  });
}

/** "Draft this one" — one post at a time, through the Post Writer (origin REPURPOSED). */
export async function draftIdeaAction(ideaId: string) {
  return runAction(async (user) => draftRepurposedPost({ userId: user.id }, idSchema.parse(ideaId)));
}

export async function deleteSessionAction(sessionId: string) {
  return runAction(async (user) => deleteRepurposeSession(user.id, z.string().trim().uuid().parse(sessionId)));
}
