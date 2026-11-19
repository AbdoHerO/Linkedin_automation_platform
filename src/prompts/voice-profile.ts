import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

/**
 * Voice profile onboarding — "paste three of your own posts and say: write my voice.md from these"
 * (linkedin-agent-skill/templates/voice.md; linkedin-skills/references/voice-profile.md).
 */
export const voiceProfileSchema = z.object({
  voiceMarkdown: z
    .string()
    .describe("A complete voice.md following the template sections: Who I am, What I sound like, My positions, Off limits, Proof I can use"),
  analysis: z.object({
    tone: z.string(),
    vocabulary: z.object({ uses: z.array(z.string()), avoids: z.array(z.string()) }),
    structure: z.string().describe("How their posts are built: hooks, paragraphing, closes"),
    sentencePatterns: z.string().describe("Sentence length and rhythm"),
    style: z.string(),
    emoji: z.string(),
    contractions: z.string(),
    swearing: z.string(),
  }),
  preferredVocabulary: z.array(z.string()),
  wordsToAvoid: z.array(z.string()),
  tone: z.string(),
  sentenceLength: z.enum(["short and punchy", "mixed", "long and considered"]),
  positions: z.array(z.string()).describe("Positions evident in the samples; empty if none are evident"),
  gaps: z.array(z.string()).describe("What the samples do not reveal and the owner should fill in"),
});

export interface VoiceProfileInput {
  samples: string[];
  template: string;
  answers: Record<string, string>;
}

export const voiceProfilePrompt = definePrompt({
  key: "voice-profile",
  version: "1.0.0",
  feature: "VOICE_PROFILE",
  description: "Analyse 3+ owner posts and generate a voice.md",
  sources: ["linkedin-agent-skill/templates/voice.md", "linkedin-skills/references/voice-profile.md"],
  effort: "medium",
  maxTokens: 10000,
  schema: voiceProfileSchema,
  system: `You analyse a person's own LinkedIn posts and write their voice profile (voice.md). Every other writing tool will read this file, so it must capture how THIS person actually writes: tone, vocabulary they use and avoid, sentence length and rhythm, how they open and close posts, emoji and contraction habits, recurring positions.

RULES
- Infer only from the samples and the owner's answers. Do not invent biography, clients, numbers or positions. Leave unknown fields as "(fill in)" and list them in gaps.
- Keep the voice.md template's section headings so the file stays compatible with ~/.claude/linkedin/voice.md.
- Quote short phrases from the samples as evidence where useful.`,
  buildUser: (input: VoiceProfileInput) =>
    [
      `voice.md template to follow:\n${input.template}`,
      ...input.samples.map((s, i) => wrapOwner(`own_post_${i + 1}`, s)),
      Object.keys(input.answers).length
        ? `Owner answers:\n${Object.entries(input.answers)
            .filter(([, v]) => v.trim())
            .map(([k, v]) => `- ${k}: ${v}`)
            .join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
});
