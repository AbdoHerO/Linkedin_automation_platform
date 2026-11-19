import { NextResponse } from "next/server";

import type { AssetKind } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { isSameOrigin, jsonError } from "@/lib/http/route-helpers";
import { DOCUMENT_MAX_BYTES, IMAGE_MIME_TYPES, VIDEO_MAX_BYTES } from "@/lib/linkedin/media";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { saveAsset, sniffMimeType } from "@/lib/storage";
import { audit } from "@/lib/audit";
import { recordMediaChange } from "@/services/posts";

export const maxDuration = 120;

const IMAGE_MAX_BYTES = 20 * 1024 * 1024;

/**
 * POST /api/assets (multipart/form-data)
 * Fields: file, kind (IMAGE|VIDEO|DOCUMENT), postId?, carouselId?, altText?, title?
 * The MIME type is verified from the file's magic bytes, not the browser-declared type.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  if (!isSameOrigin(request)) return jsonError(403, "Cross-site request blocked.");
  try {
    await enforceRateLimit(`upload:${user.id}`, LIMITS.upload.limit, LIMITS.upload.windowSeconds, "uploads");
    const form = await request.formData();
    const file = form.get("file");
    const kind = String(form.get("kind") ?? "") as AssetKind;
    if (!(file instanceof File)) return jsonError(400, "No file received.");
    if (!["IMAGE", "VIDEO", "DOCUMENT"].includes(kind)) return jsonError(400, "Invalid asset kind.");

    const data = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffMimeType(data);
    const limits: Record<AssetKind, { types: string[]; max: number }> = {
      IMAGE: { types: IMAGE_MIME_TYPES, max: IMAGE_MAX_BYTES },
      VIDEO: { types: ["video/mp4"], max: VIDEO_MAX_BYTES },
      DOCUMENT: { types: ["application/pdf"], max: DOCUMENT_MAX_BYTES },
    };
    const rule = limits[kind];
    if (!sniffed || !rule.types.includes(sniffed)) {
      return jsonError(415, `Unsupported file type for ${kind.toLowerCase()} (allowed: ${rule.types.join(", ")}).`);
    }
    if (data.byteLength > rule.max) return jsonError(413, `File too large (max ${Math.round(rule.max / 1024 / 1024)} MB).`);

    const postId = (form.get("postId") as string | null) || null;
    const carouselId = (form.get("carouselId") as string | null) || null;
    if (postId) {
      const post = await db.post.findFirst({ where: { id: postId, userId: user.id, deletedAt: null }, select: { id: true, status: true } });
      if (!post) return jsonError(404, "Post not found.");
      if (["PUBLISHING", "PUBLISHED"].includes(post.status)) return jsonError(409, "This post can no longer be changed.");
    }
    if (carouselId) {
      const carousel = await db.carousel.findFirst({ where: { id: carouselId, userId: user.id, deletedAt: null }, select: { id: true } });
      if (!carousel) return jsonError(404, "Carousel not found.");
    }

    const asset = await saveAsset({
      userId: user.id,
      kind,
      fileName: file.name || `${kind.toLowerCase()}`,
      mimeType: sniffed,
      data,
      postId,
      carouselId,
      altText: ((form.get("altText") as string | null) ?? "").slice(0, 1000) || null,
      title: ((form.get("title") as string | null) ?? "").slice(0, 200) || null,
    });
    await audit({ userId: user.id, action: "asset.uploaded", entityType: "PostAsset", entityId: asset.id, metadata: { kind, sizeBytes: asset.sizeBytes, postId, carouselId } });
    // Media is part of the approved content: a new version invalidates earlier approvals.
    if (postId) await recordMediaChange(user.id, postId, `Media added: ${asset.fileName}`);
    return NextResponse.json({
      asset: { id: asset.id, kind: asset.kind, fileName: asset.fileName, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes, url: `/api/assets/${asset.id}` },
    });
  } catch (error) {
    if (error instanceof AppError) return jsonError(error.code === "RATE_LIMITED" ? 429 : 400, error.message, error.code);
    return jsonError(500, "Upload failed.");
  }
}
