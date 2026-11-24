import "server-only";

import type { IntegrationStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { configured, getCredential } from "@/lib/config/credentials";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

/**
 * OPTIONAL Apify adapter (Module 18) for the four documented no-cookie actors used by
 * linkedin-skills (lib/apify_client.py, references/mcp-read-layer.md).
 *
 * Apify data is THIRD-PARTY data scraped from public LinkedIn pages. It is not official LinkedIn
 * API access, and it may conflict with LinkedIn's User Agreement. The adapter is therefore DISABLED
 * by default and every call is refused unless ALL of these hold:
 *   1. an Apify token is configured (Settings → API keys, stored encrypted, or the server environment; never sent to the browser);
 *   2. the owner recorded a compliance review (Integration.complianceReviewedAt);
 *   3. the owner enabled the integration (Integration.enabled).
 *
 * Calls use run-sync-get-dataset-items with the token in the Authorization header (never in the
 * query string), follow no redirects, and are never retried automatically: a retried synchronous
 * run can start a second billed run. Personal data is minimised (no profile pictures, no raw payloads).
 */

export const APIFY_BASE_URL = "https://api.apify.com/v2";

export const APIFY_DATA_LABEL = "Third-party data (Apify), not official LinkedIn API";

export const APIFY_ACTORS = {
  postDetail: { id: "apimaestro~linkedin-post-detail", label: "Post body by URL", pricePerThousandUsd: 1 },
  postComments: {
    id: "apimaestro~linkedin-post-comments-replies-engagements-scraper-no-cookies",
    label: "Comments and replies on a post",
    pricePerThousandUsd: 5,
  },
  profileComments: { id: "apimaestro~linkedin-profile-comments", label: "Your own recent comments", pricePerThousandUsd: 5 },
  postEngagers: {
    id: "scraping_solutions~linkedin-posts-engagers-likers-and-commenters-no-cookies",
    label: "Likers and commenters on a post",
    pricePerThousandUsd: 5,
  },
} as const;

export type ApifyActorKey = keyof typeof APIFY_ACTORS;

/** Hard caps per call (cost guard). At $5 per 1,000 results, 200 engagers cost about $1. */
export const APIFY_LIMITS = { engagers: 200, comments: 100, profileComments: 100 } as const;

export function estimateApifyCostUsd(actor: ApifyActorKey, results: number): number {
  return Math.round(((APIFY_ACTORS[actor].pricePerThousandUsd * Math.max(0, results)) / 1000) * 1000) / 1000;
}

// =====================================================================
// Gating
// =====================================================================

export interface ApifyGateInput {
  tokenConfigured: boolean;
  integration: { enabled: boolean; complianceReviewedAt: Date | null } | null;
}

export interface ApifyGate {
  usable: boolean;
  reasons: string[];
}

/** Pure gate (unit-tested): usable only when token + compliance review + enabled all hold. */
export function evaluateApifyGate(input: ApifyGateInput): ApifyGate {
  const reasons: string[] = [];
  if (!input.tokenConfigured) reasons.push("APIFY_TOKEN is not configured (Settings → API keys).");
  if (!input.integration?.complianceReviewedAt) reasons.push("No compliance review has been recorded.");
  if (!input.integration?.enabled) reasons.push("The Apify integration is disabled.");
  return { usable: reasons.length === 0, reasons };
}

export function apifyIntegrationStatus(input: ApifyGateInput): IntegrationStatus {
  if (!input.tokenConfigured) return "CREDENTIALS_MISSING";
  if (!input.integration?.complianceReviewedAt) return "PERMISSION_RESTRICTED";
  if (!input.integration.enabled) return "NOT_CONFIGURED";
  return "OPERATIONAL";
}

async function getIntegration(userId: string) {
  return db.integration.findUnique({ where: { userId_type: { userId, type: "APIFY" } } });
}

export interface ApifyStatusView {
  tokenConfigured: boolean;
  enabled: boolean;
  complianceReviewedAt: string | null;
  complianceNotes: string | null;
  usable: boolean;
  reasons: string[];
  status: IntegrationStatus;
  lastCheckedAt: string | null;
  lastError: string | null;
  dataLabel: string;
  actors: Array<{ key: ApifyActorKey; actor: string; label: string; pricePerThousandUsd: number }>;
}

/** Serializable status for the UI. Never includes the token or any part of it. */
export async function getApifyStatus(userId: string): Promise<ApifyStatusView> {
  const integration = await getIntegration(userId);
  const gateInput = { tokenConfigured: await configured.apify(userId), integration };
  const gate = evaluateApifyGate(gateInput);
  return {
    tokenConfigured: gateInput.tokenConfigured,
    enabled: Boolean(integration?.enabled),
    complianceReviewedAt: integration?.complianceReviewedAt?.toISOString() ?? null,
    complianceNotes: integration?.complianceNotes ?? null,
    usable: gate.usable,
    reasons: gate.reasons,
    status: apifyIntegrationStatus(gateInput),
    lastCheckedAt: integration?.lastCheckedAt?.toISOString() ?? null,
    lastError: integration?.lastError ?? null,
    dataLabel: APIFY_DATA_LABEL,
    actors: (Object.keys(APIFY_ACTORS) as ApifyActorKey[]).map((key) => ({
      key,
      actor: APIFY_ACTORS[key].id.replace("~", "/"),
      label: APIFY_ACTORS[key].label,
      pricePerThousandUsd: APIFY_ACTORS[key].pricePerThousandUsd,
    })),
  };
}

/** Record (or withdraw) the owner's compliance review. Withdrawing also disables the integration. */
export async function recordApifyComplianceReview(userId: string, input: { reviewed: boolean; notes: string }) {
  const notes = input.notes.replace(/\r\n?/g, "\n").trim();
  if (input.reviewed && notes.length < 20) {
    throw new AppError("VALIDATION", "Describe the review (data access, cost, privacy and compliance) in at least 20 characters.");
  }
  if (notes.length > 4000) throw new AppError("VALIDATION", "Review notes are limited to 4,000 characters.");
  const tokenConfigured = await configured.apify(userId);
  const complianceReviewedAt = input.reviewed ? new Date() : null;
  const current = await getIntegration(userId);
  const enabled = input.reviewed ? Boolean(current?.enabled) : false;
  const status = apifyIntegrationStatus({ tokenConfigured, integration: { enabled, complianceReviewedAt } });
  const row = await db.integration.upsert({
    where: { userId_type: { userId, type: "APIFY" } },
    create: { userId, type: "APIFY", enabled, status, complianceReviewedAt, complianceNotes: notes || null },
    update: { enabled, status, complianceReviewedAt, complianceNotes: notes || null },
  });
  await audit({
    userId,
    action: input.reviewed ? "integration.apify.compliance_reviewed" : "integration.apify.compliance_withdrawn",
    entityType: "Integration",
    entityId: row.id,
    metadata: { enabled },
  });
  return row;
}

/** Enabling requires the token AND a recorded compliance review; disabling is always allowed. */
export async function setApifyEnabled(userId: string, enabled: boolean) {
  const tokenConfigured = await configured.apify(userId);
  const current = await getIntegration(userId);
  if (enabled) {
    const gate = evaluateApifyGate({ tokenConfigured, integration: { enabled: true, complianceReviewedAt: current?.complianceReviewedAt ?? null } });
    if (!gate.usable) throw new AppError("PERMISSION_RESTRICTED", `Apify cannot be enabled: ${gate.reasons.join(" ")}`);
  }
  const status = apifyIntegrationStatus({ tokenConfigured, integration: { enabled, complianceReviewedAt: current?.complianceReviewedAt ?? null } });
  const row = await db.integration.upsert({
    where: { userId_type: { userId, type: "APIFY" } },
    create: { userId, type: "APIFY", enabled, status },
    update: { enabled, status },
  });
  await audit({ userId, action: enabled ? "integration.apify.enabled" : "integration.apify.disabled", entityType: "Integration", entityId: row.id });
  return row;
}

/** Throws (with every reason) unless all three conditions hold. Returns the token for internal use only. */
async function requireUsableToken(userId: string): Promise<string> {
  const integration = await getIntegration(userId);
  const token = await getCredential("APIFY_TOKEN", userId);
  const gate = evaluateApifyGate({ tokenConfigured: Boolean(token), integration });
  if (!gate.usable) throw new AppError("PERMISSION_RESTRICTED", `Apify is not available: ${gate.reasons.join(" ")}`);
  if (!token) throw new AppError("CONFIG_MISSING", "No Apify token yet. Add one in Settings → API keys.");
  return token;
}

export async function assertApifyUsable(userId: string): Promise<void> {
  await requireUsableToken(userId);
}

// =====================================================================
// HTTP
// =====================================================================

async function recordOutcome(userId: string, error: string | null) {
  try {
    await db.integration.update({
      where: { userId_type: { userId, type: "APIFY" } },
      data: { lastCheckedAt: new Date(), lastError: error },
    });
  } catch {
    // Status bookkeeping must never break the request.
  }
}

async function runActor(userId: string, actor: ApifyActorKey, input: Record<string, unknown>, timeoutMs = 150_000): Promise<unknown[]> {
  const token = await requireUsableToken(userId);
  const url = `${APIFY_BASE_URL}/acts/${APIFY_ACTORS[actor].id}/run-sync-get-dataset-items`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(input),
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    await recordOutcome(userId, "Network error or timeout.");
    throw new AppError("PROVIDER_UNAVAILABLE", "Could not reach Apify (network error or timeout). It was not retried automatically, to avoid a second billed run.");
  } finally {
    clearTimeout(timer);
  }

  let failure: AppError | null = null;
  if (response.status === 401 || response.status === 403) failure = new AppError("CONFIG_MISSING", "Apify rejected the token. Check it in Settings → API keys.");
  else if (response.status === 402) failure = new AppError("PROVIDER_ERROR", "Apify reports insufficient credit for this run.");
  else if (response.status === 429) failure = new AppError("RATE_LIMITED", "Apify is rate limiting requests. Try again later.");
  else if (!response.ok) failure = new AppError("PROVIDER_ERROR", `Apify returned HTTP ${response.status}.`);
  if (failure) {
    await recordOutcome(userId, failure.message);
    logger.warn("apify.request_failed", { actor, status: response.status });
    throw failure;
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    await recordOutcome(userId, "Non-JSON response.");
    throw new AppError("PROVIDER_ERROR", "Apify returned a response that is not JSON.");
  }
  if (!Array.isArray(data)) {
    await recordOutcome(userId, "Unexpected response shape.");
    throw new AppError("PROVIDER_ERROR", "The Apify actor run failed or returned an unexpected response.");
  }
  await recordOutcome(userId, null);
  return data;
}

// =====================================================================
// Actors (normalized, minimised)
// =====================================================================

function str(v: unknown, max = 500): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function assertLinkedInUrl(raw: string, what = "Post URL"): string {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || !/(^|\.)linkedin\.com$/i.test(u.hostname)) throw new Error("host");
    return u.toString();
  } catch {
    throw new AppError("VALIDATION", `${what} must be an https://www.linkedin.com/ URL.`);
  }
}

export type EngagerType = "likers" | "commenters" | "reshares";

export interface ApifyEngager {
  type: "liker" | "commenter" | "reposter";
  name: string;
  headline: string | null;
  profileUrl: string | null;
  comment: string | null;
}

const ENGAGER_KIND: Record<EngagerType, ApifyEngager["type"]> = { likers: "liker", commenters: "commenter", reshares: "reposter" };

export function normalizeEngagerRow(row: unknown, requested: EngagerType): ApifyEngager | null {
  const r = obj(row);
  const name = str(r.name, 200);
  if (!name) return null;
  const rowType = str(r.type) as EngagerType | null;
  return {
    type: ENGAGER_KIND[rowType && rowType in ENGAGER_KIND ? rowType : requested],
    name,
    headline: str(r.subtitle, 300),
    profileUrl: str(r.url_profile, 300),
    comment: str(r.content, 2000),
  };
}

/** Likers / commenters / resharers on ONE post. The budget is split evenly across types (one billed run per type). */
export async function fetchPostEngagers(
  userId: string,
  postUrl: string,
  opts: { types?: EngagerType[]; maxItems?: number } = {},
): Promise<{ engagers: ApifyEngager[]; runs: number; estimatedCostUsd: number }> {
  const url = assertLinkedInUrl(postUrl);
  const requested: EngagerType[] = opts.types ?? ["likers", "commenters"];
  const types = [...new Set(requested)];
  if (!types.length || types.some((t) => !(t in ENGAGER_KIND))) throw new AppError("VALIDATION", "Choose likers, commenters and/or reshares.");
  const maxItems = opts.maxItems ?? 50;
  if (!Number.isInteger(maxItems) || maxItems <= 0) throw new AppError("VALIDATION", "The number of engagers must be greater than zero.");
  const budget = Math.min(maxItems, APIFY_LIMITS.engagers);
  const perType = Math.max(1, Math.min(Math.floor(budget / types.length), 3000));
  const engagers: ApifyEngager[] = [];
  const seen = new Set<string>();
  for (const type of types) {
    const rows = await runActor(userId, "postEngagers", { urls: [url], resultsLimit: perType, type });
    for (const row of rows) {
      const e = normalizeEngagerRow(row, type);
      if (!e) continue;
      const key = `${e.type}|${(e.profileUrl ?? e.name).toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      engagers.push(e);
    }
  }
  const truncated = engagers.slice(0, budget);
  return { engagers: truncated, runs: types.length, estimatedCostUsd: estimateApifyCostUsd("postEngagers", truncated.length) };
}

export interface ApifyComment {
  author: { name: string; headline: string | null; profileUrl: string | null };
  text: string;
  postedAt: string | null;
  replies: Array<{ author: { name: string; headline: string | null; profileUrl: string | null }; text: string; postedAt: string | null }>;
}

function normalizeCommentRow(row: unknown): Omit<ApifyComment, "replies"> | null {
  const r = obj(row);
  const author = obj(r.author);
  const name = str(author.name, 200);
  const text = str(r.text, 5000);
  if (!name || !text) return null;
  const postedAt = obj(r.posted_at);
  const ts = num(postedAt.timestamp);
  return {
    author: { name, headline: str(author.headline, 300), profileUrl: str(author.profile_url, 300) },
    text,
    postedAt: ts ? new Date(ts).toISOString() : str(postedAt.date, 40),
  };
}

/** Comments + replies on ONE post ("most relevant" keeps the reply threads). */
export async function fetchPostComments(
  userId: string,
  postUrl: string,
  opts: { limit?: number; sortOrder?: "most relevant" | "most recent" } = {},
): Promise<{ comments: ApifyComment[]; estimatedCostUsd: number }> {
  const url = assertLinkedInUrl(postUrl);
  const limit = opts.limit ?? 20;
  if (!Number.isInteger(limit) || limit <= 0) throw new AppError("VALIDATION", "The number of comments must be greater than zero.");
  const sortOrder = opts.sortOrder ?? "most relevant";
  if (sortOrder !== "most relevant" && sortOrder !== "most recent") throw new AppError("VALIDATION", "Unknown sort order.");
  const rows = await runActor(userId, "postComments", { postIds: [url], limit: Math.min(limit, APIFY_LIMITS.comments), sortOrder });
  const comments: ApifyComment[] = [];
  let results = 0;
  for (const row of rows) {
    if (obj(row).summary !== undefined) continue; // the actor appends a run-summary row
    const top = normalizeCommentRow(row);
    if (!top) continue;
    results += 1;
    const replies = (Array.isArray(obj(row).replies) ? (obj(row).replies as unknown[]) : [])
      .map(normalizeCommentRow)
      .filter((r): r is Omit<ApifyComment, "replies"> => Boolean(r));
    results += replies.length;
    comments.push({ ...top, replies });
  }
  return { comments, estimatedCostUsd: estimateApifyCostUsd("postComments", Math.max(results, Math.min(limit, APIFY_LIMITS.comments))) };
}

export interface ApifyPost {
  text: string | null;
  url: string | null;
  authorName: string | null;
  authorHeadline: string | null;
  numReactions: number | null;
  numComments: number | null;
  numShares: number | null;
  postedAt: string | null;
}

/** Post body by URL. An empty result means private, removed or login-walled: never retried or guessed. */
export async function fetchPost(userId: string, postUrl: string): Promise<ApifyPost> {
  const url = assertLinkedInUrl(postUrl);
  const rows = await runActor(userId, "postDetail", { post_urls: [url] });
  const raw = obj(rows[0]);
  const post = obj(raw.post);
  const author = obj(raw.author);
  const stats = obj(raw.stats);
  const created = obj(post.created_at);
  const result: ApifyPost = {
    text: str(post.text, 10_000),
    url: str(post.url, 500),
    authorName: str(author.name, 200),
    authorHeadline: str(author.headline, 300),
    numReactions: num(stats.total_reactions),
    numComments: num(stats.comments),
    numShares: num(stats.shares),
    postedAt: num(created.timestamp) ? new Date(num(created.timestamp)!).toISOString() : str(created.date, 40),
  };
  if (!result.text && !result.authorName) {
    throw new AppError("NOT_FOUND", "This post is not readable (private, removed or login-walled). Paste its text instead.");
  }
  return result;
}

export interface ApifyProfileComment {
  text: string;
  commentUrl: string | null;
  createdAt: string | null;
  post: { text: string | null; url: string | null; authorName: string | null };
}

/** The owner's own recent comments (thread monitor input). `handle` = last path segment of the profile URL. */
export async function fetchUserRecentComments(userId: string, handle: string, opts: { limit?: number } = {}): Promise<ApifyProfileComment[]> {
  const username = handle.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9\-_%]{3,100}$/.test(username)) throw new AppError("VALIDATION", "Enter your LinkedIn handle (the last part of your profile URL).");
  const limit = opts.limit ?? 30;
  if (!Number.isInteger(limit) || limit <= 0) throw new AppError("VALIDATION", "The number of comments must be greater than zero.");
  const rows = await runActor(userId, "profileComments", { usernames: [username], limit: Math.min(limit, APIFY_LIMITS.profileComments) });
  return rows.flatMap((row) => {
    const r = obj(row);
    const text = str(r.comment_text, 5000);
    if (!text) return [];
    const post = obj(r.post);
    const created = obj(r.created_at);
    return [
      {
        text,
        commentUrl: str(r.comment_link, 500),
        createdAt: num(created.timestamp) ? new Date(num(created.timestamp)!).toISOString() : str(created.formatted, 40),
        post: { text: str(post.post_text, 3000), url: str(post.post_url, 500), authorName: str(obj(post.post_author).name, 200) },
      },
    ];
  });
}
