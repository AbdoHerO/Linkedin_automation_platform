import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";
import { hookFormulasForPrompt } from "@/lib/skills-data/hooks";

import { HONESTY_RULES, contentCategorySchema, languageInstruction, type Language } from "./shared";

/**
 * /li-plan — the weekly control room. Posting TIMES are not decided by the model: the service applies
 * the user's configured times or the documented li-plan default, with the source recorded.
 */
export const SLOT_TYPES = ["PROOF", "OPINION", "TEACH", "STORY", "OFFER"] as const;

export const contentPlanSchema = z.object({
  summary: z.string().describe("Two or three sentences on the plan's logic"),
  slots: z
    .array(
      z.object({
        dayOffset: z.number().int().min(0).describe("Days after the plan start date (0 = first day)"),
        type: z.enum(SLOT_TYPES),
        theme: z.string(),
        angle: z.string().describe("A specific angle drawn from what actually happened — not a topic"),
        hookFormulaId: z.number().int(),
        format: z.enum(["TEXT", "IMAGE", "VIDEO", "DOCUMENT"]),
        category: contentCategorySchema,
        targetAudience: z.string(),
        ctaSuggestion: z.string(),
      }),
    )
    .min(1)
    .max(24),
  engagementTargets: z.object({
    reach: z.array(z.object({ name: z.string(), why: z.string() })).describe("Up to 5 people with an audience the owner wants"),
    peers: z.array(z.object({ name: z.string(), why: z.string() })).describe("Up to 3 peers at the same level"),
    buyers: z.array(z.object({ name: z.string(), why: z.string() })).describe("Up to 2 potential buyers"),
  }),
  warnings: z.array(z.string()),
});

export interface PlannerInput {
  period: "WEEK" | "MONTH";
  startDate: string;
  days: number;
  postsPerWeek: number;
  whatISell: string;
  themes: string[];
  whatHappened: string;
  peopleToEngage: string[];
  recentThemes: string[];
  language: Language;
}

export const contentPlanPrompt = definePrompt({
  key: "content-planner",
  version: "1.0.0",
  feature: "CONTENT_PLANNER",
  description: "Weekly/monthly plan: what to post (type, angle, hook) and who to engage with",
  sources: ["linkedin-agent-skill/li-plan", "linkedin-skills/linkedin-content-planner"],
  effort: "medium",
  maxTokens: 12000,
  schema: contentPlanSchema,
  system: `You plan LinkedIn content for one creator (linkedin-agent-skill/li-plan).

WHAT TO POST
- Four posts a week beats seven; respect the requested posts per week. Consistency is a floor, not a target.
- Mix across the week, never two of the same type back to back:
  PROOF 1/week (something that happened, with a number) · OPINION 1/week (a position that could lose followers) · TEACH 1/week (one thing the reader can do today) · STORY 1/fortnight (a scene with dialogue and a cost) · OFFER 1/fortnight (what is sold, said plainly).
- Each slot: theme, a specific ANGLE drawn from what actually happened (not a topic), and the best hook formula number.
- Do not repeat themes the owner used in the last fortnight.
- Weekends are for personal-story posts or nothing.

WHO TO ENGAGE WITH
- Up to 10 people split 5 reach / 3 peers / 2 buyers, chosen ONLY from the names the owner supplied. If none were supplied, return empty lists and add a warning — never invent people.

DO NOT decide posting times; the app applies them. If the owner seems to be optimising times before hooks, add a warning that the first line matters far more than the hour.

${HONESTY_RULES}

${hookFormulasForPrompt()}`,
  buildUser: (input: PlannerInput) =>
    [
      `Plan period: ${input.period} starting ${input.startDate} (${input.days} days). Posts per week: ${input.postsPerWeek}.`,
      wrapOwner("what_i_sell_and_to_whom", input.whatISell || "(not provided)"),
      `Themes to be known for: ${input.themes.length ? input.themes.join("; ") : "(not provided)"}`,
      wrapOwner("what_happened_this_week", input.whatHappened || "(not provided)"),
      `People/companies worth being visible to: ${input.peopleToEngage.length ? input.peopleToEngage.join("; ") : "(none supplied)"}`,
      input.recentThemes.length ? `Themes used recently (avoid): ${input.recentThemes.join("; ")}` : "",
      `Language for angles and CTAs: ${languageInstruction(input.language)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
});
