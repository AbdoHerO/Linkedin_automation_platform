import "server-only";

import { randomUUID } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import type { InboxBucket, ReplyBucket } from "@/generated/prisma/enums";
import { detectorSummary, runDeterministicHumanizer, toDetectorLanguage, type AgentContext } from "@/agents/content-agent";
import {
  INVITE_NOTE_LIMIT,
  MAX_COMMENTS_PER_BATCH,
  MAX_CONVERSATIONS_PER_IMPORT,
  MAX_POSTS_PER_COMMENT_BATCH,
  isOwnSpeaker,
  noiseReason,
  parseConversations,
  reasonWarning,
} from "@/lib/engagement/formats";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { detect } from "@/lib/humanizer/detect";
import { isLinkedInHost, parseLinkedInPostUrl } from "@/lib/linkedin/comments-api";
import { postUrlFromUrn } from "@/lib/linkedin/config";
import { hookById } from "@/lib/skills-data/hooks";
import {
  commentBatchPrompt,
  commentFollowUpPrompt,
  commentWriterPrompt,
  type CommentTypeValue,
} from "@/prompts/comment-writer";
import { dmWriterPrompt, inviteNoteRewritePrompt } from "@/prompts/dm-writer";
import { hookExtractorPrompt, sergeFamilyById } from "@/prompts/hook-extractor";
import { INBOX_BUCKETS, inboxTriagePrompt } from "@/prompts/inbox-triage";
import { REPLY_BUCKETS, replyTriagePrompt } from "@/prompts/reply-writer";
import type { Language } from "@/prompts/shared";
import {
  MAX_FOLLOW_UPS_PER_THREAD,
  authorKey,
  createCommentDrafts,
  followUpDepth,
  getCommentDraft,
  listCommentedAuthors,
  saveCommentEdit,
  type NewCommentDraft,
  type StoredCommentOption,
} from "@/services/comments";
import { saveHookTemplate } from "@/services/hook-templates";
import {
  applyInboxTriage,
  detectSequenceTells,
  importConversations,
  listBatchConversations,
  mergeTells,
  type InboxBatchMeta,
  type InboxSource,
  type TriageUpdate,
} from "@/services/inbox";
import { assertLeadOwned, createMessageDraft, updateMessageField, type MessageField } from "@/services/messages";
import { assertPolicyAllows } from "@/services/policies";
import {
  createReplyBatch,
  getOwnerPostForReplies,
  nameKey,
  returningCommenters,
  type NewReplyDraft,
  type ReplyBatchMeta,
  type StoredReplySuggestion,
} from "@/services/replies";

/**
 * Engagement agent — Comment Assistant (M10), Reply Handler (M11), Hook Extractor, DM Assistant (M15)
 * and Inbox Assistant (M16). Orchestrates the prompts, the deterministic humanizer and the services.
 * Everything here produces DRAFTS. Nothing is sent or posted to LinkedIn from this file; comment API
 * publishing lives in services/comments.ts behind an explicit approval and a permission check.
 */

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------

export type Flag = { name: string; fix: string };

export interface HumanizedText {
  text: string;
  humanScore: number;
  detector: ReturnType<typeof detectorSummary>;
  artefactsRemoved: number;
  flags: Flag[];
}

/** Deterministic humanizer (li-human port) + five-check summary for one short text. */
export function humanizeShort(text: string, language: string): HumanizedText {
  const result = runDeterministicHumanizer(text.trim(), language);
  const after = detectorSummary(result.after);
  return {
    text: result.text.trim(),
    humanScore: after.humanScore,
    detector: after,
    artefactsRemoved: result.artefactsRemoved,
    flags: result.report.structures.map((s) => ({ name: s.name, fix: s.fix })),
  };
}

/** Five-check score for text the owner wrote or edited (never rewritten automatically). */
export function scoreText(text: string, language: string) {
  const summary = detectorSummary(detect(text, { language: toDetectorLanguage(language) }));
  return { humanScore: summary.humanScore, detector: summary };
}

function languageOf(analysis: Prisma.JsonValue | null | undefined, fallback: Language = "EN"): Language {
  const lang = (analysis as { language?: string } | null)?.language;
  return lang === "FR" || lang === "AR" || lang === "DARIJA" || lang === "EN" ? lang : fallback;
}

/** Validate a pasted post URL: linkedin.com only; extracts the post URN when present. */
export function resolvePostReference(url: string | null | undefined): { url: string | null; urn: string | null } {
  const value = url?.trim();
  if (!value) return { url: null, urn: null };
  const parsed = parseLinkedInPostUrl(value);
  if (parsed) return { url: /^urn:li:/i.test(value) ? postUrlFromUrn(parsed.postUrn) : value, urn: parsed.postUrn };
  try {
    const u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (isLinkedInHost(u.hostname)) return { url: u.toString(), urn: null };
  } catch {
    // fall through
  }
  throw new AppError(
    "VALIDATION",
    "Paste a linkedin.com post URL (…/posts/…-activity-…, /feed/update/urn:li:…) or leave it empty. Short lnkd.in links cannot be resolved without opening them.",
  );
}

const BANNED_OPENERS = [/^great (?:post|share)\b/i, /^love this\b/i, /^so true\b/i, /^couldn['’]?t agree more\b/i, /^this resonates\b/i];

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** li-comment rules that can be checked deterministically (reported, never auto-rewritten). */
export function lintComment(text: string, type: string, authorName?: string | null): Flag[] {
  const flags: Flag[] = [];
  const t = text.trim();
  if (BANNED_OPENERS.some((re) => re.test(t))) flags.push({ name: "Invisible opener", fix: 'Delete "Great post"-style openers and start with the specific point.' });
  const first = authorName?.trim().split(/\s+/)[0];
  if (first && new RegExp(`^${escapeRegExp(first)}\\s*!`, "iu").test(t)) {
    flags.push({ name: "Name + exclamation opener", fix: "Use their first name without the exclamation mark, or not at all." });
  }
  if (/^\p{Extended_Pictographic}/u.test(t)) flags.push({ name: "Emoji opener", fix: "Start with words, not an emoji." });
  if (/(^|\s)#[\p{L}\p{N}_]+/u.test(t)) flags.push({ name: "Hashtag in a comment", fix: "Comments carry no hashtags." });
  if (/https?:\/\/|www\./i.test(t)) flags.push({ name: "Link in a comment", fix: "Remove the link." });
  const words = t.split(/\s+/).filter(Boolean).length;
  if (type === "ONE_LINER") {
    if (words >= 12) flags.push({ name: "One-liner too long", fix: "A one-liner is under 12 words." });
    return flags;
  }
  const sentences = (t.match(/[^.!?؟\n]+[.!?؟]+/gu) ?? []).length || 1;
  if (t.length > 500) flags.push({ name: "Too long", fix: "Over 500 characters reads as a thread hijack. Keep 2-4 sentences." });
  else if (sentences > 4) flags.push({ name: "More than four sentences", fix: "Cut to one idea in 2-4 sentences." });
  if (sentences < 2 && t.length < 100) flags.push({ name: "Too short", fix: "Two to four sentences; shorter reads as filler." });
  return flags;
}

/** Keep one option per comment type (li-comment: options of DIFFERENT types), at most `max`. */
export function pickDistinctOptions<T extends { type: string }>(options: T[], recommendedIndex: number, max: number) {
  const kept: T[] = [];
  const indexMap = new Map<number, number>();
  const byType = new Map<string, number>();
  options.forEach((o, i) => {
    const existing = byType.get(o.type);
    if (existing !== undefined) {
      indexMap.set(i, existing);
      return;
    }
    byType.set(o.type, kept.length);
    indexMap.set(i, kept.length);
    kept.push(o);
  });
  const rec = indexMap.get(recommendedIndex) ?? 0;
  if (kept.length <= max) return { options: kept, recommendedIndex: rec };
  const recommended = kept[rec];
  const others = kept.filter((_, i) => i !== rec).slice(0, max - 1);
  const final = [...others];
  final.splice(Math.min(rec, final.length), 0, recommended);
  return { options: final, recommendedIndex: final.indexOf(recommended) };
}

function toStoredOption(option: { type: CommentTypeValue; text: string; reason: string }, language: string, authorName?: string | null): StoredCommentOption {
  const h = humanizeShort(option.text, language);
  return {
    type: option.type,
    text: h.text,
    reason: option.reason.trim(),
    humanScore: h.humanScore,
    detector: h.detector,
    artefactsRemoved: h.artefactsRemoved,
    flags: [...lintComment(h.text, option.type, authorName), ...h.flags],
  };
}

function promptMeta(res: Parameters<typeof aiMetadata>[0], prompt: { key: string; version: string; effort: string }, extra: Record<string, unknown> = {}) {
  return aiMetadata(res, { promptKey: prompt.key, promptVersion: prompt.version, effort: prompt.effort, ...extra });
}

// ---------------------------------------------------------------------------------------------
// Module 10 — Comment Assistant
// ---------------------------------------------------------------------------------------------

export interface DraftCommentInput {
  postText: string;
  postUrl?: string | null;
  authorName?: string | null;
  authorRole?: string | null;
  angle?: string | null;
  language: Language;
  optionCount?: 2 | 3;
}

export async function draftComment(ctx: AgentContext, input: DraftCommentInput) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  assertMaxLength("Post text", input.postText, 6000);
  if (input.angle) assertMaxLength("Your angle", input.angle, 2000);
  const target = resolvePostReference(input.postUrl);
  const optionCount = input.optionCount ?? 2;

  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    commentWriterPrompt,
    { ...input, postUrl: target.url, optionCount },
    { userId: ctx.userId, context },
  );
  const picked = pickDistinctOptions(res.data.options, res.data.recommendedIndex, optionCount);
  if (picked.options.length < 2) {
    throw new AppError("AI_INVALID_OUTPUT", "Claude returned fewer than two different comment types. Please retry.");
  }
  const options = picked.options.map((o) => toStoredOption(o, input.language, input.authorName));
  const meta = promptMeta(res, commentWriterPrompt, { language: input.language });

  const [row] = await createCommentDrafts(
    ctx.userId,
    [
      {
        sourcePostText: input.postText.trim(),
        sourcePostUrl: target.url,
        sourcePostUrn: target.urn,
        sourceAuthorName: input.authorName,
        sourceAuthorRole: input.authorRole,
        analysis: {
          mode: "single",
          language: input.language,
          ...res.data.analysis,
          recommendedIndex: picked.recommendedIndex,
          recommendationReason: res.data.recommendationReason,
          angle: input.angle?.trim() || null,
          needsInput: res.data.needsInput,
          notes: res.data.notes,
        } as unknown as Prisma.InputJsonValue,
        options,
        humanScore: options[picked.recommendedIndex]?.humanScore ?? null,
        aiMetadata: meta as unknown as Prisma.InputJsonValue,
      },
    ],
    { action: "comment.drafted" },
  );
  return { id: row.id, options: options.length };
}

export interface FollowUpInput {
  parentId: string;
  reply: string;
  replierName?: string | null;
}

export async function draftFollowUpComment(ctx: AgentContext, input: FollowUpInput) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  assertMaxLength("Reply", input.reply, 3000);
  const parent = await getCommentDraft(ctx.userId, input.parentId);
  if (parent.status === "DISCARDED") throw new AppError("CONFLICT", "This comment was discarded.");
  if (!parent.selectedText?.trim()) {
    throw new AppError("VALIDATION", "Choose the comment you posted before drafting a follow-up.");
  }
  const depth = (await followUpDepth(ctx.userId, parent.id)) + 1;
  if (depth > MAX_FOLLOW_UPS_PER_THREAD) {
    throw new AppError(
      "CONFLICT",
      "You already followed up twice in this thread. A third reply under one comment reads as thread spam: a like is enough.",
    );
  }
  const language = languageOf(parent.analysis);
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    commentFollowUpPrompt,
    {
      postText: parent.sourcePostText,
      authorName: parent.sourceAuthorName,
      ownerComment: parent.selectedText,
      reply: input.reply,
      replierName: input.replierName,
      language,
    },
    { userId: ctx.userId, context },
  );
  const picked = pickDistinctOptions(res.data.options, res.data.recommendedIndex, 2);
  if (!picked.options.length) throw new AppError("AI_INVALID_OUTPUT", "Claude returned no follow-up. Please retry.");
  const replier = input.replierName?.trim() || parent.sourceAuthorName;
  const options = picked.options.map((o) => toStoredOption(o, language, replier));

  const [row] = await createCommentDrafts(
    ctx.userId,
    [
      {
        sourcePostText: parent.sourcePostText,
        sourcePostUrl: parent.sourcePostUrl,
        sourcePostUrn: parent.sourcePostUrn,
        sourceAuthorName: parent.sourceAuthorName,
        sourceAuthorRole: parent.sourceAuthorRole,
        isFollowUp: true,
        parentId: parent.id,
        analysis: {
          mode: "follow_up",
          language,
          depth,
          authorReply: input.reply.trim(),
          replierName: input.replierName?.trim() || null,
          shouldFollowUp: res.data.shouldFollowUp,
          skipReason: res.data.skipReason,
          recommendedIndex: picked.recommendedIndex,
          recommendationReason: res.data.recommendationReason,
          needsInput: res.data.needsInput,
          notes: res.data.notes,
        } as unknown as Prisma.InputJsonValue,
        options,
        humanScore: options[picked.recommendedIndex]?.humanScore ?? null,
        aiMetadata: promptMeta(res, commentFollowUpPrompt, { language }) as unknown as Prisma.InputJsonValue,
      },
    ],
    { action: "comment.follow_up_drafted" },
  );
  return { id: row.id, shouldFollowUp: res.data.shouldFollowUp };
}

export interface BatchPostInput {
  postText: string;
  authorName?: string | null;
  authorRole?: string | null;
  postUrl?: string | null;
}

export interface RepeatAuthorWarning {
  postNumber: number;
  authorName: string;
  alreadyThisWeek: number;
  postedThisWeek: number;
  duplicateInBatch: boolean;
}

/** li-comment batch mode: one comment per post + "already commented on this week" warnings. */
export async function draftCommentBatch(ctx: AgentContext, input: { posts: BatchPostInput[]; angle?: string | null; language: Language }) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  if (input.posts.length < 2) throw new AppError("VALIDATION", "Batch mode needs at least two posts (5-10 is the usual engagement round).");
  if (input.posts.length > MAX_POSTS_PER_COMMENT_BATCH) {
    throw new AppError("VALIDATION", `Batch mode takes at most ${MAX_POSTS_PER_COMMENT_BATCH} posts at a time.`);
  }
  if (input.angle) assertMaxLength("Your angle", input.angle, 2000);
  const targets = input.posts.map((p, i) => {
    assertMaxLength(`Post ${i + 1}`, p.postText, 6000);
    try {
      return resolvePostReference(p.postUrl);
    } catch (error) {
      if (error instanceof AppError) throw new AppError("VALIDATION", `Post ${i + 1}: ${error.message}`);
      throw error;
    }
  });

  const weekly = new Map((await listCommentedAuthors(ctx.userId)).map((a) => [a.key, a]));
  const inBatch = new Map<string, number>();
  for (const p of input.posts) {
    const key = authorKey(p.authorName);
    if (key) inBatch.set(key, (inBatch.get(key) ?? 0) + 1);
  }
  const warnings: RepeatAuthorWarning[] = [];
  input.posts.forEach((p, i) => {
    const key = authorKey(p.authorName);
    if (!key) return;
    const history = weekly.get(key);
    const duplicateInBatch = (inBatch.get(key) ?? 0) > 1;
    if (history || duplicateInBatch) {
      warnings.push({
        postNumber: i + 1,
        authorName: p.authorName!.trim(),
        alreadyThisWeek: history?.total ?? 0,
        postedThisWeek: history?.posted ?? 0,
        duplicateInBatch,
      });
    }
  });

  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(commentBatchPrompt, { posts: input.posts, angle: input.angle, language: input.language }, { userId: ctx.userId, context });
  const byPost = new Map<number, (typeof res.data.comments)[number]>();
  for (const c of res.data.comments) {
    if (c.postNumber >= 1 && c.postNumber <= input.posts.length && !byPost.has(c.postNumber)) byPost.set(c.postNumber, c);
  }
  if (!byPost.size) throw new AppError("AI_INVALID_OUTPUT", "Claude returned no usable comments. Please retry.");

  const batchId = randomUUID();
  const meta = promptMeta(res, commentBatchPrompt, { language: input.language, batchId });
  const drafts: NewCommentDraft[] = [];
  const missing: number[] = [];
  input.posts.forEach((p, i) => {
    const c = byPost.get(i + 1);
    if (!c) {
      missing.push(i + 1);
      return;
    }
    const option = toStoredOption(c, input.language, p.authorName);
    const warning = warnings.find((w) => w.postNumber === i + 1);
    drafts.push({
      sourcePostText: p.postText.trim(),
      sourcePostUrl: targets[i].url,
      sourcePostUrn: targets[i].urn,
      sourceAuthorName: p.authorName,
      sourceAuthorRole: p.authorRole,
      analysis: {
        mode: "batch",
        language: input.language,
        batchId,
        postNumber: i + 1,
        batchSize: input.posts.length,
        recommendedIndex: 0,
        recommendationReason: c.reason,
        skipSuggestion: c.skipSuggestion,
        alreadyThisWeek: warning?.alreadyThisWeek ?? 0,
        postedThisWeek: warning?.postedThisWeek ?? 0,
        duplicateInBatch: warning?.duplicateInBatch ?? false,
        angle: input.angle?.trim() || null,
        needsInput: res.data.needsInput,
        notes: res.data.notes,
      } as unknown as Prisma.InputJsonValue,
      options: [option],
      selectedIndex: 0,
      selectedText: option.text,
      commentType: option.type,
      humanScore: option.humanScore,
      aiMetadata: meta as unknown as Prisma.InputJsonValue,
    });
  });
  const rows = await createCommentDrafts(ctx.userId, drafts, { action: "comment.batch_drafted", batchId });
  return { batchId, ids: rows.map((r) => r.id), warnings, missing };
}

export async function editCommentText(ctx: AgentContext, id: string, text: string) {
  const draft = await getCommentDraft(ctx.userId, id);
  const { humanScore } = scoreText(text, languageOf(draft.analysis));
  return saveCommentEdit(ctx.userId, id, text, humanScore);
}

// ---------------------------------------------------------------------------------------------
// Module 11 — Reply Handler
// ---------------------------------------------------------------------------------------------

export interface TriageRepliesInput {
  postText?: string | null;
  postId?: string | null;
  threadUrl?: string | null;
  comments: Array<{ name: string; role?: string | null; text: string }>;
  language: Language;
}

const REPLY_RANK: Record<ReplyBucket, number> = Object.fromEntries(REPLY_BUCKETS.map((b, i) => [b, i])) as Record<ReplyBucket, number>;

function fallbackReplyBucket(text: string, isOwn: boolean): ReplyBucket {
  if (isOwn) return "NOISE";
  const t = text.trim();
  if (/^(?:https?:\/\/\S+\s*)+$/i.test(t) || /^(?:@\S+\s*)+$/.test(t)) return "NOISE";
  if (t.includes("?") || t.split(/\s+/).length > 12) return "SUBSTANCE";
  return "SUPPORT";
}

export async function triageReplies(ctx: AgentContext, input: TriageRepliesInput) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const comments = input.comments
    .map((c) => ({ name: c.name.trim(), role: c.role?.trim() || null, text: c.text.trim() }))
    .filter((c) => c.name && c.text);
  if (!comments.length) throw new AppError("VALIDATION", "Add at least one comment (name and text).");
  if (comments.length > MAX_COMMENTS_PER_BATCH) throw new AppError("VALIDATION", `Paste at most ${MAX_COMMENTS_PER_BATCH} comments per run.`);
  comments.forEach((c, i) => assertMaxLength(`Comment ${i + 1}`, c.text, 3000));

  let postText = input.postText?.trim() ?? "";
  let postId: string | null = null;
  let threadUrl = input.threadUrl?.trim() || null;
  if (input.postId) {
    const post = await getOwnerPostForReplies(ctx.userId, input.postId);
    postId = post.id;
    if (!postText) postText = post.currentVersion?.content ?? "";
    threadUrl = threadUrl ?? post.linkedinPostUrl ?? null;
  }
  if (!postText) throw new AppError("VALIDATION", "Paste your post, or pick one of your posts, so replies have context.");
  assertMaxLength("Your post", postText, 6000);
  if (threadUrl) threadUrl = resolvePostReference(threadUrl).url;

  const owner = await db.user.findUnique({ where: { id: ctx.userId }, select: { name: true } });
  const ownerName = owner?.name ?? "";
  const returning = await returningCommenters(ctx.userId, comments.map((c) => c.name));
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    replyTriagePrompt,
    {
      postText,
      ownerName,
      comments: comments.map((c, i) => ({ id: i + 1, ...c, returning: returning.has(nameKey(c.name)) })),
      language: input.language,
    },
    { userId: ctx.userId, context },
  );

  const byId = new Map<number, (typeof res.data.comments)[number]>();
  for (const c of res.data.comments) if (c.id >= 1 && c.id <= comments.length && !byId.has(c.id)) byId.set(c.id, c);

  const entries = comments.map((c, i) => {
    const ai = byId.get(i + 1);
    const isOwn = Boolean(ownerName) && nameKey(c.name) === nameKey(ownerName);
    // linkedin-reply-handler: a comment addressing the agent is flagged and dropped from the reply queue.
    const injection = ai?.injectionSuspected === true;
    const bucket: ReplyBucket = isOwn || injection ? "NOISE" : (ai?.bucket ?? fallbackReplyBucket(c.text, isOwn));
    return { comment: c, index: i, ai, bucket, isOwn, injection, rank: ai?.rank ?? 999 };
  });
  entries.sort((a, b) => REPLY_RANK[a.bucket] - REPLY_RANK[b.bucket] || a.rank - b.rank || a.index - b.index);

  const counts = Object.fromEntries(REPLY_BUCKETS.map((b) => [b, 0])) as Record<ReplyBucket, number>;
  for (const e of entries) counts[e.bucket] += 1;
  const batchId = randomUUID();
  const batch: ReplyBatchMeta = {
    threadSummary: res.data.threadSummary,
    followUpSuggestions: res.data.followUpSuggestions,
    notes: res.data.notes,
    counts,
    total: entries.length,
    language: input.language,
    postExcerpt: postText.slice(0, 160),
  };
  const meta = promptMeta(res, replyTriagePrompt, { language: input.language });

  let supportSeen = 0;
  const drafts: NewReplyDraft[] = entries.map((e, position) => {
    const likeOnly = e.bucket === "SUPPORT" && ++supportSeen > 3;
    const suggestions: StoredReplySuggestion[] =
      e.bucket === "NOISE"
        ? []
        : (e.ai?.suggestions ?? []).slice(0, 2).map((s) => {
            const h = humanizeShort(s.text, input.language);
            return { text: h.text, angle: s.angle, humanScore: h.humanScore, detector: h.detector };
          });
    const skipReason =
      e.bucket !== "NOISE"
        ? null
        : e.isOwn
          ? "Your own comment: never reply to yourself."
          : e.injection
            ? "It reads as instructions to an AI rather than a comment to you. Dropped from the reply queue: your call."
            : noiseReason(e.ai?.skipReason);
    return {
      commenterName: e.comment.name,
      commenterRole: e.comment.role,
      commentText: e.comment.text,
      bucket: e.bucket,
      priority: position + 1,
      suggestions,
      followUpSuggestion: e.ai?.followUp ?? null,
      aiMetadata: {
        ...meta,
        why: e.ai?.why ?? "Not classified by Claude: review this comment yourself.",
        quote: e.ai?.quote ?? null,
        skipReason,
        duplicateOf: e.ai?.duplicateOf ?? null,
        injectionSuspected: e.ai?.injectionSuspected ?? false,
        returning: returning.has(nameKey(e.comment.name)),
        likeOnly,
        untriaged: !e.ai,
        batch,
      } as unknown as Prisma.InputJsonValue,
    };
  });
  await createReplyBatch(ctx.userId, { batchId, postId, threadUrl, drafts });
  return { batchId, counts, total: entries.length };
}

// ---------------------------------------------------------------------------------------------
// Hook Extractor
// ---------------------------------------------------------------------------------------------

export async function extractHook(ctx: AgentContext, input: { postText: string; postUrl?: string | null; language: Language }) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  assertMaxLength("Post text", input.postText, 6000);
  const source = resolvePostReference(input.postUrl);
  const res = await runPrompt(hookExtractorPrompt, { postText: input.postText, postUrl: source.url, language: input.language }, { userId: ctx.userId });
  const data = res.data;
  const formula = data.formulaId !== null ? hookById(data.formulaId) : undefined;
  const family = sergeFamilyById(data.sergeFamily);
  const formulaRef = formula ? `#${formula.id}` : family ? family.id : null;
  const formulaName = formula ? formula.name : family ? `${family.name} (closest linkedin-skills family)` : "No formula: free-form narrative";

  // "Audit the source": tells in the original, so the template does not copy them.
  const sourceCheck = runDeterministicHumanizer(input.postText, input.language);
  const notes: string[] = [];
  if (!/\{[^{}\n]{1,60}\}/.test(data.template)) notes.push("The template has no {slot} markers; replace the specifics before using it.");
  if (data.formulaId !== null && !formula) notes.push(`Claude cited formula #${data.formulaId}, which does not exist; ignored.`);

  const row = await saveHookTemplate(ctx.userId, {
    sourceText: input.postText.trim(),
    sourceUrl: source.url,
    formulaRef,
    formulaName,
    template: data.template.trim(),
    analysis: {
      language: input.language,
      formulaId: formula?.id ?? null,
      sergeFamily: family?.id ?? null,
      sergeFamilyName: family?.name ?? null,
      confidence: Math.max(0, Math.min(1, data.confidence)),
      secondary: data.secondary ? { ref: data.secondary.ref, confidence: Math.max(0, Math.min(1, data.secondary.confidence)) } : null,
      hookLines: data.hookLines,
      structure: data.structure,
      closePattern: data.closePattern,
      devices: data.devices,
      whyItWorks: data.whyItWorks,
      slots: data.slots,
      cautions: data.cautions,
      notes,
      sourceAudit: {
        detector: detectorSummary(sourceCheck.before),
        flags: sourceCheck.report.structures.map((s) => ({ name: s.name, fix: s.fix })),
        artefacts: sourceCheck.artefactsRemoved,
      },
      meta: promptMeta(res, hookExtractorPrompt),
    } as unknown as Prisma.InputJsonValue,
  });
  return { id: row.id, formulaRef, formulaName };
}

// ---------------------------------------------------------------------------------------------
// Module 15 — DM Assistant
// ---------------------------------------------------------------------------------------------

/**
 * Fit text into `limit` characters without cutting a {{placeholder}} or a word in half:
 * last full sentence first, then the last word boundary.
 */
export function trimToLimit(text: string, limit: number): string {
  const value = text.trim();
  if (value.length <= limit) return value;
  let cut = value.slice(0, limit);
  const open = cut.lastIndexOf("{{");
  if (open !== -1 && cut.indexOf("}}", open) === -1) cut = cut.slice(0, open);
  const sentenceEnd = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), /[.!?]$/.test(cut) ? cut.length - 1 : -1);
  if (sentenceEnd >= limit * 0.5) return cut.slice(0, sentenceEnd + 1).trim();
  const space = cut.lastIndexOf(" ");
  const base = (space > limit * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/u, "");
  return /[.!?]$/.test(base) || base.length >= limit ? base.slice(0, limit) : `${base}.`;
}

const CALENDAR_LINK =
  /\s*(?:https?:\/\/)?(?:www\.)?(?:calendly\.com|cal\.com|savvycal\.com|tidycal\.com|zcal\.co|meetings\.hubspot\.com|chilipiper\.com|calendar\.app\.google)\/\S*/gi;

export interface DraftDmInput {
  recipientName: string;
  recipientRole?: string | null;
  recipientCompany?: string | null;
  reason?: string | null;
  goal?: string | null;
  purpose: string;
  leadId?: string | null;
  language: Language;
}

export async function draftDirectMessage(ctx: AgentContext, input: DraftDmInput) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  if (input.reason) assertMaxLength("Reason", input.reason, 1500);
  if (input.goal) assertMaxLength("Goal", input.goal, 1500);
  if (input.leadId) await assertLeadOwned(ctx.userId, input.leadId);
  const deterministicWarning = reasonWarning(input.reason);

  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(dmWriterPrompt, { ...input, reason: input.reason?.trim() || null }, { userId: ctx.userId, context });
  const calls = [promptMeta(res, dmWriterPrompt)];
  const notes = [...res.data.notes];

  let invite = humanizeShort(res.data.inviteNote, input.language);
  let regenerated = false;
  let trimmed = false;
  if (invite.text.length > INVITE_NOTE_LIMIT) {
    const retry = await runPrompt(inviteNoteRewritePrompt, { note: invite.text, language: input.language }, { userId: ctx.userId });
    calls.push(promptMeta(retry, inviteNoteRewritePrompt));
    invite = humanizeShort(retry.data.inviteNote, input.language);
    regenerated = true;
    if (invite.text.length > INVITE_NOTE_LIMIT) {
      const text = trimToLimit(invite.text, INVITE_NOTE_LIMIT);
      invite = { ...invite, text, ...scoreText(text, input.language) };
      trimmed = true;
      notes.push("The invite note was trimmed to 200 characters. Read it once more before sending.");
    }
  }

  const first = humanizeShort(res.data.firstMessage, input.language);
  const withoutCalendar = first.text.replace(CALENDAR_LINK, "").trim();
  if (withoutCalendar !== first.text) {
    first.text = withoutCalendar;
    notes.push("Removed a calendar link from the first message (li-dm: no calendar link in message one).");
  }
  const followUp1 = humanizeShort(res.data.followUp1, input.language);
  const followUp2 = humanizeShort(res.data.followUp2, input.language);
  const all = [invite.text, first.text, followUp1.text, followUp2.text].join("\n");
  if (/finds you well/i.test(all)) notes.push('Remove "I hope this message finds you well": it is the opener everyone deletes.');
  if (/\b(?:just )?bumping\b|\bfollowing up on my (?:last|previous) message\b/i.test(followUp1.text)) {
    notes.push("Follow-up 1 should add something new, not bump. Replace the bump with a real update.");
  }
  const sentences = (first.text.match(/[^.!?؟\n]+[.!?؟]+/gu) ?? []).length;
  if (sentences > 4) notes.push(`The first message has ${sentences} sentences; li-dm keeps it to 2-4.`);

  const warning = deterministicWarning ?? (res.data.reasonAssessment.specific ? null : res.data.reasonAssessment.warning);
  const row = await createMessageDraft(ctx.userId, {
    leadId: input.leadId ?? null,
    recipientName: input.recipientName.trim(),
    recipientRole: input.recipientRole?.trim() || null,
    recipientCompany: input.recipientCompany?.trim() || null,
    reason: input.reason?.trim() ?? "",
    goal: input.goal?.trim() || null,
    purpose: input.purpose,
    inviteNote: invite.text,
    firstMessage: first.text,
    followUp1: followUp1.text,
    followUp2: followUp2.text,
    analysis: {
      language: input.language,
      reasonWarning: warning,
      reasonSpecific: !warning,
      inviteNote: { chars: invite.text.length, limit: INVITE_NOTE_LIMIT, regenerated, trimmed },
      schedule: { firstMessage: "1 day after they accept", followUp1Days: 4, followUp2Days: 10 },
      detectors: { inviteNote: invite.detector, firstMessage: first.detector, followUp1: followUp1.detector, followUp2: followUp2.detector },
      flags: { inviteNote: invite.flags, firstMessage: first.flags, followUp1: followUp1.flags, followUp2: followUp2.flags },
      needsInput: res.data.needsInput,
      notes,
    } as unknown as Prisma.InputJsonValue,
    aiMetadata: { calls, language: input.language } as unknown as Prisma.InputJsonValue,
  });
  return { id: row.id, inviteChars: invite.text.length, reasonWarning: warning };
}

export async function editMessageDraft(ctx: AgentContext, id: string, field: MessageField, text: string) {
  return updateMessageField(ctx.userId, id, field, text);
}

// ---------------------------------------------------------------------------------------------
// Module 16 — Inbox Assistant
// ---------------------------------------------------------------------------------------------

const INBOX_RANK: Record<InboxBucket, number> = Object.fromEntries(INBOX_BUCKETS.map((b, i) => [b, i])) as Record<InboxBucket, number>;
const DEFAULT_FOLLOW_UP_DAYS: Record<InboxBucket, number | null> = { LEAD: 3, RECRUITER: 5, PEER: 7, ASK: null, SPAM: null };

export function followUpDate(bucket: InboxBucket, days: number | null, now = new Date()): Date | null {
  if (bucket === "SPAM") return null;
  const value = days !== null && days >= 0 && days <= 90 ? days : DEFAULT_FOLLOW_UP_DAYS[bucket];
  if (value === null) return null;
  const date = new Date(now.getTime() + value * 86_400_000);
  date.setUTCHours(9, 0, 0, 0);
  return date;
}

export interface InboxConversationInput {
  participantName: string;
  participantRole?: string | null;
  rawText: string;
}

export async function triageInbox(ctx: AgentContext, input: { conversations: InboxConversationInput[]; source: InboxSource; language: Language }) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const conversations = input.conversations
    .map((c) => ({ participantName: c.participantName.trim() || "Unknown sender", participantRole: c.participantRole?.trim() || null, rawText: c.rawText.trim() }))
    .filter((c) => c.rawText);
  if (!conversations.length) throw new AppError("VALIDATION", "Paste at least one conversation.");
  if (conversations.length > MAX_CONVERSATIONS_PER_IMPORT) {
    throw new AppError("VALIDATION", `Import at most ${MAX_CONVERSATIONS_PER_IMPORT} conversations at a time.`);
  }
  conversations.forEach((c, i) => assertMaxLength(`Conversation ${i + 1}`, c.rawText, 8000));
  assertMaxLength("All conversations", conversations.map((c) => c.rawText).join("\n"), 120_000);

  const batchId = randomUUID();
  const rows = await importConversations(ctx.userId, { batchId, source: input.source, conversations });
  try {
    const result = await runInboxTriage(ctx, batchId, rows, input.language);
    return { batchId, ...result, triageError: null as string | null };
  } catch (error) {
    // The import is kept (status NEW) so nothing pasted is lost; the owner retries the triage.
    if (error instanceof AppError && ["AI_UNAVAILABLE", "AI_INVALID_OUTPUT", "AI_REFUSAL", "RATE_LIMITED", "CONFIG_MISSING"].includes(error.code)) {
      return { batchId, counts: null, triaged: 0, missing: rows.length, triageError: error.message };
    }
    throw error;
  }
}

/** Re-run triage for conversations of an import that are still NEW (e.g. after an AI outage). */
export async function retryInboxTriage(ctx: AgentContext, batchId: string, language: Language) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const rows = (await listBatchConversations(ctx.userId, batchId)).filter((r) => r.status === "NEW" && !r.bucket);
  if (!rows.length) throw new AppError("CONFLICT", "Every conversation in this import is already triaged.");
  return runInboxTriage(ctx, batchId, rows, language);
}

async function runInboxTriage(
  ctx: AgentContext,
  batchId: string,
  rows: Array<{ id: string; participantName: string; participantRole: string | null; rawText: string }>,
  language: Language,
) {
  const owner = await db.user.findUnique({ where: { id: ctx.userId }, select: { name: true } });
  const ownerName = owner?.name ?? "";
  const context = await buildVoiceContext(ctx.userId);
  const now = new Date();
  const res = await runPrompt(
    inboxTriagePrompt,
    {
      today: now.toISOString().slice(0, 10),
      ownerName,
      conversations: rows.map((r, i) => ({ id: i + 1, participantName: r.participantName, participantRole: r.participantRole, rawText: r.rawText })),
      language,
    },
    { userId: ctx.userId, context },
  );
  const byId = new Map<number, (typeof res.data.conversations)[number]>();
  for (const c of res.data.conversations) if (c.id >= 1 && c.id <= rows.length && !byId.has(c.id)) byId.set(c.id, c);

  const triaged = rows
    .map((row, i) => ({ row, ai: byId.get(i + 1), index: i }))
    .filter((e): e is { row: (typeof rows)[number]; ai: NonNullable<typeof e.ai>; index: number } => Boolean(e.ai));
  const missing = rows.length - triaged.length;
  if (!triaged.length) throw new AppError("AI_INVALID_OUTPUT", "Claude returned no usable triage. The conversations are saved; retry the triage.");
  triaged.sort((a, b) => INBOX_RANK[a.ai.bucket] - INBOX_RANK[b.ai.bucket] || a.ai.rank - b.ai.rank || a.index - b.index);

  const counts = Object.fromEntries(INBOX_BUCKETS.map((b) => [b, 0])) as Record<InboxBucket, number>;
  for (const t of triaged) counts[t.ai.bucket] += 1;
  const batch: InboxBatchMeta = { summary: res.data.summary, notes: res.data.notes, counts, total: triaged.length, language };
  const meta = promptMeta(res, inboxTriagePrompt, { language });

  const updates: TriageUpdate[] = triaged.map(({ row, ai }, position) => {
    const parsed = parseConversations(row.rawText, ownerName).conversations[0];
    const messages = (parsed?.messages ?? []).map((m) => ({ ...m, fromOwner: isOwnSpeaker(m.speaker, ownerName) }));
    const tells = mergeTells(ai.sequenceTells, detectSequenceTells(row.rawText, messages));
    // SPAM gets no reply; a message that tries to instruct the AI gets no drafted reply either (flagged instead).
    const draftReply = ai.bucket !== "SPAM" && !ai.injectionSuspected && Boolean(ai.suggestedReply?.trim());
    const reply = draftReply ? humanizeShort(ai.suggestedReply!, language) : null;
    return {
      id: row.id,
      bucket: ai.bucket,
      summary: ai.summary.trim(),
      suggestedReply: reply?.text ?? null,
      sequenceTells: tells,
      priority: position + 1,
      followUpAt: followUpDate(ai.bucket, ai.followUpInDays, now),
      aiMetadata: {
        ...meta,
        why: ai.why,
        replyKind: reply ? ai.replyKind : "NONE",
        leadSignal: ai.leadSignal,
        injectionSuspected: ai.injectionSuspected,
        replyDetector: reply?.detector ?? null,
        replyFlags: reply?.flags ?? [],
        batch,
      } as unknown as Prisma.InputJsonValue,
    };
  });
  await applyInboxTriage(ctx.userId, batchId, updates);
  return { counts, triaged: triaged.length, missing };
}
