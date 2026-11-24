import "server-only";

import type { AgentContext } from "@/agents/content-agent";
import { enforceBudget } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { configured } from "@/lib/config/credentials";
import { AppError, notFound } from "@/lib/errors";
import { generateOpenAIImage } from "@/lib/images/openai-image";
import { renderTemplateImage } from "@/lib/images/templates";
import { logger } from "@/lib/logger";
import { saveAsset } from "@/lib/storage";
import { postImagePrompt, type PostImageBrief } from "@/prompts/post-image";
import { recordMediaChange } from "@/services/posts";

export type ImageMode = "auto" | "template" | "ai";

export interface PostImageResult {
  assetId: string;
  /** What was actually produced ("template" when an AI image was asked for but unavailable or refused). */
  kind: "template" | "ai";
  template: string;
  note: string | null;
}

/**
 * Generate (or regenerate) the image of a post and attach it as the post's only image. The image is part of the
 * approved content: attaching it records a new version, which invalidates earlier approvals as usual.
 */
export async function generatePostImage(ctx: AgentContext, postId: string, mode: ImageMode = "auto"): Promise<PostImageResult> {
  const post = await db.post.findFirst({
    where: { id: postId, userId: ctx.userId, deletedAt: null },
    include: { currentVersion: { select: { content: true } } },
  });
  if (!post?.currentVersion) throw notFound("Post");
  if (post.status === "PUBLISHING" || post.status === "PUBLISHED") throw new AppError("CONFLICT", "A published post can no longer be changed.");
  if (post.format === "VIDEO" || post.format === "DOCUMENT") {
    throw new AppError("CONFLICT", "This post carries a video or a document; remove it before adding an image.");
  }

  const aiAvailable = await configured.openaiImages(ctx.userId);
  const brief = await runPrompt(
    postImagePrompt,
    { text: post.currentVersion.content, language: post.language, mode, aiAvailable },
    { userId: ctx.userId },
  );
  const spec: PostImageBrief = brief.data;

  let data: Buffer | null = null;
  let kind: "template" | "ai" = "template";
  let note: string | null = null;
  const wantAi = aiAvailable && (mode === "ai" || (mode === "auto" && spec.kind === "ai")) && spec.aiPrompt.trim().length > 20;
  if (mode === "ai" && !aiAvailable) note = "AI images need an OpenAI key: a template image was made instead.";

  if (wantAi) {
    try {
      await enforceBudget(ctx.userId);
      const started = Date.now();
      const img = await generateOpenAIImage(spec.aiPrompt, ctx.userId);
      await db.aIUsage.create({
        data: {
          userId: ctx.userId,
          feature: "POST_IMAGE",
          model: img.model,
          promptKey: "post-image-openai",
          promptVersion: postImagePrompt.version,
          inputTokens: img.inputTokens,
          outputTokens: img.outputTokens,
          costUsd: img.costUsd,
          latencyMs: Date.now() - started,
          status: "SUCCESS",
        },
      });
      data = img.data;
      kind = "ai";
    } catch (error) {
      // Never leave the post without an image because the optional provider failed: fall back to a template.
      note = `${error instanceof AppError ? error.message : "The AI image failed."} A template image was made instead.`;
      logger.warn("post_image.ai_failed", { postId, code: error instanceof AppError ? error.code : "UNKNOWN" });
    }
  }

  if (!data) {
    const [user, settings] = await Promise.all([
      db.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { name: true } }),
      db.userSettings.findUnique({ where: { userId: ctx.userId }, select: { linkedinHandle: true } }),
    ]);
    data = await renderTemplateImage({
      template: spec.template,
      palette: spec.palette,
      eyebrow: spec.eyebrow,
      headline: spec.headline,
      number: spec.template === "stat" ? spec.number || spec.headline.slice(0, 8) : spec.number,
      caption: spec.caption,
      items: spec.items,
      rtl: post.language === "AR" || post.language === "DARIJA",
      authorName: user.name,
      authorHandle: settings?.linkedinHandle ?? null,
    });
    kind = "template";
  }

  // One image per post: retire the previous ones, attach the new one, then record ONE new version.
  await db.postAsset.updateMany({ where: { postId, userId: ctx.userId, kind: "IMAGE", deletedAt: null }, data: { deletedAt: new Date() } });
  const asset = await saveAsset({
    userId: ctx.userId,
    kind: "IMAGE",
    fileName: `post-image-${kind}-${Date.now()}.png`,
    mimeType: "image/png",
    data,
    postId,
    altText: spec.altText.slice(0, 1000),
    title: kind === "ai" ? "AI image" : `Template: ${spec.template}`,
  });
  if (post.format !== "IMAGE") await db.post.update({ where: { id: postId }, data: { format: "IMAGE" } });
  await recordMediaChange(ctx.userId, postId, kind === "ai" ? "AI image generated." : `Image generated (${spec.template} template).`);
  await audit({
    userId: ctx.userId,
    actorType: ctx.automated ? "SYSTEM" : "USER",
    action: "post.image_generated",
    entityType: "Post",
    entityId: postId,
    metadata: { kind, template: spec.template, assetId: asset.id },
  });
  return { assetId: asset.id, kind, template: spec.template, note };
}

/** Remove the post's image and go back to a text post (new version, as for any media change). */
export async function removePostImage(userId: string, postId: string) {
  const post = await db.post.findFirst({ where: { id: postId, userId, deletedAt: null }, select: { status: true, format: true } });
  if (!post) throw notFound("Post");
  if (post.status === "PUBLISHING" || post.status === "PUBLISHED") throw new AppError("CONFLICT", "A published post can no longer be changed.");
  const removed = await db.postAsset.updateMany({ where: { postId, userId, kind: "IMAGE", deletedAt: null }, data: { deletedAt: new Date() } });
  if (post.format === "IMAGE") await db.post.update({ where: { id: postId }, data: { format: "TEXT" } });
  if (removed.count || post.format === "IMAGE") await recordMediaChange(userId, postId, "Image removed.");
  return removed.count;
}
