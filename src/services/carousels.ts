import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { CarouselStatus, ContentLanguage } from "@/generated/prisma/enums";
import { detectorSummary, runDeterministicHumanizer } from "@/agents/content-agent";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { audit } from "@/lib/audit";
import {
  DEFAULT_SLIDES,
  MAX_SLIDES,
  MIN_SLIDES,
  normalizeSlides,
  sameCopy,
  validateCarousel,
  type CarouselValidation,
  type SlideCopy,
} from "@/lib/carousel/rules";
import { defaultThemeSettings, isTemplateId, parseThemeSettings, type TemplateId, type ThemeSettings } from "@/lib/carousel/themes";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { carouselGeneratorPrompt } from "@/prompts/carousel-generator";
import { requestApproval } from "@/services/approvals";
import { assertPolicyAllows } from "@/services/policies";
import { createPost, createVersion } from "@/services/posts";

/**
 * Carousel Studio (Module 13) — li-carousel.
 * Topic -> suitability check -> slide-by-slide copy + post text (humanized) -> owner edits and approves
 * the copy -> PDF rendered in the browser -> "Prepare for publishing" creates a DOCUMENT post with the
 * PDF attached and sends it to the Approval Center. Nothing is uploaded to LinkedIn from here.
 *
 * The AI orchestration lives in this service because the module has no dedicated agent file; it
 * follows the agent rules (policy check first, voice context, input limits).
 */

export interface CarouselContext {
  userId: string;
  automated?: boolean;
}

export interface GenerateCarouselInput {
  topic: string;
  audience?: string | null;
  language: ContentLanguage;
  slideTarget?: number;
  handle?: string | null;
  templateId?: string | null;
  sourceMaterial?: string | null;
  force?: boolean;
}

export type GenerateCarouselResult =
  | { status: "SINGLE_CLAIM"; reason: string; topic: string }
  | { status: "CREATED"; carouselId: string; validation: CarouselValidation; needsInput: number; notes: string[] };

export function directionFor(language: ContentLanguage | string): "LTR" | "RTL" {
  return language === "AR" || language === "DARIJA" ? "RTL" : "LTR";
}

/** Keeps cover + stake + recap + CTA and drops surplus idea slides when the model overshoots. */
export function trimToMaxSlides(slides: SlideCopy[]): SlideCopy[] {
  if (slides.length <= MAX_SLIDES) return slides;
  const head = slides.slice(0, 2);
  const tail = slides.slice(-2);
  const middle = slides.slice(2, -2).slice(0, MAX_SLIDES - 4);
  return normalizeSlides([...head, ...middle, ...tail]);
}

/**
 * Deterministic humanizer pass on slide copy. When the pass would delete the whole line (e.g. a CTA such
 * as "Save this for later" is in the slop lexicon), the original wording is kept and reported instead of
 * leaving a blank slide.
 */
function humanizeCopy(text: string, language: ContentLanguage): { text: string; kept: boolean } {
  const original = text.trim();
  if (!original) return { text: "", kept: false };
  const cleaned = runDeterministicHumanizer(original, language).text.trim();
  return cleaned ? { text: cleaned, kept: false } : { text: original, kept: true };
}

export async function generateCarousel(ctx: CarouselContext, input: GenerateCarouselInput): Promise<GenerateCarouselResult> {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const topic = input.topic.trim();
  if (topic.length < 3) throw new AppError("VALIDATION", "Describe the carousel topic first.");
  assertMaxLength("Topic", topic, 2000);
  if (input.sourceMaterial) assertMaxLength("Source outline", input.sourceMaterial, 20_000);
  const slideTarget = Math.min(MAX_SLIDES, Math.max(MIN_SLIDES, Math.round(input.slideTarget ?? DEFAULT_SLIDES)));

  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    carouselGeneratorPrompt,
    {
      topic,
      audience: input.audience?.trim() || undefined,
      language: input.language,
      slideTarget,
      sourceMaterial: input.sourceMaterial?.trim() || undefined,
      force: input.force,
    },
    { userId: ctx.userId, context },
  );
  const out = res.data;

  if (out.suitability.verdict === "SINGLE_CLAIM" && !input.force) {
    return { status: "SINGLE_CLAIM", reason: out.suitability.reason, topic };
  }
  if (!out.slides.length) {
    throw new AppError("AI_INVALID_OUTPUT", "Claude returned no slides. Please retry.");
  }

  const notes = [...out.notes];
  const humanizedSlides = normalizeSlides(
    out.slides.map((slide, index) => {
      const headline = humanizeCopy(slide.headline, input.language);
      const body = humanizeCopy(slide.body, input.language);
      if (headline.kept || body.kept) {
        notes.push(`Slide ${index + 1} is a stock phrase the humanizer would delete entirely; it was kept as written, so consider rewording it.`);
      }
      return { kind: slide.kind, headline: headline.text, body: body.text };
    }),
  );
  const slides = trimToMaxSlides(humanizedSlides);
  if (slides.length < humanizedSlides.length) notes.push(`Trimmed to ${MAX_SLIDES} slides: completion falls off after that.`);

  const humanizedPost = runDeterministicHumanizer(out.postText, input.language);
  const post = humanizedPost.text.trim() ? humanizedPost : { ...humanizedPost, text: out.postText.trim() };
  const settings = await db.userSettings.findUnique({ where: { userId: ctx.userId }, select: { linkedinHandle: true } });
  const handle = (input.handle ?? settings?.linkedinHandle ?? "").trim() || null;
  const templateId: TemplateId = isTemplateId(input.templateId) ? input.templateId : "minimal-light";
  const validation = validateCarousel({ slides, postText: post.text, handle });
  const meta = aiMetadata(res, { promptKey: carouselGeneratorPrompt.key, promptVersion: carouselGeneratorPrompt.version });

  const carousel = await db.$transaction(async (tx) => {
    const created = await tx.carousel.create({
      data: {
        userId: ctx.userId,
        topic,
        title: (out.title.trim() || topic).slice(0, 200),
        language: input.language,
        direction: directionFor(input.language),
        templateId,
        theme: defaultThemeSettings(templateId) as unknown as Prisma.InputJsonValue,
        handle,
        postText: post.text,
        status: "DRAFT",
        aiMetadata: {
          ...meta,
          suitability: out.suitability,
          forced: Boolean(input.force),
          audience: input.audience?.trim() || null,
          needsInput: out.needsInput,
          notes,
          postTextDetector: detectorSummary(post.after),
          humanizer: { artefactsRemoved: post.artefactsRemoved },
          sourceProvided: Boolean(input.sourceMaterial?.trim()),
        } as unknown as Prisma.InputJsonValue,
      },
    });
    await tx.carouselSlide.createMany({
      data: slides.map((slide, position) => ({ carouselId: created.id, position, kind: slide.kind, headline: slide.headline, body: slide.body || null })),
    });
    await audit(
      { userId: ctx.userId, action: "carousel.created", entityType: "Carousel", entityId: created.id, metadata: { slides: slides.length, language: input.language, forced: Boolean(input.force) } },
      tx,
    );
    return created;
  });

  return { status: "CREATED", carouselId: carousel.id, validation, needsInput: out.needsInput.length, notes };
}

export async function listCarousels(userId: string) {
  return db.carousel.findMany({
    where: { userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      title: true,
      topic: true,
      language: true,
      status: true,
      templateId: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { slides: true } },
      post: { select: { id: true, status: true, deletedAt: true } },
    },
  });
}

export async function getCarousel(userId: string, carouselId: string) {
  const carousel = await db.carousel.findFirst({
    where: { id: carouselId, userId, deletedAt: null },
    include: {
      slides: { orderBy: { position: "asc" } },
      post: { select: { id: true, status: true, title: true, deletedAt: true, currentVersionId: true } },
      assets: {
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, kind: true, fileName: true, mimeType: true, sizeBytes: true, postId: true, createdAt: true },
      },
    },
  });
  if (!carousel) throw notFound("Carousel");
  return carousel;
}

export function slidesOf(carousel: { slides: Array<{ kind: string; headline: string; body: string | null }> }): SlideCopy[] {
  return normalizeSlides(carousel.slides.map((s) => ({ kind: s.kind, headline: s.headline, body: s.body ?? "" })));
}

export interface SaveCarouselInput {
  title: string;
  postText: string;
  handle: string | null;
  templateId: string;
  theme: ThemeSettings;
  slides: Array<{ headline: string; body: string }>;
}

async function assertOwnImage(userId: string, assetId: string | null, label: string) {
  if (!assetId) return;
  const asset = await db.postAsset.findFirst({ where: { id: assetId, userId, kind: "IMAGE", deletedAt: null }, select: { id: true } });
  if (!asset) throw new AppError("VALIDATION", `${label} image not found. Upload it again.`);
}

function isLocked(post: { status: string; deletedAt: Date | null } | null) {
  return Boolean(post && !post.deletedAt && (post.status === "PUBLISHING" || post.status === "PUBLISHED"));
}

/** Saves copy + design. Changing the copy sends the carousel back to DRAFT (re-approve the copy). */
export async function saveCarousel(userId: string, carouselId: string, input: SaveCarouselInput) {
  const carousel = await getCarousel(userId, carouselId);
  if (isLocked(carousel.post)) throw new AppError("CONFLICT", "This carousel's post is being published or already published.");
  if (!isTemplateId(input.templateId)) throw new AppError("VALIDATION", "Unknown template.");
  if (input.slides.length < 1 || input.slides.length > MAX_SLIDES) {
    throw new AppError("VALIDATION", `A carousel has at most ${MAX_SLIDES} slides.`);
  }
  const theme = parseThemeSettings(input.theme, input.templateId);
  await assertOwnImage(userId, theme.logoAssetId, "Logo");
  await assertOwnImage(userId, theme.backgroundAssetId, "Background");

  const slides = normalizeSlides(input.slides);
  const postText = input.postText.replace(/\r\n?/g, "\n").trim();
  const handle = input.handle?.trim() || null;
  const title = input.title.trim().slice(0, 200) || carousel.title;
  const copyChanged = !sameCopy(slidesOf(carousel), slides) || (carousel.postText ?? "") !== postText;
  const previousTheme = parseThemeSettings(carousel.theme, carousel.templateId);
  const designChanged =
    carousel.templateId !== input.templateId || JSON.stringify(previousTheme) !== JSON.stringify(theme) || (carousel.handle ?? null) !== handle;

  let status: CarouselStatus = carousel.status;
  if (copyChanged) status = "DRAFT";
  else if (designChanged && carousel.status === "PDF_READY") status = "COPY_APPROVED";

  await db.$transaction(async (tx) => {
    await tx.carousel.update({
      where: { id: carousel.id },
      data: {
        title,
        postText,
        handle,
        templateId: input.templateId,
        theme: theme as unknown as Prisma.InputJsonValue,
        status,
      },
    });
    if (copyChanged) {
      await tx.carouselSlide.deleteMany({ where: { carouselId: carousel.id } });
      await tx.carouselSlide.createMany({
        data: slides.map((slide, position) => ({ carouselId: carousel.id, position, kind: slide.kind, headline: slide.headline, body: slide.body || null })),
      });
    }
    await audit(
      { userId, action: "carousel.updated", entityType: "Carousel", entityId: carousel.id, metadata: { copyChanged, designChanged, slides: slides.length, status } },
      tx,
    );
  });
  return { status, copyChanged, validation: validateCarousel({ slides, postText, handle }) };
}

function validationMessage(validation: CarouselValidation): string {
  const shown = validation.errors.slice(0, 3).map((e) => e.message);
  const more = validation.errors.length - shown.length;
  return `${shown.join(" ")}${more > 0 ? ` (+${more} more)` : ""}`;
}

/** li-carousel: "build the PDF only if the user approves the copy". */
export async function approveCarouselCopy(userId: string, carouselId: string) {
  const carousel = await getCarousel(userId, carouselId);
  const validation = validateCarousel({ slides: slidesOf(carousel), postText: carousel.postText ?? "", handle: carousel.handle });
  if (!validation.ok) throw new AppError("VALIDATION", `Fix the copy before approving it. ${validationMessage(validation)}`);
  if (carousel.status === "DRAFT") {
    await db.carousel.update({ where: { id: carousel.id }, data: { status: "COPY_APPROVED" } });
  }
  await audit({ userId, action: "carousel.copy_approved", entityType: "Carousel", entityId: carousel.id, metadata: { slides: carousel.slides.length } });
  return { status: carousel.status === "DRAFT" ? ("COPY_APPROVED" as const) : carousel.status };
}

/**
 * "Prepare for publishing": the PDF (rendered in the browser and uploaded through POST /api/assets with
 * kind DOCUMENT + carouselId) becomes the attachment of a DOCUMENT post (origin AI_ASSISTED, content =
 * the post text), which is sent to the Approval Center. Re-preparing replaces the PDF and creates a new
 * post version, which invalidates any earlier approval.
 */
export async function prepareCarouselForPublishing(userId: string, carouselId: string, assetId: string) {
  const carousel = await getCarousel(userId, carouselId);
  if (carousel.status !== "COPY_APPROVED" && carousel.status !== "PDF_READY") {
    throw new AppError("CONFLICT", "Approve the slide copy before preparing the carousel for publishing.");
  }
  const slides = slidesOf(carousel);
  const postText = carousel.postText ?? "";
  const validation = validateCarousel({ slides, postText, handle: carousel.handle });
  if (!validation.ok) throw new AppError("VALIDATION", validationMessage(validation));

  const asset = await db.postAsset.findFirst({
    where: { id: assetId, userId, carouselId: carousel.id, kind: "DOCUMENT", deletedAt: null },
    select: { id: true, mimeType: true, postId: true },
  });
  if (!asset || asset.mimeType !== "application/pdf") throw new AppError("VALIDATION", "Upload the carousel PDF first.");

  const existing = carousel.post && !carousel.post.deletedAt ? carousel.post : null;
  if (asset.postId && asset.postId !== existing?.id) throw new AppError("CONFLICT", "That PDF is already attached to another post.");
  if (existing && (existing.status === "PUBLISHING" || existing.status === "PUBLISHED")) {
    throw new AppError("CONFLICT", "This carousel was already published. Create a new carousel to post it again.");
  }
  const audience = ((carousel.aiMetadata ?? {}) as { audience?: string | null }).audience ?? null;

  let postId: string;
  if (!existing) {
    if (carousel.post?.deletedAt) {
      // An archived post still holds the one-to-one link; release it.
      await db.post.update({ where: { id: carousel.post.id }, data: { carouselId: null } });
    }
    const post = await createPost(userId, {
      title: carousel.title,
      origin: "AI_ASSISTED",
      format: "DOCUMENT",
      category: "EDUCATIONAL",
      language: carousel.language,
      targetAudience: audience,
      content: postText,
      carouselId: carousel.id,
      source: "AI_GENERATION",
      changeNote: `Prepared in Carousel Studio: ${slides.length} slides, PDF attached.`,
      aiMetadata: { carouselId: carousel.id, pdfAssetId: asset.id, slides: slides.length } as Prisma.InputJsonValue,
    });
    postId = post.id;
    await db.$transaction(async (tx) => {
      await tx.postAsset.update({ where: { id: asset.id }, data: { postId } });
      await retireOldPdfs(tx, carousel.id, asset.id);
      await tx.carousel.update({ where: { id: carousel.id }, data: { status: "PDF_READY", pdfAssetId: asset.id } });
    });
  } else {
    postId = existing.id;
    await db.$transaction(async (tx) => {
      // The document post carries exactly one file: the newest PDF.
      await tx.postAsset.updateMany({ where: { postId, id: { not: asset.id } }, data: { postId: null } });
      await tx.postAsset.update({ where: { id: asset.id }, data: { postId } });
      await retireOldPdfs(tx, carousel.id, asset.id);
      await tx.post.update({ where: { id: postId }, data: { format: "DOCUMENT" } });
      await tx.carousel.update({ where: { id: carousel.id }, data: { status: "PDF_READY", pdfAssetId: asset.id } });
    });
    // New version: the attachment changed, so earlier approvals no longer match the content hash.
    await createVersion(userId, postId, {
      content: postText,
      source: "MANUAL_EDIT",
      changeNote: `Carousel Studio: PDF re-exported (${slides.length} slides).`,
    });
  }

  const approval = await requestApproval(userId, postId);
  await audit({
    userId,
    action: "carousel.prepared_for_publishing",
    entityType: "Carousel",
    entityId: carousel.id,
    metadata: { postId, assetId: asset.id, approvalId: approval.id, slides: slides.length },
  });
  return { postId, approvalId: approval.id };
}

async function retireOldPdfs(tx: Prisma.TransactionClient, carouselId: string, keepId: string) {
  await tx.postAsset.updateMany({
    where: { carouselId, kind: "DOCUMENT", id: { not: keepId }, deletedAt: null },
    data: { deletedAt: new Date(), postId: null },
  });
}

export async function deleteCarousel(userId: string, carouselId: string) {
  const carousel = await getCarousel(userId, carouselId);
  if (isLocked(carousel.post)) throw new AppError("CONFLICT", "This carousel's post is being published; wait for it to finish.");
  await db.carousel.update({ where: { id: carousel.id }, data: { deletedAt: new Date() } });
  await audit({ userId, action: "carousel.deleted", entityType: "Carousel", entityId: carousel.id });
}
