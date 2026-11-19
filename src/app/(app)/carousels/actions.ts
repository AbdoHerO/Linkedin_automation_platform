"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { MAX_BODY_CHARS, MAX_HEADLINE_CHARS, MAX_POST_TEXT_CHARS, MAX_SLIDES, MIN_SLIDES } from "@/lib/carousel/rules";
import { TEMPLATE_IDS } from "@/lib/carousel/themes";
import {
  approveCarouselCopy,
  deleteCarousel,
  generateCarousel,
  prepareCarouselForPublishing,
  saveCarousel,
} from "@/services/carousels";

const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);
const idSchema = z.string().trim().min(1).max(64);

const createSchema = z.object({
  topic: z.string().trim().min(3, "Describe the carousel topic.").max(2000),
  audience: z.string().trim().max(300).optional(),
  language: languageEnum,
  slideTarget: z.number().int().min(MIN_SLIDES).max(MAX_SLIDES),
  handle: z.string().trim().max(80).optional(),
  templateId: z.enum(TEMPLATE_IDS),
  sourceMaterial: z.string().trim().max(20_000).optional(),
  force: z.boolean().optional(),
});

export async function createCarouselAction(input: z.input<typeof createSchema>) {
  return runAction(
    async (user) => {
      const data = createSchema.parse(input);
      return generateCarousel({ userId: user.id }, data);
    },
    { refresh: false },
  );
}

const themeSchema = z.object({
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a #RRGGBB colour."),
  logoAssetId: idSchema.nullable(),
  backgroundAssetId: idSchema.nullable(),
  backgroundVeil: z.number().min(0).max(0.85),
});

const saveSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1, "Give the carousel a title.").max(200),
  postText: z.string().max(MAX_POST_TEXT_CHARS),
  handle: z.string().trim().max(80).nullable(),
  templateId: z.enum(TEMPLATE_IDS),
  theme: themeSchema,
  slides: z
    .array(z.object({ headline: z.string().max(MAX_HEADLINE_CHARS), body: z.string().max(MAX_BODY_CHARS) }))
    .min(1)
    .max(MAX_SLIDES),
});

export async function saveCarouselAction(input: z.input<typeof saveSchema>) {
  return runAction(async (user) => {
    const { id, ...data } = saveSchema.parse(input);
    return saveCarousel(user.id, id, data);
  });
}

export async function approveCarouselCopyAction(id: string) {
  return runAction(async (user) => approveCarouselCopy(user.id, idSchema.parse(id)));
}

export async function prepareCarouselAction(input: { id: string; assetId: string }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, assetId: idSchema }).parse(input);
    return prepareCarouselForPublishing(user.id, data.id, data.assetId);
  });
}

export async function deleteCarouselAction(id: string) {
  return runAction(async (user) => {
    await deleteCarousel(user.id, idSchema.parse(id));
    return { id };
  });
}
