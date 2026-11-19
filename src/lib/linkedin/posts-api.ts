import { LINKEDIN_REST_BASE, LINKEDIN_V2_BASE, postUrlFromUrn } from "./config";
import { LinkedInApiError } from "./errors";
import { linkedinRequest } from "./http";
import { toLittleTextCommentary } from "./little-text";

export interface PublishResult {
  urn: string;
  url: string;
  status: number;
  api: "POSTS" | "UGC";
}

export interface PostMediaRef {
  id: string; // urn:li:image:..., urn:li:video:..., urn:li:document:...
  altText?: string;
  title?: string;
}

/**
 * Posts API — POST https://api.linkedin.com/rest/posts (201 + x-restli-id).
 * Commentary is converted to little text format (reserved characters escaped).
 */
export async function createPostViaPostsApi(params: {
  token: string;
  authorUrn: string;
  text: string;
  media?: PostMediaRef | null;
  visibility?: "PUBLIC" | "CONNECTIONS";
}): Promise<PublishResult> {
  const body: Record<string, unknown> = {
    author: params.authorUrn,
    commentary: toLittleTextCommentary(params.text),
    visibility: params.visibility ?? "PUBLIC",
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };
  if (params.media) {
    const media: Record<string, string> = { id: params.media.id };
    if (params.media.altText) media.altText = params.media.altText.slice(0, 4086);
    if (params.media.title) media.title = params.media.title;
    body.content = { media };
  }
  const res = await linkedinRequest({
    method: "POST",
    url: `${LINKEDIN_REST_BASE}/posts`,
    token: params.token,
    body,
    versioned: true,
    restli: true,
    isWrite: true,
    timeoutMs: 45_000,
  });
  const urn = res.headers.get("x-restli-id") ?? (res.data as { id?: string } | null)?.id ?? null;
  if (!urn) {
    throw new LinkedInApiError("UNEXPECTED", "LinkedIn accepted the post but returned no post ID. Check your profile before retrying.", res.status, null, false, true);
  }
  return { urn, url: postUrlFromUrn(urn), status: res.status, api: "POSTS" };
}

/**
 * Legacy UGC API (documented on the "Share on LinkedIn" page for w_member_social) — text posts only.
 * Used as a fallback when the Posts API denies access for a Share-on-LinkedIn-only app.
 */
export async function createTextPostViaUgcApi(params: { token: string; authorUrn: string; text: string; visibility?: "PUBLIC" | "CONNECTIONS" }): Promise<PublishResult> {
  const body = {
    author: params.authorUrn,
    lifecycleState: "PUBLISHED",
    specificContent: {
      "com.linkedin.ugc.ShareContent": {
        shareCommentary: { text: params.text },
        shareMediaCategory: "NONE",
      },
    },
    visibility: { "com.linkedin.ugc.MemberNetworkVisibility": params.visibility ?? "PUBLIC" },
  };
  const res = await linkedinRequest({
    method: "POST",
    url: `${LINKEDIN_V2_BASE}/ugcPosts`,
    token: params.token,
    body,
    restli: true,
    isWrite: true,
    timeoutMs: 45_000,
  });
  const urn = res.headers.get("x-restli-id") ?? (res.data as { id?: string } | null)?.id ?? null;
  if (!urn) {
    throw new LinkedInApiError("UNEXPECTED", "LinkedIn accepted the post but returned no post ID. Check your profile before retrying.", res.status, null, false, true);
  }
  return { urn, url: postUrlFromUrn(urn), status: res.status, api: "UGC" };
}

/** DELETE https://api.linkedin.com/rest/posts/{encoded urn} — idempotent (used for the sandbox test post). */
export async function deletePost(params: { token: string; urn: string }): Promise<void> {
  await linkedinRequest({
    method: "DELETE",
    url: `${LINKEDIN_REST_BASE}/posts/${encodeURIComponent(params.urn)}`,
    token: params.token,
    versioned: true,
    restli: true,
    headers: { "X-RestLi-Method": "DELETE" },
    isWrite: true,
  });
}
