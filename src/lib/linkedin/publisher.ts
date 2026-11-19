import "server-only";

import type { PostFormat } from "@/generated/prisma/enums";

import { LinkedInApiError } from "./errors";
import { uploadDocument, uploadImage, uploadVideo } from "./media";
import { createPostViaPostsApi, createTextPostViaUgcApi, type PublishResult } from "./posts-api";

export interface PublishMedia {
  kind: "IMAGE" | "VIDEO" | "DOCUMENT";
  data: Uint8Array;
  mimeType: string;
  altText?: string | null;
  title?: string | null;
  /** Previously uploaded LinkedIn URN (reused on retry). */
  existingUrn?: string | null;
}

export interface PublishRequest {
  token: string;
  authorUrn: string;
  text: string;
  format: PostFormat;
  media?: PublishMedia | null;
  preference: "POSTS" | "UGC";
  ugcFallbackOnDenied: boolean;
}

export interface PublishOutcome extends PublishResult {
  fallbackUsed: boolean;
  mediaUrn: string | null;
  notes: string[];
}

/**
 * Official publishing adapter.
 * - Default: Posts API (/rest/posts) as required by the project brief.
 * - Text posts may fall back to the legacy ugcPosts API (explicitly documented for w_member_social on the
 *   "Share on LinkedIn" page) when the Posts API returns 403 — a 403 means nothing was created, so the
 *   fallback cannot double-post.
 * - Media posts use the Images/Videos/Documents APIs (person-owned uploads are documented).
 */
export async function publishToLinkedIn(req: PublishRequest): Promise<PublishOutcome> {
  const notes: string[] = [];
  if (req.format === "TEXT" || !req.media) {
    if (req.preference === "UGC") {
      const res = await createTextPostViaUgcApi({ token: req.token, authorUrn: req.authorUrn, text: req.text });
      return { ...res, fallbackUsed: false, mediaUrn: null, notes };
    }
    try {
      const res = await createPostViaPostsApi({ token: req.token, authorUrn: req.authorUrn, text: req.text });
      return { ...res, fallbackUsed: false, mediaUrn: null, notes };
    } catch (error) {
      if (error instanceof LinkedInApiError && error.kind === "PERMISSION_DENIED" && req.ugcFallbackOnDenied) {
        notes.push("Posts API denied access; published through the ugcPosts API documented for Share on LinkedIn.");
        const res = await createTextPostViaUgcApi({ token: req.token, authorUrn: req.authorUrn, text: req.text });
        return { ...res, fallbackUsed: true, mediaUrn: null, notes };
      }
      throw error;
    }
  }

  const media = req.media;
  let mediaUrn = media.existingUrn ?? null;
  if (!mediaUrn) {
    if (media.kind === "IMAGE") {
      mediaUrn = await uploadImage({ token: req.token, ownerUrn: req.authorUrn, data: media.data, mimeType: media.mimeType });
    } else if (media.kind === "DOCUMENT") {
      mediaUrn = await uploadDocument({ token: req.token, ownerUrn: req.authorUrn, data: media.data });
    } else {
      const video = await uploadVideo({ token: req.token, ownerUrn: req.authorUrn, data: media.data });
      mediaUrn = video.urn;
      notes.push(`Video processing status: ${video.processingStatus}`);
    }
  }
  const res = await createPostViaPostsApi({
    token: req.token,
    authorUrn: req.authorUrn,
    text: req.text,
    media: {
      id: mediaUrn,
      altText: media.kind === "IMAGE" ? (media.altText ?? undefined) : undefined,
      title: media.kind === "IMAGE" ? undefined : (media.title ?? "Document"),
    },
  });
  return { ...res, fallbackUsed: false, mediaUrn, notes };
}
