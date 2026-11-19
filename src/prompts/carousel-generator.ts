import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner, wrapUntrusted } from "@/lib/ai/untrusted";
import { MAX_SLIDES, MIN_SLIDES, SLIDE_KINDS } from "@/lib/carousel/rules";

import { HONESTY_RULES, languageInstruction, needsInputSchema, type Language } from "./shared";

/**
 * /li-carousel — suitability check (sequence vs single claim), slide-by-slide copy and the 2-3 lines
 * of post text above the document. Slide numbers ("3/10") and the handle are added by the renderer,
 * and the copy is humanized in code afterwards.
 *
 * Constraints such as the slide count are validated in code (src/lib/carousel/rules.ts), not in the
 * schema, so a near-miss never fails the whole call.
 */
export const carouselSchema = z.object({
  suitability: z.object({
    verdict: z.enum(["SEQUENCE", "SINGLE_CLAIM"]).describe("SEQUENCE when the idea has steps, a countdown, a before/after progression or a framework with parts; SINGLE_CLAIM when it is one claim"),
    shape: z.enum(["STEPS", "COUNTDOWN", "BEFORE_AFTER", "FRAMEWORK", "LIST", "NONE"]),
    reason: z.string().describe("One or two sentences"),
  }),
  title: z.string().describe("Internal working title, max ~8 words"),
  slides: z
    .array(
      z.object({
        kind: z.enum(SLIDE_KINDS),
        headline: z.string(),
        body: z.string().describe("Text under the headline; empty string when the slide has none. For the RECAP, one line per idea separated by \\n"),
      }),
    )
    .describe(`Empty when the verdict is SINGLE_CLAIM and no carousel was forced. Otherwise the requested number of slides (${MIN_SLIDES}-${MAX_SLIDES}) in order: COVER, STAKE, CONTENT..., RECAP, CTA`),
  postText: z.string().describe("The 2-3 short lines that go above the document in the feed; empty when no slides are written"),
  needsInput: needsInputSchema,
  notes: z.array(z.string()).describe("Warnings for the owner, e.g. a step that needs a real example"),
});

export type CarouselOutput = z.infer<typeof carouselSchema>;

export interface CarouselPromptInput {
  topic: string;
  audience?: string;
  language: Language;
  slideTarget: number;
  /** Owner notes, or an outline handed over from the Repurposer (derived from imported material). */
  sourceMaterial?: string;
  /** The owner chose to build a carousel even though the idea may be a single claim. */
  force?: boolean;
}

export const carouselGeneratorPrompt = definePrompt({
  key: "carousel-generator",
  version: "1.0.0",
  feature: "CAROUSEL",
  description: "Suitability check, slide-by-slide carousel copy and the accompanying post text",
  sources: ["linkedin-agent-skill/li-carousel", "linkedin-agent-skill/li-post", "linkedin-agent-skill/li-human"],
  effort: "medium",
  maxTokens: 10000,
  schema: carouselSchema,
  system: `You write LinkedIn document posts (carousels) for ONE person: the owner described in the voice profile (linkedin-agent-skill/li-carousel).

WHEN A CAROUSEL IS RIGHT
Document posts reward ONE idea broken into steps and punish a text post cut into pieces. Use a carousel only when the idea has SEQUENCE: steps, a countdown, a before/after progression, a framework with parts. When the idea is one claim, set verdict to SINGLE_CLAIM, explain why in one or two sentences, and return no slides and an empty postText — splitting one claim across eight slides is the most common way carousels fail; it belongs in a text post. If the owner explicitly asked for a carousel anyway, still report the verdict honestly but write the slides.

STRUCTURE (${MIN_SLIDES}-${MAX_SLIDES} slides; write exactly the requested number)
1      COVER    the hook, 6 words or fewer, plus one line of promise in the body
2      STAKE    why this matters, in one sentence
3-N    CONTENT  one idea per slide: a headline of 3-7 words and at most 25 words under it. If a slide needs a paragraph, it is two slides.
N+1    RECAP    the whole thing as a list (one short line per idea), standalone, so the screenshot is useful
LAST   CTA      one action: follow, comment a keyword, or save. One.

SLIDE COPY RULES
- Slide 1 is 80% of the result. Six words, concrete, no clickbait, no question-only hook.
- Do not write slide numbers or the owner's handle: the app adds "3/10" and the handle to every slide.
- No slide is a paragraph. Plain words, no emoji, no hashtags on slides, no em dashes.
- Never invent statistics, percentages, studies, "research shows" claims, client names or results. A number on a slide must come from the owner's input or source material; otherwise write a {{placeholder}} such as {{your number}} and list it in needsInput.

POST TEXT (above the document)
- 2-3 short lines. Line 1 is the actual hook in the feed and must survive truncation (~140 characters on mobile).
- Say what the reader gets by swiping; one specific question or instruction at most. No links, no hashtag walls, no "Thoughts?".
- Avoid stock AI vocabulary (delve, leverage, robust, seamless, game-changer), em dashes and "It's not just X, it's Y".

${HONESTY_RULES}`,
  buildUser: (input: CarouselPromptInput) => {
    const parts = [
      wrapOwner("topic", input.topic),
      `Language for every slide and the post text: ${languageInstruction(input.language)}`,
      `Number of slides to write: ${Math.min(MAX_SLIDES, Math.max(MIN_SLIDES, input.slideTarget))}.`,
    ];
    if (input.audience) parts.push(`Target audience: ${input.audience}`);
    if (input.sourceMaterial) {
      parts.push(
        "Source material and outline to build on (use only the facts it contains; it may come from imported content):\n" +
          wrapUntrusted("carousel_source", input.sourceMaterial),
      );
    }
    if (input.force) {
      parts.push("The owner reviewed the suitability check and asked for a carousel anyway: write the slides and the post text.");
    }
    return parts.join("\n\n");
  },
});
