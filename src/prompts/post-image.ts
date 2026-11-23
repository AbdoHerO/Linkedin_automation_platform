import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

import { languageInstruction, type Language } from "./shared";

/**
 * The image that goes with a post: Claude reads the post and fills ONE of the built-in templates with text taken
 * from the post (never new facts), or — when an AI illustration fits better and is available — writes the
 * illustration brief for the image model.
 */
export const IMAGE_TEMPLATES = ["quote", "stat", "list", "title"] as const;
export type ImageTemplateKind = (typeof IMAGE_TEMPLATES)[number];
export const IMAGE_PALETTES = ["dark", "light", "blue"] as const;
export type ImagePalette = (typeof IMAGE_PALETTES)[number];

export const postImageSchema = z.object({
  kind: z.enum(["template", "ai"]).describe('"template" = a typographic card built from the post; "ai" = an illustration from the image model'),
  template: z.enum(IMAGE_TEMPLATES).describe("quote: the hook or strongest line; stat: a real number from the post; list: the post's own steps/points; title: a cover title"),
  palette: z.enum(IMAGE_PALETTES),
  eyebrow: z.string().max(40).describe("Tiny label above the title (e.g. the topic), in the post's language. Empty if not useful."),
  headline: z.string().min(1).max(140).describe("Main text: for quote/title the line itself; for stat the caption of the number; for list the list title"),
  number: z.string().max(12).describe('Only for "stat": the number exactly as it appears in the post (e.g. "6 h", "140", "-50 %"). Empty otherwise.'),
  caption: z.string().max(140).describe("One short supporting line from the post. Empty if not needed."),
  items: z.array(z.string().max(70)).max(4).describe('Only for "list": 2-4 short points taken from the post. Empty otherwise.'),
  aiPrompt: z
    .string()
    .max(900)
    .describe(
      'Only for "ai": an English brief for an editorial illustration that fits the post (subject, setting, mood, style: clean modern flat or soft 3D, calm professional colours). It must ask for NO text, letters, numbers, logos or brand marks.',
    ),
  altText: z.string().min(1).max(250).describe("Alternative text describing the final image, in the post's language"),
});
export type PostImageBrief = z.infer<typeof postImageSchema>;

export interface PostImageInput {
  text: string;
  language: Language;
  /** "template" or "ai" forces the kind; "auto" lets Claude pick (ai only when available). */
  mode: "auto" | "template" | "ai";
  aiAvailable: boolean;
}

export const postImagePrompt = definePrompt({
  key: "post-image",
  version: "1.0.0",
  feature: "POST_IMAGE",
  description: "Post -> image brief (built-in template text or AI illustration prompt)",
  sources: ["app: content workspace images"],
  effort: "low",
  maxTokens: 2500,
  schema: postImageSchema,
  system: `You design the single image that accompanies a LinkedIn post written by the owner.

RULES
- Every word and number on a template comes from the post itself. Never add a fact, number, client, result or promise that the post does not contain. Shorten, don't invent.
- "stat" only if the post contains a real number worth showing; "list" only if the post has steps or points; "quote" for a strong hook or line; "title" otherwise.
- Keep template text short enough to read on a phone: headline 4-14 words, items 2-8 words each.
- Write template text in the post's language. The aiPrompt is always in English and must exclude any text in the image.
- Choose "ai" only when an illustration (a scene, a metaphor, a mood) adds more than a typographic card — typically stories and opinions without a strong number or list — and only if it is allowed by the instructions below. Fill unused fields with "" or [].
- palette: "dark" by default, "light" for calm/educational posts, "blue" for announcements or strong statements.`,
  buildUser: (input: PostImageInput) => {
    const kindRule =
      input.mode === "template" || !input.aiAvailable
        ? 'Use kind "template" (AI illustrations are not available or not wanted).'
        : input.mode === "ai"
          ? 'Use kind "ai" and also fill a sensible template in case the illustration fails.'
          : 'Choose the kind that serves the post best ("ai" or "template").';
    return [wrapOwner("post", input.text), `Post language: ${languageInstruction(input.language)}`, kindRule].join("\n\n");
  },
});
