import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { EngagementImportKind, MetricSource } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { assertApifyUsable, fetchPostComments, fetchPostEngagers } from "@/lib/integrations/apify";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createLead, normalizeLinkedInUrl } from "@/services/leads";
import { normalizePostUrl } from "@/services/metrics-import";

/**
 * Engagement Monitor (Module 18).
 *
 * Input is what the owner pastes from their OWN post (likers/commenters, comment threads) or a
 * thread where an author answered their comment. Optional Apify fetches are labelled third-party
 * data. Nothing here contacts anyone: follow-ups are suggestions, and adding a person to the CRM
 * happens only on an explicit click (createLead, source ENGAGEMENT_MONITOR). Never auto-DM.
 */

export type EngagerType = "liker" | "commenter" | "reposter" | "unknown";

export interface Engager {
  index: number;
  name: string;
  headline: string | null;
  type: EngagerType;
  comment: string | null;
  profileUrl: string | null;
  leadId?: string | null;
}

export interface ParsedComment {
  index: number;
  author: { name: string; headline: string | null };
  text: string;
  isOwner: boolean;
  replies: Array<{ index: number; author: { name: string; headline: string | null }; text: string; isOwner: boolean }>;
}

export const MAX_ENGAGERS = 500;
export const MAX_PASTE_CHARS = 100_000;

// =====================================================================
// Parsing pasted engagement (pure)
// =====================================================================

const LINE_NOISE =
  /^(view .*profile|view profile|follow|following|connect|message|pending|more|see more|see less|show more|like|reply|load more( comments)?|show previous replies|author|edited|•|·|\d+[smhdwy]( •)?|\d+ (reactions?|comments?|reposts?|likes?|replies)|reactions?|all|•?\s*(1st|2nd|3rd\+?)( degree connection)?)$/i;
const TYPE_PREFIX = /^\s*(?:\[(likers?|likes?|commenters?|comments?|reposters?|reposts?|reshares?)\]|(likers?|likes?|commenters?|comments?|reposters?|reposts?|reshares?)\s*:)\s*/i;
const PROFILE_URL = /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[^\s,;|)]+/i;
const SEPARATOR = /\s+[—–-]\s+|\s*\|\s*|\t+/;

function typeFromPrefix(raw: string | undefined): EngagerType | null {
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (t.startsWith("like")) return "liker";
  if (t.startsWith("comment")) return "commenter";
  return "reposter";
}

/** Split "Name — Headline" (also " - ", " – ", " | " or a tab). */
export function splitNameLine(line: string): { name: string; headline: string | null } {
  const m = SEPARATOR.exec(line);
  const rawName = m ? line.slice(0, m.index) : line;
  const headline = m ? line.slice(m.index + m[0].length).trim() || null : null;
  // LinkedIn copy-paste adds connection degree / pronoun markers to names: "Jane Doe • 2nd", "Sam Lee (He/Him)".
  const name = rawName
    .replace(/\s*[•·]\s*(1st|2nd|3rd\+?)\s*$/i, "")
    .replace(/\s*\((?:he|she|they)\/(?:him|her|them|his|theirs)\)\s*$/i, "")
    .trim();
  return { name, headline };
}

export function normalizePersonName(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * One engager per line: "Name — Headline", optionally prefixed with "liker:", "commenter:" or
 * "reposter:" and optionally containing their linkedin.com/in/ URL. LinkedIn UI noise lines
 * ("View profile", "• 2nd", "Follow", ...) are ignored; duplicates are reported.
 */
export function parseEngagerLines(text: string, defaultType: EngagerType = "unknown") {
  const engagers: Engager[] = [];
  const skipped: Array<{ line: number; reason: string }> = [];
  const seen = new Map<string, number>();
  text.replace(/\r\n?/g, "\n").split("\n").forEach((rawLine, i) => {
    const lineNo = i + 1;
    let line = rawLine.trim();
    if (!line || LINE_NOISE.test(line)) return;
    const prefix = TYPE_PREFIX.exec(line);
    const type = typeFromPrefix(prefix?.[1] ?? prefix?.[2]) ?? defaultType;
    if (prefix) line = line.slice(prefix[0].length).trim();
    const url = PROFILE_URL.exec(line);
    let profileUrl: string | null = null;
    if (url) {
      line = line.replace(url[0], " ").replace(/\s+([—–\-|])\s*$/, "").replace(/\s{2,}/g, " ").trim();
      try {
        profileUrl = normalizeLinkedInUrl(url[0]);
      } catch {
        profileUrl = null;
      }
    }
    const { name, headline } = splitNameLine(line);
    if (!name) return;
    if (name.length > 120) {
      skipped.push({ line: lineNo, reason: "Too long to be a name. Use one 'Name — Headline' per line." });
      return;
    }
    if (engagers.length >= MAX_ENGAGERS) {
      skipped.push({ line: lineNo, reason: `Only the first ${MAX_ENGAGERS} people are kept per import.` });
      return;
    }
    const key = profileUrl ?? `${normalizePersonName(name)}|${normalizePersonName(headline ?? "")}`;
    const first = seen.get(key);
    if (first !== undefined) {
      skipped.push({ line: lineNo, reason: `Duplicate of line ${first}` });
      return;
    }
    seen.set(key, lineNo);
    engagers.push({ index: engagers.length + 1, name, headline: headline?.slice(0, 300) ?? null, type, comment: null, profileUrl });
  });
  return { engagers, skipped };
}

const REPLY_MARKER = /^\s*(?:>|↳|reply\s*:)\s?/i;

/**
 * Comment threads, blocks separated by a blank line:
 *   Jane Doe — Head of Growth at Acme
 *   Their comment text…
 *
 *   > Your Name — Founder
 *   > Your reply (lines starting with ">" are replies to the comment above)
 */
export function parseCommentThread(text: string, ownerName: string | null) {
  const owner = ownerName ? normalizePersonName(ownerName) : null;
  const comments: ParsedComment[] = [];
  const skipped: Array<{ block: number; reason: string }> = [];
  let counter = 0;
  const blocks = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  blocks.forEach((block, i) => {
    const rawLines = block.split("\n").filter((l) => l.trim() && !LINE_NOISE.test(l.trim()));
    if (!rawLines.length) return;
    const isReply = rawLines.every((l) => REPLY_MARKER.test(l));
    const lines = rawLines.map((l) => l.replace(REPLY_MARKER, "").trim()).filter((l) => l && !LINE_NOISE.test(l));
    if (!lines.length) return;
    const { name, headline } = splitNameLine(lines[0]);
    const body = lines.slice(1).join("\n").trim();
    if (!name || name.length > 120 || !body) {
      skipped.push({ block: i + 1, reason: "Each comment needs a 'Name — Headline' line followed by the comment text." });
      return;
    }
    counter += 1;
    const entry = { index: counter, author: { name, headline: headline?.slice(0, 300) ?? null }, text: body.slice(0, 5000), isOwner: owner !== null && normalizePersonName(name) === owner };
    const parent = comments.at(-1);
    if (isReply && parent) parent.replies.push(entry);
    else comments.push({ ...entry, replies: [] });
  });
  return { comments, skipped };
}

export interface ThreadStats {
  topLevel: number;
  replies: number;
  uniqueCommenters: number;
  ownerReplies: number;
  /** Indexes of top-level comments by others that have no reply from the owner yet. */
  awaitingReply: number[];
}

export function threadStats(comments: ParsedComment[]): ThreadStats {
  const people = new Set<string>();
  let replies = 0;
  let ownerReplies = 0;
  const awaitingReply: number[] = [];
  for (const c of comments) {
    if (!c.isOwner) people.add(normalizePersonName(c.author.name));
    replies += c.replies.length;
    const owned = c.replies.filter((r) => r.isOwner).length;
    ownerReplies += owned;
    for (const r of c.replies) if (!r.isOwner) people.add(normalizePersonName(r.author.name));
    if (!c.isOwner && owned === 0) awaitingReply.push(c.index);
  }
  return { topLevel: comments.length, replies, uniqueCommenters: people.size, ownerReplies, awaitingReply };
}

/** Unique non-owner people in a thread, with their first comment, for ICP analysis. */
export function engagersFromThread(comments: ParsedComment[]): Engager[] {
  const seen = new Set<string>();
  const out: Engager[] = [];
  const consider = (author: { name: string; headline: string | null }, text: string, isOwner: boolean) => {
    if (isOwner) return;
    const key = normalizePersonName(author.name);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ index: out.length + 1, name: author.name, headline: author.headline, type: "commenter", comment: text.slice(0, 1500), profileUrl: null });
  };
  for (const c of comments) {
    consider(c.author, c.text, c.isOwner);
    for (const r of c.replies) consider(r.author, r.text, r.isOwner);
  }
  return out.slice(0, MAX_ENGAGERS);
}

/** "Director at Acme Corp" -> { jobTitle: "Director", company: "Acme Corp" }. */
export function splitHeadline(headline: string | null): { jobTitle: string | null; company: string | null } {
  if (!headline) return { jobTitle: null, company: null };
  const first = headline.split(/\s+\|\s+|\s+·\s+/)[0].trim();
  const m = /^(.*?)\s+(?:at|@|chez|en)\s+(.+)$/i.exec(first);
  if (m && m[1].trim() && m[2].trim()) return { jobTitle: m[1].trim().slice(0, 200), company: m[2].trim().slice(0, 200) };
  return { jobTitle: first.slice(0, 200) || null, company: null };
}

// =====================================================================
// Thread monitor timing (pure) — linkedin-skills/linkedin-thread-monitor, timing matrix (v2)
// =====================================================================

export type ThreadStageKey = "WATCH" | "HOT" | "WARM" | "COOL" | "COLD" | "DORMANT" | "CLOSED";

export interface ThreadTimingInput {
  commentedAt: Date;
  authorRepliedAt: Date | null;
  hasAuthorReply: boolean;
  myRepliesInThread?: number;
  authorDeletedReply?: boolean;
}

export interface ThreadStage {
  stage: ThreadStageKey;
  priority: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  canReplyInThread: boolean;
  respondWithin: string | null;
  checkBackAt: string | null;
  hoursSinceComment: number;
  hoursSinceAuthorReply: number | null;
  guidance: string;
}

export const THREAD_TIMING_SOURCE =
  "Timing heuristics from linkedin-skills/linkedin-thread-monitor (thread-timing.md). They are the skill author's observations, not LinkedIn data.";

const H = 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function classifyThreadStage(input: ThreadTimingInput, now: Date = new Date()): ThreadStage {
  const hoursSinceComment = round1((now.getTime() - input.commentedAt.getTime()) / H);
  const hoursSinceAuthorReply = input.hasAuthorReply && input.authorRepliedAt ? round1((now.getTime() - input.authorRepliedAt.getTime()) / H) : null;
  const base = { hoursSinceComment, hoursSinceAuthorReply, respondWithin: null, checkBackAt: null };
  type StageCore = Pick<ThreadStage, "stage" | "priority" | "canReplyInThread" | "guidance"> & Partial<Pick<ThreadStage, "respondWithin" | "checkBackAt">>;
  const make = (s: StageCore): ThreadStage => ({ ...base, ...s });

  if (input.authorDeletedReply) {
    return make({ stage: "CLOSED", priority: "NONE", canReplyInThread: false, guidance: "The author deleted their reply: they reconsidered. Do not reply." });
  }
  if ((input.myRepliesInThread ?? 0) >= 2) {
    return make({
      stage: "CLOSED",
      priority: "NONE",
      canReplyInThread: false,
      guidance: "You already have two replies under this comment. A third would chain 3+ replies under one comment, which reads as thread hijacking. Let it rest.",
    });
  }
  const lastTurnHours = hoursSinceAuthorReply ?? hoursSinceComment;
  if (hoursSinceComment > 72 || lastTurnHours > 72) {
    return make({
      stage: "DORMANT",
      priority: input.hasAuthorReply ? "MEDIUM" : "NONE",
      canReplyInThread: false,
      guidance: input.hasAuthorReply
        ? "More than 72 hours since the last turn: don't reply in the thread (low visibility, reads as desperate). If the exchange matters, continue it in a personal message that you write and send yourself, with one new thought."
        : "More than 72 hours and no reply from the author: the thread is closed. Move on.",
    });
  }
  if (!input.hasAuthorReply) {
    if (hoursSinceComment < 6) {
      return make({
        stage: "WATCH",
        priority: "LOW",
        canReplyInThread: false,
        checkBackAt: new Date(now.getTime() + 3 * H).toISOString(),
        guidance: "Under 6 hours: the author may still reply (most author replies arrive in the first 6 hours). Check back in about 3 hours.",
      });
    }
    if (hoursSinceComment <= 24) {
      return make({ stage: "COLD", priority: "NONE", canReplyInThread: false, guidance: "6-24 hours and no author reply: skip this thread." });
    }
    return make({ stage: "DORMANT", priority: "NONE", canReplyInThread: false, guidance: "24-72 hours and no author reply: the thread is dormant. Don't chase it." });
  }
  const r = hoursSinceAuthorReply ?? 0;
  if (hoursSinceComment < 6 || (hoursSinceComment <= 24 && r < 2)) {
    return make({ stage: "HOT", priority: "HIGH", canReplyInThread: true, respondWithin: "90 minutes", guidance: "The author just replied. Respond within about 90 minutes while the thread is moving." });
  }
  if (hoursSinceComment <= 24 && r <= 12) {
    return make({ stage: "WARM", priority: "HIGH", canReplyInThread: true, respondWithin: "2 hours", guidance: "Warm-reply window (6-24h): respond within about 2 hours." });
  }
  return make({ stage: "COOL", priority: "MEDIUM", canReplyInThread: true, respondWithin: "4 hours", guidance: "Still respondable but slower: respond within about 4 hours, before it goes cold." });
}

// =====================================================================
// Storage
// =====================================================================

export interface EngagementItems {
  version: 1;
  engagers: Engager[];
  ownerName?: string | null;
  comments?: ParsedComment[];
  stats?: ThreadStats;
  skipped?: Array<{ line?: number; block?: number; reason: string }>;
  apify?: { runs: number; estimatedCostUsd: number; fetchedAt: string } | null;
}

export interface EngagerAnalysis {
  index: number;
  tier: "PEER" | "ASPIRATIONAL" | "PROSPECT" | "OTHER";
  reason: string;
  seniority: string;
  signal: "HIGH" | "LOW" | "UNKNOWN";
  followUp: "REPLY_TO_COMMENT" | "COMMENT_BACK" | "ADD_TO_CRM" | "NONE";
  followUpNote: string;
}

export interface EngagementAnalysis {
  icpUsed: string;
  engagers: EngagerAnalysis[];
  tiers: Record<EngagerAnalysis["tier"], number>;
  commentThemes: Array<{ theme: string; count: number; exampleIndexes: number[] }>;
  summary: string;
  warnings: string[];
  analysedAt: string;
}

export function readItems(value: Prisma.JsonValue | null): EngagementItems {
  const v = (value ?? {}) as Partial<EngagementItems>;
  return { version: 1, ...v, engagers: Array.isArray(v.engagers) ? v.engagers : [] };
}

export function readAnalysis(value: Prisma.JsonValue | null): EngagementAnalysis | null {
  const v = value as Partial<EngagementAnalysis> | null;
  return v && Array.isArray(v.engagers) ? (v as EngagementAnalysis) : null;
}

export interface CreateEngagementImportInput {
  kind: "ENGAGERS" | "COMMENT_THREAD";
  postUrl?: string | null;
  postText?: string | null;
  rawText: string;
  ownerName?: string | null;
  defaultType?: EngagerType;
}

function validatePostFields(postUrl?: string | null, postText?: string | null) {
  const url = normalizePostUrl(postUrl);
  if (url.error) throw new AppError("VALIDATION", url.error);
  const text = postText?.replace(/\r\n?/g, "\n").trim() ?? "";
  if (text.length > 10_000) throw new AppError("VALIDATION", "Post text is limited to 10,000 characters.");
  return { postUrl: url.value, postText: text || null };
}

export async function createEngagementImport(userId: string, input: CreateEngagementImportInput) {
  const raw = input.rawText.replace(/\r\n?/g, "\n").trim();
  if (!raw) throw new AppError("VALIDATION", "Paste the engagement data first.");
  if (raw.length > MAX_PASTE_CHARS) throw new AppError("VALIDATION", `Pasted text is limited to ${MAX_PASTE_CHARS.toLocaleString()} characters.`);
  const post = validatePostFields(input.postUrl, input.postText);
  let items: EngagementItems;
  if (input.kind === "ENGAGERS") {
    const { engagers, skipped } = parseEngagerLines(raw, input.defaultType ?? "unknown");
    if (!engagers.length) throw new AppError("VALIDATION", "No people found. Paste one 'Name — Headline' per line.");
    items = { version: 1, engagers, skipped };
  } else {
    const ownerName = input.ownerName?.trim() || null;
    const { comments, skipped } = parseCommentThread(raw, ownerName);
    if (!comments.length) throw new AppError("VALIDATION", "No comments found. Separate comments with a blank line and start each with 'Name — Headline'.");
    items = { version: 1, engagers: engagersFromThread(comments), ownerName, comments, stats: threadStats(comments), skipped };
  }
  const row = await db.engagementImport.create({
    data: {
      userId,
      kind: input.kind,
      postUrl: post.postUrl,
      postText: post.postText,
      rawText: raw,
      items: items as unknown as Prisma.InputJsonValue,
      source: "MANUAL",
    },
  });
  await audit({ userId, action: "engagement.imported", entityType: "EngagementImport", entityId: row.id, metadata: { kind: input.kind, people: items.engagers.length } });
  return row;
}

/** Third-party profile links are kept only when they are linkedin.com profile URLs. */
function safeProfileUrl(url: string | null | undefined): string | null {
  try {
    return normalizeLinkedInUrl(url);
  } catch {
    return null;
  }
}

/** Store an Apify fetch (third-party data) as an import; the raw text is a readable roster for transparency. */
export async function createFetchedEngagementImport(
  userId: string,
  input: {
    kind: "ENGAGERS" | "COMMENT_THREAD";
    postUrl: string;
    engagers?: Array<{ type: "liker" | "commenter" | "reposter"; name: string; headline: string | null; profileUrl: string | null; comment: string | null }>;
    comments?: Array<{ author: { name: string; headline: string | null }; text: string; replies: Array<{ author: { name: string; headline: string | null }; text: string }> }>;
    ownerName?: string | null;
    runs: number;
    estimatedCostUsd: number;
    source: MetricSource;
  },
) {
  const post = validatePostFields(input.postUrl, null);
  const apify = { runs: input.runs, estimatedCostUsd: input.estimatedCostUsd, fetchedAt: new Date().toISOString() };
  let items: EngagementItems;
  let rawText: string;
  if (input.kind === "ENGAGERS") {
    const engagers: Engager[] = (input.engagers ?? []).slice(0, MAX_ENGAGERS).map((e, i) => ({
      index: i + 1,
      name: e.name,
      headline: e.headline,
      type: e.type,
      comment: e.comment,
      profileUrl: safeProfileUrl(e.profileUrl),
    }));
    if (!engagers.length) throw new AppError("NOT_FOUND", "Apify returned no engagers for this post (it may be private or removed). Paste the list instead.");
    items = { version: 1, engagers, apify };
    rawText = engagers.map((e) => `${e.type}: ${e.name}${e.headline ? ` — ${e.headline}` : ""}`).join("\n");
  } else {
    const owner = input.ownerName ? normalizePersonName(input.ownerName) : null;
    let counter = 0;
    const comments: ParsedComment[] = (input.comments ?? []).map((c) => ({
      index: ++counter,
      author: c.author,
      text: c.text,
      isOwner: owner !== null && normalizePersonName(c.author.name) === owner,
      replies: c.replies.map((r) => ({ index: ++counter, author: r.author, text: r.text, isOwner: owner !== null && normalizePersonName(r.author.name) === owner })),
    }));
    if (!comments.length) throw new AppError("NOT_FOUND", "Apify returned no comments for this post. Paste the thread instead.");
    items = { version: 1, engagers: engagersFromThread(comments), ownerName: input.ownerName ?? null, comments, stats: threadStats(comments), apify };
    rawText = comments
      .map((c) => [`${c.author.name}${c.author.headline ? ` — ${c.author.headline}` : ""}`, c.text, ...c.replies.map((r) => `> ${r.author.name}: ${r.text}`)].join("\n"))
      .join("\n\n");
  }
  const row = await db.engagementImport.create({
    data: {
      userId,
      kind: input.kind,
      postUrl: post.postUrl,
      rawText: rawText.slice(0, MAX_PASTE_CHARS),
      items: items as unknown as Prisma.InputJsonValue,
      source: input.source,
    },
  });
  await audit({
    userId,
    action: "engagement.fetched_third_party",
    entityType: "EngagementImport",
    entityId: row.id,
    metadata: { kind: input.kind, people: items.engagers.length, source: input.source, runs: input.runs, estimatedCostUsd: input.estimatedCostUsd },
  });
  return row;
}

export const APIFY_FETCHES_PER_HOUR = 10;

/**
 * Optional third-party fetch (Apify) for the owner's OWN post. Refused unless the owner confirms the
 * post is theirs (linkedin-engager-analytics hard rule) and the Apify gate passes (token + compliance
 * review + enabled). Rate limited to protect spend.
 */
export async function fetchEngagementViaApify(
  userId: string,
  input: { kind: "ENGAGERS" | "COMMENT_THREAD"; postUrl: string; ownPostConfirmed: boolean; maxItems?: number; ownerName?: string | null },
) {
  if (!input.ownPostConfirmed) {
    throw new AppError("VALIDATION", "Only fetch engagement for your own posts. Confirm that this post is yours.");
  }
  await assertApifyUsable(userId);
  await enforceRateLimit(`apify:${userId}`, APIFY_FETCHES_PER_HOUR, 3600, "Apify fetches");
  if (input.kind === "ENGAGERS") {
    const res = await fetchPostEngagers(userId, input.postUrl, { maxItems: input.maxItems ?? 50 });
    return createFetchedEngagementImport(userId, {
      kind: "ENGAGERS",
      postUrl: input.postUrl,
      engagers: res.engagers,
      runs: res.runs,
      estimatedCostUsd: res.estimatedCostUsd,
      source: "APIFY",
    });
  }
  const res = await fetchPostComments(userId, input.postUrl, { limit: input.maxItems ?? 20 });
  return createFetchedEngagementImport(userId, {
    kind: "COMMENT_THREAD",
    postUrl: input.postUrl,
    comments: res.comments,
    ownerName: input.ownerName ?? null,
    runs: 1,
    estimatedCostUsd: res.estimatedCostUsd,
    source: "APIFY",
  });
}

export async function listEngagementImports(userId: string, opts: { kinds?: EngagementImportKind[]; take?: number } = {}) {
  const rows = await db.engagementImport.findMany({
    where: { userId, ...(opts.kinds?.length ? { kind: { in: opts.kinds } } : {}) },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 30,
    select: { id: true, kind: true, postUrl: true, postText: true, items: true, analysis: true, source: true, createdAt: true },
  });
  return rows.map((r) => {
    const items = readItems(r.items);
    const analysis = readAnalysis(r.analysis);
    return {
      id: r.id,
      kind: r.kind,
      postUrl: r.postUrl,
      postExcerpt: r.postText ? r.postText.slice(0, 140) : null,
      source: r.source,
      createdAt: r.createdAt,
      people: items.engagers.length,
      comments: items.stats ? items.stats.topLevel + items.stats.replies : null,
      awaitingReply: items.stats?.awaitingReply.length ?? null,
      addedToCrm: items.engagers.filter((e) => e.leadId).length,
      tiers: analysis?.tiers ?? null,
      analysed: Boolean(analysis),
      thread: r.kind === "MY_COMMENTS" ? ((r.items ?? null) as unknown as ThreadCheckItems | null) : null,
      threadDraft: r.kind === "MY_COMMENTS" ? ((r.analysis ?? null) as unknown as ThreadCheckAnalysis | null) : null,
    };
  });
}

export async function getEngagementImport(userId: string, importId: string) {
  const row = await db.engagementImport.findFirst({ where: { id: importId, userId } });
  if (!row) throw notFound("Engagement import");
  return row;
}

/** Hard delete: imported third-party data is removed entirely when the owner asks. */
export async function deleteEngagementImport(userId: string, importId: string) {
  const row = await db.engagementImport.findFirst({ where: { id: importId, userId }, select: { id: true, kind: true } });
  if (!row) throw notFound("Engagement import");
  await db.engagementImport.delete({ where: { id: row.id } });
  await audit({ userId, action: "engagement.deleted", entityType: "EngagementImport", entityId: row.id, metadata: { kind: row.kind } });
}

/**
 * Keep exactly one analysis per engager: unknown indexes are dropped, missing people are added as
 * OTHER with a warning (the model may never invent or drop a person).
 */
export function reconcileAnalysis(engagers: Engager[], raw: { icpUsed: string; engagers: EngagerAnalysis[]; commentThemes: EngagementAnalysis["commentThemes"]; summary: string; warnings: string[] }): EngagementAnalysis {
  const valid = new Set(engagers.map((e) => e.index));
  const byIndex = new Map<number, EngagerAnalysis>();
  let unknown = 0;
  for (const a of raw.engagers) {
    if (!valid.has(a.index)) {
      unknown += 1;
      continue;
    }
    if (!byIndex.has(a.index)) byIndex.set(a.index, a);
  }
  const warnings = [...raw.warnings];
  if (unknown) warnings.push(`${unknown} classification(s) referred to people who are not in the list and were discarded.`);
  const missing = engagers.filter((e) => !byIndex.has(e.index));
  if (missing.length) warnings.push(`${missing.length} people were not classified by the model and are shown as Other.`);
  const result: EngagerAnalysis[] = engagers.map(
    (e) =>
      byIndex.get(e.index) ?? {
        index: e.index,
        tier: "OTHER",
        reason: "Not classified by the model.",
        seniority: "UNKNOWN",
        signal: "UNKNOWN",
        followUp: "NONE",
        followUpNote: "",
      },
  );
  const tiers = { PEER: 0, ASPIRATIONAL: 0, PROSPECT: 0, OTHER: 0 };
  for (const a of result) tiers[a.tier] += 1;
  return {
    icpUsed: raw.icpUsed,
    engagers: result,
    tiers,
    commentThemes: raw.commentThemes.map((t) => ({ ...t, exampleIndexes: t.exampleIndexes.filter((i) => valid.has(i)) })),
    summary: raw.summary,
    warnings,
    analysedAt: new Date().toISOString(),
  };
}

export async function saveEngagementAnalysis(userId: string, importId: string, analysis: EngagementAnalysis, aiMetadata: Record<string, unknown>, opts: { automated?: boolean } = {}) {
  const row = await db.engagementImport.findFirst({ where: { id: importId, userId }, select: { id: true } });
  if (!row) throw notFound("Engagement import");
  const updated = await db.engagementImport.update({
    where: { id: importId },
    data: { analysis: analysis as unknown as Prisma.InputJsonValue, aiMetadata: aiMetadata as Prisma.InputJsonValue },
  });
  await audit({
    userId,
    actorType: opts.automated ? "WORKFLOW" : "USER",
    action: "engagement.analysed",
    entityType: "EngagementImport",
    entityId: importId,
    metadata: { tiers: analysis.tiers },
  });
  return updated;
}

const TIER_TAG: Record<EngagerAnalysis["tier"], string | null> = { PEER: "Peer", ASPIRATIONAL: "Aspirational", PROSPECT: "Prospect", OTHER: null };

/** Explicit click only: create (or find) a CRM lead for one engager. Never sends anything. */
export async function addEngagerToCrm(userId: string, importId: string, index: number) {
  const row = await getEngagementImport(userId, importId);
  const items = readItems(row.items);
  const engager = items.engagers.find((e) => e.index === index);
  if (!engager) throw notFound("Engager");
  if (engager.leadId) {
    const existing = await db.lead.findFirst({ where: { id: engager.leadId, userId, deletedAt: null } });
    if (existing) return { lead: existing, alreadyAdded: true };
  }
  const analysis = readAnalysis(row.analysis)?.engagers.find((a) => a.index === index) ?? null;
  const { jobTitle, company } = splitHeadline(engager.headline);
  let linkedinUrl: string | null = null;
  try {
    linkedinUrl = normalizeLinkedInUrl(engager.profileUrl);
  } catch {
    linkedinUrl = null;
  }
  const when = row.createdAt.toISOString().slice(0, 10);
  const notes = [
    `Engaged with your post${row.postUrl ? ` ${row.postUrl}` : ""} as a ${engager.type === "unknown" ? "engager" : engager.type} (Engagement Monitor, ${when}${row.source === "APIFY" ? ", third-party data via Apify" : ""}).`,
    engager.headline ? `Headline at the time: ${engager.headline}` : null,
    engager.comment ? `Their comment: "${engager.comment.slice(0, 600)}"` : null,
    analysis ? `ICP fit: ${analysis.tier.toLowerCase()} — ${analysis.reason}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  const tag = analysis ? TIER_TAG[analysis.tier] : null;
  const lead = await createLead(
    userId,
    {
      fullName: engager.name,
      linkedinUrl,
      jobTitle,
      company,
      notes,
      source: "ENGAGEMENT_MONITOR",
      lastInteractionAt: row.createdAt,
      tagNames: tag ? [tag] : [],
    },
    { automated: false },
  );
  items.engagers = items.engagers.map((e) => (e.index === index ? { ...e, leadId: lead.id } : e));
  await db.engagementImport.update({ where: { id: row.id }, data: { items: items as unknown as Prisma.InputJsonValue } });
  await audit({ userId, action: "engagement.added_to_crm", entityType: "EngagementImport", entityId: row.id, metadata: { leadId: lead.id } });
  return { lead, alreadyAdded: false };
}

// =====================================================================
// Thread checks (kind MY_COMMENTS)
// =====================================================================

export interface ThreadCheckItems {
  version: 1;
  engagers: [];
  thread: {
    postUrl: string | null;
    postAuthor: string;
    postAuthorHeadline: string | null;
    postText: string | null;
    myComment: string;
    commentedAt: string;
    authorReply: string | null;
    authorRepliedAt: string | null;
    myRepliesInThread: number;
    authorDeletedReply: boolean;
    language: string;
  };
  stage: ThreadStage;
  timingSource: string;
}

export interface ThreadCheckAnalysis {
  read: string;
  options: Array<{ text: string; approach: string; humanScore?: number | null }>;
  avoid: string[];
  needsInput: Array<{ placeholder: string; question: string }>;
}

export interface ThreadCheckInput {
  postUrl?: string | null;
  postAuthor: string;
  postAuthorHeadline?: string | null;
  postText?: string | null;
  myComment: string;
  commentedAt: Date;
  authorReply?: string | null;
  authorRepliedAt?: Date | null;
  myRepliesInThread?: number;
  authorDeletedReply?: boolean;
  language?: string;
}

export function validateThreadInput(input: ThreadCheckInput, now = new Date()) {
  const post = validatePostFields(input.postUrl, input.postText);
  const postAuthor = input.postAuthor.replace(/\s+/g, " ").trim();
  if (!postAuthor) throw new AppError("VALIDATION", "Who wrote the post?");
  if (postAuthor.length > 120) throw new AppError("VALIDATION", "Author name is too long.");
  const myComment = input.myComment.replace(/\r\n?/g, "\n").trim();
  if (!myComment) throw new AppError("VALIDATION", "Paste your comment.");
  if (myComment.length > 3000) throw new AppError("VALIDATION", "Your comment is limited to 3,000 characters.");
  const authorReply = input.authorReply?.replace(/\r\n?/g, "\n").trim() || null;
  if (authorReply && authorReply.length > 3000) throw new AppError("VALIDATION", "The author's reply is limited to 3,000 characters.");
  if (Number.isNaN(input.commentedAt.getTime())) throw new AppError("VALIDATION", "When did you comment?");
  if (input.commentedAt.getTime() > now.getTime() + 5 * 60_000) throw new AppError("VALIDATION", "Your comment time cannot be in the future.");
  let authorRepliedAt: Date | null = null;
  if (authorReply) {
    if (!input.authorRepliedAt || Number.isNaN(input.authorRepliedAt.getTime())) throw new AppError("VALIDATION", "When did the author reply?");
    if (input.authorRepliedAt.getTime() < input.commentedAt.getTime()) throw new AppError("VALIDATION", "The author's reply cannot be earlier than your comment.");
    if (input.authorRepliedAt.getTime() > now.getTime() + 5 * 60_000) throw new AppError("VALIDATION", "The reply time cannot be in the future.");
    authorRepliedAt = input.authorRepliedAt;
  }
  const myRepliesInThread = Math.max(0, Math.min(20, Math.floor(input.myRepliesInThread ?? 0)));
  return {
    ...post,
    postAuthor,
    postAuthorHeadline: input.postAuthorHeadline?.trim().slice(0, 300) || null,
    myComment,
    commentedAt: input.commentedAt,
    authorReply,
    authorRepliedAt,
    myRepliesInThread,
    authorDeletedReply: Boolean(input.authorDeletedReply),
    language: input.language ?? "EN",
  };
}

export async function saveThreadCheck(
  userId: string,
  thread: ReturnType<typeof validateThreadInput>,
  stage: ThreadStage,
  draft: ThreadCheckAnalysis | null,
  aiMetadata: Record<string, unknown> | null,
) {
  const items: ThreadCheckItems = {
    version: 1,
    engagers: [],
    thread: {
      postUrl: thread.postUrl,
      postAuthor: thread.postAuthor,
      postAuthorHeadline: thread.postAuthorHeadline,
      postText: thread.postText,
      myComment: thread.myComment,
      commentedAt: thread.commentedAt.toISOString(),
      authorReply: thread.authorReply,
      authorRepliedAt: thread.authorRepliedAt?.toISOString() ?? null,
      myRepliesInThread: thread.myRepliesInThread,
      authorDeletedReply: thread.authorDeletedReply,
      language: thread.language,
    },
    stage,
    timingSource: THREAD_TIMING_SOURCE,
  };
  const row = await db.engagementImport.create({
    data: {
      userId,
      kind: "MY_COMMENTS",
      postUrl: thread.postUrl,
      postText: thread.postText,
      rawText: [`My comment: ${thread.myComment}`, thread.authorReply ? `${thread.postAuthor} replied: ${thread.authorReply}` : null].filter(Boolean).join("\n\n"),
      items: items as unknown as Prisma.InputJsonValue,
      analysis: draft ? (draft as unknown as Prisma.InputJsonValue) : undefined,
      aiMetadata: aiMetadata ? (aiMetadata as Prisma.InputJsonValue) : undefined,
      source: "MANUAL",
    },
  });
  await audit({ userId, action: "engagement.thread_checked", entityType: "EngagementImport", entityId: row.id, metadata: { stage: stage.stage, drafted: Boolean(draft) } });
  return row;
}

// =====================================================================
// Overview
// =====================================================================

export async function getEngagementOverview(userId: string, days = 30) {
  const since = new Date(Date.now() - days * 86_400_000);
  const [imports, leadsAdded] = await Promise.all([
    db.engagementImport.findMany({ where: { userId, createdAt: { gte: since } }, select: { kind: true, items: true, analysis: true, source: true } }),
    db.lead.count({ where: { userId, deletedAt: null, source: "ENGAGEMENT_MONITOR", createdAt: { gte: since } } }),
  ]);
  const tiers = { PEER: 0, ASPIRATIONAL: 0, PROSPECT: 0, OTHER: 0 };
  let people = 0;
  let analysed = 0;
  let awaitingReply = 0;
  const stages: Partial<Record<ThreadStageKey, number>> = {};
  for (const imp of imports) {
    if (imp.kind === "MY_COMMENTS") {
      const s = ((imp.items ?? {}) as unknown as Partial<ThreadCheckItems>).stage?.stage;
      if (s) stages[s] = (stages[s] ?? 0) + 1;
      continue;
    }
    const items = readItems(imp.items);
    people += items.engagers.length;
    awaitingReply += items.stats?.awaitingReply.length ?? 0;
    const analysis = readAnalysis(imp.analysis);
    if (analysis) {
      analysed += 1;
      for (const k of Object.keys(tiers) as Array<keyof typeof tiers>) tiers[k] += analysis.tiers[k] ?? 0;
    }
  }
  return {
    days,
    imports: imports.filter((i) => i.kind !== "MY_COMMENTS").length,
    threadChecks: imports.filter((i) => i.kind === "MY_COMMENTS").length,
    thirdPartyImports: imports.filter((i) => i.source === "APIFY").length,
    people,
    analysed,
    tiers,
    awaitingReply,
    leadsAdded,
    stages,
  };
}

/** The owner's ICP as stored in their voice profile (target audience), for pre-filling the analysis form. */
export async function getDefaultIcp(userId: string): Promise<string | null> {
  const [voice, profile] = await Promise.all([
    db.voiceProfile.findUnique({ where: { userId }, select: { targetAudience: true } }),
    db.userProfile.findUnique({ where: { userId }, select: { targetAudience: true } }),
  ]);
  return voice?.targetAudience?.trim() || profile?.targetAudience?.trim() || null;
}
