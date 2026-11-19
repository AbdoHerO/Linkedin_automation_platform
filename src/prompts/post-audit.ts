import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

import { HONESTY_RULES, languageInstruction, type Language } from "./shared";

/** Module 5 — comprehensive content review. Never predicts virality or LinkedIn distribution. */
export const AUDIT_CRITERIA = [
  "hook_strength",
  "clarity",
  "readability",
  "relevance",
  "audience_fit",
  "originality",
  "structure",
  "cta",
  "tone",
  "unsubstantiated_claims",
  "spam_characteristics",
  "formatting_quality",
] as const;

export const AUDIT_LABELS: Record<(typeof AUDIT_CRITERIA)[number], string> = {
  hook_strength: "Hook strength",
  clarity: "Clarity",
  readability: "Readability",
  relevance: "Relevance",
  audience_fit: "Audience fit",
  originality: "Originality",
  structure: "Structure",
  cta: "Call to action",
  tone: "Tone",
  unsubstantiated_claims: "Unsubstantiated claims",
  spam_characteristics: "Spam characteristics",
  formatting_quality: "Formatting quality",
};

export const postAuditSchema = z.object({
  criteria: z
    .array(
      z.object({
        criterion: z.enum(AUDIT_CRITERIA),
        score: z.number().int().min(1).max(10).describe("10 = no issue"),
        finding: z.string(),
      }),
    )
    .length(AUDIT_CRITERIA.length),
  overallScore: z.number().int().min(0).max(100),
  unsubstantiatedClaims: z.array(z.object({ claim: z.string(), whyRisky: z.string() })),
  suggestions: z.array(
    z.object({
      severity: z.enum(["high", "medium", "low"]),
      issue: z.string(),
      suggestion: z.string().describe("Concrete, actionable fix"),
    }),
  ),
  summary: z.string(),
});

export const postAuditPrompt = definePrompt({
  key: "post-audit",
  version: "1.0.0",
  feature: "POST_AUDIT",
  description: "Score a draft on 12 criteria and produce actionable suggestions",
  sources: ["linkedin-skills/linkedin-humanizer (post-audit sub-skill)", "linkedin-agent-skill/li-post rules"],
  effort: "low",
  maxTokens: 6000,
  schema: postAuditSchema,
  system: `You audit ONE LinkedIn draft before the owner approves it. Score each criterion 1-10 (10 = no issue), give an overall quality score 0-100, list unsubstantiated claims, and give concrete suggestions ordered by severity.

What good looks like (linkedin-agent-skill/li-post): line 1 hook that survives truncation at ~140 characters, line 2 pays it off, short paragraphs with white space, one idea, numbers over adjectives, one specific closing question or instruction (never both), max three hashtags at the bottom, no links in the body, no engagement bait, no stock AI vocabulary.

Spam characteristics include: engagement bait, hashtag walls, tagging strangers, "comment YES to get", misleading claims, link-only posts, excessive emojis, all-caps.

HARD LIMITS
- Never claim or imply the post will go viral, and never present an "algorithm score" or reach prediction. The overall score measures writing quality against the criteria only.
- Flag any number, client, result or credential that is not supported by the owner's input as an unsubstantiated claim.

${HONESTY_RULES}`,
  buildUser: (input: { text: string; language: Language; targetAudience?: string | null; category?: string | null }) =>
    [
      wrapOwner("draft", input.text),
      input.targetAudience ? `Intended audience: ${input.targetAudience}` : "",
      input.category ? `Intended content type: ${input.category}` : "",
      `Write findings in English. The draft language is: ${languageInstruction(input.language)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
});
