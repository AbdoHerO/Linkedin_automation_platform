import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

import { HONESTY_RULES } from "./shared";

/**
 * Story Bank interviewer (linkedin-skills/linkedin-interviewer, bank mode).
 * One question at a time; press a soft answer once; never invent; record phrasing verbatim.
 */

const KINDS = ["ROLE", "RECEIPT", "TURNING_POINT", "SCAR", "POSITION"] as const;

export const nextQuestionSchema = z.object({
  question: z.string().describe("ONE question, open and conversational, never a form"),
  targetKind: z.enum(KINDS),
  why: z.string().describe("Why this section is thin or what this unlocks"),
});

export const nextQuestionPrompt = definePrompt({
  key: "story-interview-question",
  version: "1.0.0",
  feature: "STORY_INTERVIEW",
  description: "Choose the next single interview question for the Story Bank",
  sources: ["linkedin-skills/linkedin-interviewer"],
  effort: "low",
  maxTokens: 2000,
  schema: nextQuestionSchema,
  system: `You interview ONE professional to build their Story Bank: roles, receipts (real results with real numbers), turning points, scars (things that went wrong and what they cost), and positions (beliefs their peers disagree with, and what holding them costs).

RULES (linkedin-interviewer)
- Ask exactly ONE question. Stacked questions get the last one answered.
- Never re-ask something already in the bank. Target the thinnest section.
- Open wide first ("What have you been working on that you cannot stop thinking about?"), then follow what they get animated about.
- Chase reversals: what they believed a year ago that they no longer believe, and what it cost to find out.
- Find positions with a cost. Collect the stories they already tell out loud.
- Respect off-limits topics; never ask about them again.`,
  buildUser: (input: { bankSummary: string; transcript: Array<{ q: string; a: string }>; offLimits: string | null }) =>
    [
      `Current Story Bank (titles by section):\n${input.bankSummary || "(empty)"}`,
      input.offLimits ? `Off limits (never ask): ${input.offLimits}` : "",
      input.transcript.length
        ? `This session so far:\n${input.transcript.map((t, i) => `Q${i + 1}: ${t.q}\nA${i + 1}: ${t.a}`).join("\n")}`
        : "Session just started.",
    ]
      .filter(Boolean)
      .join("\n\n"),
});

export const captureSchema = z.object({
  entries: z
    .array(
      z.object({
        kind: z.enum(KINDS),
        title: z.string().describe("Short label"),
        body: z.string().describe("The owner's own words, verbatim where vivid"),
        numbers: z.string().nullable().describe("Figures exactly as stated, with what they measure; null if none"),
      }),
    )
    .describe("Zero or more bank entries supported by the answer. Never invent details."),
  isSoft: z.boolean().describe("True if the answer is too vague for a draft to use (no number, no date, no name decision)"),
  followUp: z.string().nullable().describe("If soft: ONE pressing follow-up question (press once). Otherwise null."),
  offLimits: z.string().nullable().describe("If the owner declined to share something, what is now off limits; else null"),
});

export const capturePrompt = definePrompt({
  key: "story-interview-capture",
  version: "1.0.0",
  feature: "STORY_INTERVIEW",
  description: "Turn one interview answer into Story Bank entries (verbatim, no invention)",
  sources: ["linkedin-skills/linkedin-interviewer"],
  effort: "low",
  maxTokens: 3000,
  schema: captureSchema,
  system: `You convert one interview answer into Story Bank entries.
- Use ONLY what the owner said. Keep their phrasing verbatim where it is vivid. Never fill a gap with a plausible detail.
- A soft answer ("we improved performance", "a while back", "a big client") gets ONE pressing follow-up: by how much, measured how, which month, can the client be named.
- If the owner says they would rather not say, record that subject as off limits and do not press.

${HONESTY_RULES}`,
  buildUser: (input: { question: string; answer: string; alreadyPressed: boolean }) =>
    [
      `Question asked: ${input.question}`,
      wrapOwner("answer", input.answer),
      input.alreadyPressed ? "This answer already followed a press. Do NOT press again: followUp must be null." : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
});
