import { normalizeNewlines } from "@/lib/content/hash";
import { sha256Hex } from "@/lib/crypto/hash";

import { COMMENT_SCOPE, LINKEDIN_REST_BASE } from "./config";
import { linkedinRequest } from "./http";

/**
 * Comments on LinkedIn posts (Community Management API, `socialActions/{urn}/comments`).
 *
 * The app's current LinkedIn product grants `w_member_social` only, NOT `w_member_social_feed`,
 * so comment publishing through the API is unavailable today: comments are drafts the owner posts
 * by hand. This module is used only when the connected account was granted the comment scope AND
 * the owner approved the exact comment text (see services/comments.ts → publishCommentViaApi).
 *
 * URL → URN parsing ports linkedin-skills `lib/url_parser.py` (MIT): comment URNs first, then the
 * post patterns in priority order ugcPost, share, activity. Unlike the original, the hostname is
 * validated (linkedin.com only) and short links (lnkd.in) are rejected instead of guessed.
 */

export const COMMENT_PUBLISH_UNAVAILABLE_MESSAGE = `Post it yourself — API commenting needs the ${COMMENT_SCOPE} permission (Community Management API).`;

export type PostUrnKind = "activity" | "share" | "ugcPost";

export interface ParsedLinkedInUrl {
  urlType: "post" | "comment";
  /** urn:li:activity:… / urn:li:share:… / urn:li:ugcPost:… */
  postUrn: string;
  postKind: PostUrnKind;
  postId: string;
  /** Present for comment permalinks (`commentUrn=` query or a raw comment URN). */
  commentId: string | null;
  /** Long (API) form: urn:li:comment:(urn:li:activity:POST,COMMENT). */
  commentUrn: string | null;
}

const COMMENT_URN_RE = /urn:li:comment:\((?:urn:li:)?(activity|ugcPost|share):(\d+)\s*,\s*(\d+)\)/;
const POST_PATTERNS: Array<[PostUrnKind, RegExp]> = [
  ["ugcPost", /ugcPost[-:](\d{18,25})/],
  ["share", /share[-:](\d{18,25})/],
  ["activity", /activity[-:](\d{18,25})/],
];

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** True for linkedin.com and its subdomains (www., m., …). */
export function isLinkedInHost(hostname: string): boolean {
  return /(^|\.)linkedin\.com$/i.test(hostname);
}

/**
 * Extract the post URN (and comment URN, if any) from a pasted LinkedIn URL or a raw URN.
 * Returns null when the input is not a linkedin.com URL / `urn:li:` value, or contains no post ID.
 */
export function parseLinkedInPostUrl(input: string | null | undefined): ParsedLinkedInUrl | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;

  if (!/^urn:li:/i.test(raw)) {
    let url: URL;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!isLinkedInHost(url.hostname)) return null;
  }

  const decoded = safeDecode(raw);
  const comment = decoded.match(COMMENT_URN_RE);
  if (comment) {
    const postKind = comment[1] as PostUrnKind;
    const postUrn = `urn:li:${postKind}:${comment[2]}`;
    return {
      urlType: "comment",
      postUrn,
      postKind,
      postId: comment[2],
      commentId: comment[3],
      commentUrn: buildParentCommentUrn(postUrn, comment[3]),
    };
  }
  for (const [postKind, re] of POST_PATTERNS) {
    const m = decoded.match(re);
    if (m) {
      return { urlType: "post", postUrn: `urn:li:${postKind}:${m[1]}`, postKind, postId: m[1], commentId: null, commentUrn: null };
    }
  }
  return null;
}

/** parentComment URN for a reply: ALWAYS the top-level comment (LinkedIn flattens threads to two levels). */
export function buildParentCommentUrn(postUrn: string, topLevelCommentId: string): string {
  return `urn:li:comment:(${postUrn},${topLevelCommentId})`;
}

/**
 * Hash of the exact comment an approval covers: text + target post + parent comment.
 * Publishing recomputes it, so any edit (or a different target) invalidates the approval.
 */
export function commentContentHash(input: { text: string; postUrn: string | null; parentCommentUrn?: string | null }): string {
  return sha256Hex(
    JSON.stringify({
      v: 1,
      kind: "comment",
      text: normalizeNewlines(input.text).trim(),
      postUrn: input.postUrn ?? null,
      parentCommentUrn: input.parentCommentUrn ?? null,
    }),
  );
}

export interface CreateCommentResult {
  /** urn:li:comment:(…) when LinkedIn returned it; null if the 201 response carried no identifier. */
  urn: string | null;
  status: number;
}

interface CommentResponse {
  commentUrn?: string;
  $URN?: string;
  id?: string | number;
}

/**
 * POST https://api.linkedin.com/rest/socialActions/{encoded target URN}/comments
 * - top-level comment: target = the post URN
 * - reply: target = the parent (top-level) comment URN, plus `parentComment`
 * Body: { actor: member URN, object: post URN, message: { text } }. Never retried automatically.
 */
export async function createComment(params: {
  token: string;
  actorUrn: string;
  postUrn: string;
  text: string;
  parentCommentUrn?: string | null;
}): Promise<CreateCommentResult> {
  const body: Record<string, unknown> = {
    actor: params.actorUrn,
    object: params.postUrn,
    message: { text: normalizeNewlines(params.text).trim() },
  };
  if (params.parentCommentUrn) body.parentComment = params.parentCommentUrn;
  const target = params.parentCommentUrn ?? params.postUrn;

  const res = await linkedinRequest<CommentResponse>({
    method: "POST",
    url: `${LINKEDIN_REST_BASE}/socialActions/${encodeURIComponent(target)}/comments`,
    token: params.token,
    body,
    versioned: true,
    restli: true,
    isWrite: true,
    timeoutMs: 30_000,
  });

  const fromBody = res.data?.commentUrn ?? res.data?.$URN ?? null;
  if (fromBody) return { urn: fromBody, status: res.status };
  const header = res.headers.get("x-restli-id");
  if (header) {
    const value = safeDecode(header);
    if (value.startsWith("urn:li:comment:")) return { urn: value, status: res.status };
    if (/^\d+$/.test(value)) return { urn: buildParentCommentUrn(params.postUrn, value), status: res.status };
  }
  const id = res.data?.id;
  if (id !== undefined && /^\d+$/.test(String(id))) return { urn: buildParentCommentUrn(params.postUrn, String(id)), status: res.status };
  return { urn: null, status: res.status };
}
