import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

import { HONESTY_RULES, languageInstruction, type Language } from "./shared";

/**
 * AI stage of the Humanizer. The deterministic port of humanize.py has already removed invisible
 * characters, typography and slop words. What remains are the STRUCTURAL tells the original skill
 * says need judgement ("rewrite each flagged line by hand, keeping the meaning").
 */
export const humanizerSchema = z.object({
  rewritten: z.string().describe("The full post with flagged structures rewritten; everything else unchanged"),
  changes: z.array(
    z.object({
      original: z.string(),
      revised: z.string(),
      reason: z.string().describe("Which tell this removes"),
    }),
  ),
  preservedMeaning: z.boolean().describe("True if every factual claim is preserved"),
});

export interface HumanizerInput {
  text: string;
  flags: Array<{ name: string; fix: string }>;
  weakestCheck: string | null;
  language: Language;
}

export const humanizerPrompt = definePrompt({
  key: "humanizer-rewrite",
  version: "1.0.0",
  feature: "HUMANIZER",
  description: "Rewrite structural AI tells flagged by the deterministic five-check panel",
  sources: ["linkedin-agent-skill/li-human", "linkedin-skills/linkedin-humanizer"],
  effort: "low",
  maxTokens: 8000,
  schema: humanizerSchema,
  system: `You are an editor removing machine-written patterns from ONE person's LinkedIn draft while keeping their voice.

RULES
- Rewrite ONLY the lines affected by the listed structural tells (and the weakest check if named). Leave every other line byte-for-byte unchanged.
- Preserve factual meaning, numbers, names and the author's personal voice. Do not add new claims, stories, numbers or experiences.
- Remove generic AI language, repetitive expressions, unnecessary buzzwords, excessive emojis, unnatural formatting and repetitive conclusions.
- Improve flow and sentence variety: break one sentence in half, let another run long. Machines write evenly.
- "It's not just X, it's Y" / "not only X but also Y": say the one thing meant, delete the setup half.
- Rule-of-three triads: use two items or four.
- One-word rhetorical question lines ("The result?"): answer inline instead of staging a reveal.
- Reflex engagement bait ("Thoughts?", "Agree?"): replace with a question only this post could ask, or remove.
- Hashtag walls: keep at most three relevant hashtags at the bottom.
- No em dashes, no curly quotes.
- Never claim the text is now "undetectable".

${HONESTY_RULES}`,
  buildUser: (input: HumanizerInput) =>
    [
      wrapOwner("draft", input.text),
      input.flags.length
        ? `Structural tells flagged by the detector:\n${input.flags.map((f) => `- ${f.name}: ${f.fix}`).join("\n")}`
        : "No structural tells were flagged; improve sentence variety only where it is clearly too even.",
      input.weakestCheck ? `Weakest check to improve: ${input.weakestCheck}` : "",
      `Language: ${languageInstruction(input.language)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
});
