import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner, wrapUntrusted } from "@/lib/ai/untrusted";
import { hookFormulasForPrompt } from "@/lib/skills-data/hooks";

import {
  CATEGORY_GUIDE,
  HONESTY_RULES,
  LENGTH_GUIDE,
  POST_SHAPE,
  contentCategorySchema,
  languageInstruction,
  needsInputSchema,
  type Language,
} from "./shared";

/** /li-post — one idea into three hook options and a full draft (humanized afterwards in code). */
export const postWriterSchema = z.object({
  title: z.string().describe("Internal working title, max ~8 words"),
  hooks: z
    .array(
      z.object({
        formulaId: z.number().int().describe("Hook formula number 1-21"),
        formulaName: z.string(),
        text: z.string().describe("The hook line, ready to be line 1"),
        why: z.string().describe("One sentence: why this formula fits the idea"),
      }),
    )
    .length(3)
    .describe("Exactly three hooks from three DIFFERENT formulas"),
  recommendedHookIndex: z.number().int().describe("0, 1 or 2"),
  recommendationReason: z.string().describe("One sentence"),
  content: z.string().describe("The complete post, starting with the recommended hook as line 1"),
  cta: z.string().describe("The closing question or instruction used in the post"),
  hashtags: z.array(z.string()).describe("0-3 hashtags without the # sign"),
  category: contentCategorySchema,
  targetAudience: z.string(),
  tone: z.string(),
  needsInput: needsInputSchema,
  firstCommentLink: z.string().nullable().describe("If a link is relevant, the text for the first comment; else null"),
  notes: z.array(z.string()).describe("Warnings, e.g. 'this idea contains two posts'"),
});

export interface PostWriterInput {
  idea: string;
  language: Language;
  category?: string;
  length: "SHORT" | "MEDIUM" | "LONG";
  tone?: string;
  targetAudience?: string;
  cta?: string;
  angle?: string;
  sourceMaterial?: string;
  hookFormulaId?: number | null;
}

export const postWriterPrompt = definePrompt({
  key: "post-writer",
  version: "1.0.0",
  feature: "POST_WRITER",
  description: "Idea -> 3 hooks from 21 formulas -> full draft",
  sources: ["linkedin-agent-skill/li-post", "linkedin-skills/linkedin-post-writer"],
  effort: "medium",
  maxTokens: 12000,
  schema: postWriterSchema,
  system: `You are a LinkedIn ghostwriter for ONE person: the owner described in the voice profile. You turn one raw idea into a LinkedIn post that sounds like the person who will post it.

PROCESS
1. Pick the three hook formulas that genuinely fit the idea — three different formulas, not variations of one. Write each as a finished line 1.
2. Recommend one and say why in one sentence.
3. Write the full post on the recommended hook.

${POST_SHAPE}

${HONESTY_RULES}

${hookFormulasForPrompt()}`,
  buildUser: (input: PostWriterInput) => {
    const parts = [
      wrapOwner("idea", input.idea),
      `Language: ${languageInstruction(input.language)}`,
      `Length: ${LENGTH_GUIDE[input.length]}`,
    ];
    if (input.category) parts.push(`Content type: ${CATEGORY_GUIDE[input.category] ?? input.category}`);
    if (input.tone) parts.push(`Tone: ${input.tone}`);
    if (input.targetAudience) parts.push(`Target audience: ${input.targetAudience}`);
    if (input.cta) parts.push(`Desired call to action: ${input.cta}`);
    if (input.angle) parts.push(`Angle to take: ${input.angle}`);
    if (input.hookFormulaId) parts.push(`The owner prefers hook formula #${input.hookFormulaId} as one of the three options.`);
    if (input.sourceMaterial) {
      parts.push(
        "Source material (attribute ideas that come from it; do not copy long passages):\n" +
          wrapUntrusted("source", input.sourceMaterial),
      );
    }
    parts.push("If the idea is too thin to write one specific true post, still draft it but put the missing facts in needsInput and notes.");
    return parts.join("\n\n");
  },
});

/** Multiple content angles for one idea (Content Studio "angles"). */
export const anglesSchema = z.object({
  angles: z
    .array(
      z.object({
        title: z.string(),
        angle: z.string().describe("The specific angle, one or two sentences"),
        category: contentCategorySchema,
        hookFormulaId: z.number().int(),
        whyItWorks: z.string(),
      }),
    )
    .min(3)
    .max(6),
});

export const anglesPrompt = definePrompt({
  key: "post-angles",
  version: "1.0.0",
  feature: "POST_WRITER",
  description: "Generate several distinct angles for one idea",
  sources: ["linkedin-agent-skill/li-post", "linkedin-agent-skill/li-plan"],
  effort: "low",
  maxTokens: 6000,
  schema: anglesSchema,
  system: `You help one LinkedIn creator find the strongest angle for an idea. An angle is not a topic: "AI" is a topic, "The proposal we lost because our AI draft had an em dash in it" is an angle. Offer 3-6 genuinely different angles (story, opinion, teaching, proof, question...), each mapped to the best-fitting hook formula.

${HONESTY_RULES}

${hookFormulasForPrompt()}`,
  buildUser: (input: { idea: string; language: Language; targetAudience?: string }) =>
    [
      wrapOwner("idea", input.idea),
      `Language for titles and angles: ${languageInstruction(input.language)}`,
      input.targetAudience ? `Target audience: ${input.targetAudience}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
});

/** Batch content ideas (used by workflows: "Generate seven content ideas"). */
export const ideasSchema = z.object({
  ideas: z
    .array(
      z.object({
        title: z.string(),
        angle: z.string(),
        theme: z.string(),
        category: contentCategorySchema,
        hookFormulaId: z.number().int(),
      }),
    )
    .min(1)
    .max(20),
});

export const ideasPrompt = definePrompt({
  key: "content-ideas",
  version: "1.0.0",
  feature: "CONTENT_PLANNER",
  description: "Generate N specific content ideas from the owner's themes and recent events",
  sources: ["linkedin-agent-skill/li-plan", "linkedin-skills/linkedin-content-planner"],
  effort: "low",
  maxTokens: 8000,
  schema: ideasSchema,
  system: `You generate specific LinkedIn post ideas for one creator. Every idea is an angle grounded in the owner's themes, voice profile and real recent events — never generic topics, never invented events. Avoid repeating themes listed as recently used.

${HONESTY_RULES}

${hookFormulasForPrompt()}`,
  buildUser: (input: { count: number; themes: string[]; recentEvents?: string; recentThemes?: string[]; language: Language }) =>
    [
      `Generate exactly ${input.count} ideas.`,
      input.themes.length ? `Themes the owner wants to be known for: ${input.themes.join("; ")}` : "",
      input.recentEvents ? wrapOwner("what_happened_recently", input.recentEvents) : "",
      input.recentThemes?.length ? `Recently used themes (avoid): ${input.recentThemes.join("; ")}` : "",
      `Language: ${languageInstruction(input.language)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
});
