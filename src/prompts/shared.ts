/**
 * Shared prompt fragments. Derived from:
 * - linkedin-agent-skill (Jake Schincariol, MIT): li-post shape & rules, li-human honesty rules
 * - linkedin-skills (Serge Bulaev, MIT): voice rules, untrusted-content handling
 * See docs/SKILL_INTEGRATION_MATRIX.md.
 */
import { z } from "zod";

export const LANGUAGES = ["EN", "FR", "AR", "DARIJA"] as const;
export type Language = (typeof LANGUAGES)[number];
export const languageSchema = z.enum(LANGUAGES);

export const LANGUAGE_NAMES: Record<Language, string> = {
  EN: "English",
  FR: "French",
  AR: "Arabic",
  DARIJA: "Moroccan Darija",
};

export function languageInstruction(language: Language): string {
  switch (language) {
    case "FR":
      return "Write in natural, professional French (France/Maghreb business register). Do not translate idioms literally from English.";
    case "AR":
      return "Write in clear Modern Standard Arabic suited to LinkedIn, right-to-left. Keep brand names and technical terms in their usual Latin spelling when that is how professionals write them.";
    case "DARIJA":
      return "Write in Moroccan Darija using Arabic script, the way Moroccan professionals actually write on LinkedIn: natural Darija phrasing, with common French/English technical terms kept as-is. Do not write Modern Standard Arabic and do not use Latin-script Arabizi unless asked.";
    default:
      return "Write in natural English. Use contractions where a person would.";
  }
}

export const HONESTY_RULES = `HONESTY RULES (non-negotiable)
- Never fabricate. No invented metrics, clients, revenue figures, outcomes, quotes, credentials or personal experiences under the owner's name — not even as an example.
- If a specific number or fact is needed and was not provided, leave a placeholder exactly like {{your number}} or {{client name}} and list it in "needsInput".
- Only use facts present in the owner's input, voice profile, story bank or the supplied source material.
- Never claim a post will go viral, never promise reach, and never present unofficial "algorithm" heuristics as facts.`;

export const POST_SHAPE = `POST SHAPE (from linkedin-agent-skill/li-post)
- Line 1 is the hook, alone on its line. It must survive truncation at ~140 characters on mobile (~210 desktop).
- Line 2 is the payoff of line 1, not setup for line 3.
- Body: short paragraphs of 1-3 lines with a blank line between each. No walls of text.
- The turn: one line that reframes what came before.
- Close: one specific question OR one instruction. Never both. No reflex engagement bait ("Thoughts?", "Agree?", "Who else?").
- One idea per post. If the idea contains two posts, say so in "notes".
- Numbers beat adjectives ("$4,200" beats "a lot").
- At most three hashtags, at the very bottom, only real categories people follow.
- No links in the post body: if a link matters, suggest putting it in the first comment.
- Avoid stock AI vocabulary (delve, leverage, robust, seamless, crucial, tapestry, testament to, "in today's fast-paced world", "let that sink in"), em dashes, "It's not just X, it's Y", rule-of-three triads, and one-word rhetorical question lines.`;

export const LENGTH_GUIDE = {
  SHORT: "Short post: roughly 400-700 characters. One sharp point.",
  MEDIUM: "Medium post: 900-1,300 characters (the working range for a text post).",
  LONG: "Long post: 1,300-2,000 characters. Every line must earn its place; line 2 must pay for the 'see more' tap.",
} as const;

export const CATEGORY_GUIDE: Record<string, string> = {
  EDUCATIONAL: "Educational: teach one thing the reader can do today.",
  STORYTELLING: "Storytelling: a scene with a person, dialogue if real, and a cost.",
  PERSONAL_BRAND: "Personal brand: who the owner is, what they believe, shown through a specific moment.",
  PROFESSIONAL_OPINION: "Professional opinion: a position that some of the audience will disagree with, argued honestly.",
  INDUSTRY_INSIGHT: "Industry insight: an observation about the field, grounded in something the owner saw or measured.",
  CASE_STUDY: "Case study: situation, what was done, the result with real numbers (placeholders if missing).",
  QUESTION: "Question-based: a specific scenario with a real fork that invites answers (not 'thoughts?').",
  LEAD_GENERATION: "Lead generation: give real value in the post; one soft, specific next step. No hard pitch.",
  PROMOTIONAL: "Promotional: what is offered, for whom, said plainly with no apology and no hype.",
  PROOF: "Proof: something that happened, with a number.",
  OTHER: "General post.",
};

export const CONTENT_CATEGORIES = [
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
] as const;
export const contentCategorySchema = z.enum(CONTENT_CATEGORIES);

export const needsInputSchema = z.array(
  z.object({
    placeholder: z.string().describe("The exact placeholder used in the text, e.g. {{your number}}"),
    question: z.string().describe("What the owner must supply"),
  }),
);
