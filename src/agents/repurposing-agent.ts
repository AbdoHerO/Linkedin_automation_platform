import "server-only";

import type { ContentLanguage } from "@/generated/prisma/enums";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { audit } from "@/lib/audit";
import { countWords, normalizeSlides } from "@/lib/carousel/rules";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { repurposePrompt } from "@/prompts/repurposer";
import { assertPolicyAllows } from "@/services/policies";
import {
  SOURCE_MAX_CHARS,
  SOURCE_MIN_CHARS,
  SOURCE_TYPE_LABELS,
  YOUTUBE_EXPLANATION,
  countExtract,
  fetchArticle,
  getRepurposeIdea,
  hookWarnings,
  isYouTubeUrl,
  loadPdfSource,
  markIdeaDrafted,
  normalizeExtract,
  normalizePlan,
  orderWeek,
  parsePublicHttpUrl,
  prepareSourceText,
  saveRepurposeSession,
  sessionView,
  type CarouselOutline,
  type RepurposeIdeaNotes,
  type RepurposeSessionData,
  type RepurposeSessionView,
  type SourceType,
} from "@/services/repurpose";

import { generatePostDraft, type AgentContext } from "./content-agent";

/**
 * Repurposing agent (Module 14, li-repurpose): source -> extraction with counts -> a week of standalone
 * posts (varied hooks, strongest claim first, story midweek, mechanism last) -> drafts on request, one at
 * a time, through the Post Writer with origin REPURPOSED and the source recorded in sourceRef.
 */

export interface AnalyzeSourceInput {
  sourceType: SourceType;
  text?: string | null;
  title?: string | null;
  sourceRef?: string | null;
  fileName?: string | null;
  assetId?: string | null;
  ownership: "OWN" | "THIRD_PARTY";
  author?: string | null;
  language: ContentLanguage;
  audience?: string | null;
  postsTarget?: number;
}

export interface AnalyzeSourceResult {
  saved: boolean;
  sessionId: string | null;
  session: RepurposeSessionView;
}

/** Fetches an article so the owner can see (and trim) exactly what will be analysed. */
export async function fetchArticleForRepurpose(ctx: AgentContext, url: string) {
  if (isYouTubeUrl(url)) throw new AppError("UNSUPPORTED", YOUTUBE_EXPLANATION);
  await enforceRateLimit(`fetch:${ctx.userId}`, 30, 60 * 60, "page fetches");
  const article = await fetchArticle(url);
  await audit({
    userId: ctx.userId,
    action: "repurpose.url_fetched",
    entityType: "ContentIdea",
    metadata: { host: new URL(article.finalUrl).host, bytes: article.bytes, chars: article.chars, truncated: article.truncated },
  });
  return article;
}

function requireHttpRef(ref: string | null | undefined, label: string): string {
  if (!ref?.trim()) throw new AppError("VALIDATION", `Add the ${label} link so the posts can credit it.`);
  try {
    return parsePublicHttpUrl(ref).toString();
  } catch {
    throw new AppError("VALIDATION", `The ${label} link is not a valid public http(s) URL.`);
  }
}

export async function analyzeRepurposeSource(ctx: AgentContext, input: AnalyzeSourceInput): Promise<AnalyzeSourceResult> {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });

  let sourceRef = input.sourceRef?.trim() || null;
  if (input.sourceType === "ARTICLE_URL") {
    sourceRef = requireHttpRef(sourceRef, "article");
    if (isYouTubeUrl(sourceRef)) throw new AppError("UNSUPPORTED", YOUTUBE_EXPLANATION);
  }
  if (input.sourceType === "YOUTUBE_TRANSCRIPT" && sourceRef) {
    sourceRef = requireHttpRef(sourceRef, "video");
    if (!isYouTubeUrl(sourceRef)) throw new AppError("VALIDATION", "That is not a YouTube link.");
  }
  if (input.ownership === "THIRD_PARTY" && input.author) assertMaxLength("Author", input.author, 200);

  let text: string | null = null;
  let attachments: Array<{ kind: "pdf"; base64: string; title?: string }> | undefined;
  let fileName = input.fileName?.trim().slice(0, 200) || null;
  let assetId: string | null = null;
  if (input.sourceType === "PDF") {
    if (!input.assetId) throw new AppError("VALIDATION", "Upload the PDF first.");
    const pdf = await loadPdfSource(ctx.userId, input.assetId);
    attachments = [{ kind: "pdf", base64: pdf.base64, title: pdf.fileName }];
    fileName = pdf.fileName;
    assetId = pdf.assetId;
    sourceRef = sourceRef ?? pdf.fileName;
  } else {
    text = prepareSourceText(input.text ?? "", input.sourceType);
    if (text.length < SOURCE_MIN_CHARS) {
      throw new AppError("VALIDATION", "That source is too short to repurpose. Paste at least a few paragraphs (a full transcript, article or newsletter works best).");
    }
    assertMaxLength("Source", text, SOURCE_MAX_CHARS);
    if (!sourceRef && fileName) sourceRef = fileName;
  }

  const postsTarget = Math.min(6, Math.max(4, Math.round(input.postsTarget ?? 5)));
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    repurposePrompt,
    {
      sourceTypeLabel: SOURCE_TYPE_LABELS[input.sourceType],
      title: input.title?.trim() || null,
      sourceRef,
      ownership: input.ownership,
      author: input.author?.trim() || null,
      language: input.language,
      audience: input.audience?.trim() || null,
      text,
      hasPdfAttachment: Boolean(attachments),
      postsTarget,
    },
    { userId: ctx.userId, context, attachments },
  );
  const out = res.data;

  const { extract, idMap } = normalizeExtract(out.extract);
  const { counts, total, thin } = countExtract(extract);
  const week = orderWeek(normalizePlan(out.week, idMap)).slice(0, 6);
  const alternatives = normalizePlan(out.alternatives, idMap).slice(0, 4);
  const warnings: string[] = [];
  if (thin) {
    warnings.push(`Thin source: only ${total} usable item${total === 1 ? "" : "s"} found (fewer than four). Posts squeezed out of it will be thin too.`);
  } else if (week.length < 4) {
    warnings.push(`Only ${week.length} standalone post${week.length === 1 ? "" : "s"} could be planned from this source.`);
  }
  warnings.push(...hookWarnings(week), ...out.warnings.map((w) => w.trim()).filter(Boolean));

  const slides = normalizeSlides(out.carousel.slides);
  const carousel: CarouselOutline = {
    suitable: out.carousel.suitable && slides.length >= 4,
    reason: out.carousel.reason.trim(),
    topic: out.carousel.topic.trim(),
    slides: out.carousel.suitable ? slides : [],
  };

  const title = (input.title?.trim() || out.sourceTitle.trim() || fileName || "Untitled source").slice(0, 200);
  const session: RepurposeSessionData = {
    createdAt: new Date().toISOString(),
    source: {
      type: input.sourceType,
      typeLabel: SOURCE_TYPE_LABELS[input.sourceType],
      ref: sourceRef,
      title,
      about: out.about.trim(),
      words: text ? countWords(text) : null,
      chars: text ? text.length : null,
      truncated: false,
      assetId,
      fileName,
      ownership: input.ownership,
      author: input.ownership === "THIRD_PARTY" ? input.author?.trim() || null : null,
      language: input.language,
      audience: input.audience?.trim() || null,
      excerpt: text ? text.slice(0, 600) : "",
    },
    extract,
    counts,
    total,
    thin,
    warnings: [...new Set(warnings)],
    carousel,
    sourceText: text,
    meta: aiMetadata(res, { promptKey: repurposePrompt.key, promptVersion: repurposePrompt.version }),
  };

  if (!week.length && !alternatives.length) {
    // Nothing worth a post: show the extraction in the page without persisting empty ideas.
    return { saved: false, sessionId: null, session: sessionView("unsaved", session, []) };
  }
  const saved = await saveRepurposeSession(ctx.userId, { session, week, alternatives });
  const rows = await db.contentIdea.findMany({
    where: { id: { in: saved.ideaIds }, userId: ctx.userId },
    select: { id: true, title: true, angle: true, category: true, hookFormulaId: true, status: true, notes: true },
  });
  const parsedRows = rows.map((row) => ({ ...row, notes: JSON.parse(row.notes ?? "{}") as RepurposeIdeaNotes }));
  return { saved: true, sessionId: saved.sessionId, session: sessionView(saved.sessionId, session, parsedRows) };
}

const ROLE_HINTS: Record<string, string> = {
  STRONGEST_CLAIM: "Argue the claim plainly; it is the strongest, most arguable point of the source.",
  STORY: "Tell it as a scene: a person, a moment, a cost. Use only details present in the source.",
  MECHANISM: "Explain how it works, step by step, for a reader who never saw the source.",
  NUMBER: "Build the post around the number, exactly as the source gives it.",
  MISTAKE: "Lead with what went wrong and what it cost, then what changed.",
  LINE: "Use the quotable line as the spine and earn it with the context around it.",
};

/** The material the Post Writer gets: the items this post is built on first, then the rest. */
export function buildSourceMaterial(session: RepurposeSessionData, notes: Pick<RepurposeIdeaNotes, "extractIds">): string {
  const primary = new Set(notes.extractIds);
  const all = Object.entries(session.extract).flatMap(([kind, items]) => items.map((item) => ({ kind, ...item })));
  const line = (item: (typeof all)[number]) => `- [${item.id} ${item.kind}] ${item.text}${item.quote ? ` | verbatim: "${item.quote}"` : ""}`;
  const head = [
    `SOURCE: "${session.source.title}" (${session.source.typeLabel}${session.source.ref ? `, ${session.source.ref}` : ""})`,
    session.source.ownership === "THIRD_PARTY"
      ? `OWNERSHIP: third-party work${session.source.author ? ` by ${session.source.author}` : ""}. Credit it by name; its stories, numbers and results are not the owner's.`
      : "OWNERSHIP: the owner's own content.",
    "PRIMARY MATERIAL FOR THIS POST (keep these facts, numbers and quotes exactly):",
    ...all.filter((i) => primary.has(i.id)).map(line),
    "OTHER ITEMS FROM THE SAME SOURCE (use only if they serve this post):",
    ...all.filter((i) => !primary.has(i.id)).map(line),
  ]
    .join("\n")
    .slice(0, 20_000);
  if (!session.sourceText) return head;
  const room = SOURCE_MAX_CHARS - head.length - 40;
  const body = session.sourceText.length > room ? `${session.sourceText.slice(0, Math.max(0, room))}\n[source truncated]` : session.sourceText;
  return `${head}\n\nFULL SOURCE TEXT:\n${body}`;
}

export function buildIdeaText(
  idea: { title: string; angle: string | null },
  notes: Pick<RepurposeIdeaNotes, "role" | "hookLine">,
  session: Pick<RepurposeSessionData, "source">,
): string {
  const parts = [
    `${idea.title}: ${idea.angle ?? ""}`.trim(),
    notes.hookLine ? `Hook direction (line 1 idea): ${notes.hookLine}` : "",
    ROLE_HINTS[notes.role] ?? "",
    "This post must stand completely on its own: the reader has not seen the source and never will. Do not write \"as I mentioned in my video/newsletter\" or summarise the whole source.",
    session.source.ownership === "THIRD_PARTY"
      ? `Credit ${session.source.author ?? "the original author"} by name as the source of these ideas; never present their stories, numbers or results as the owner's. Any link goes in the first comment.`
      : "",
  ].filter(Boolean);
  return parts.join("\n").slice(0, 3900);
}

/** "Draft this one": one planned post at a time through the Post Writer (li-post + li-human). */
export async function draftRepurposedPost(ctx: AgentContext, ideaId: string) {
  const { idea, notes, session } = await getRepurposeIdea(ctx.userId, ideaId);
  if (notes.postId) {
    const existing = await db.post.findFirst({ where: { id: notes.postId, userId: ctx.userId, deletedAt: null }, select: { id: true } });
    if (existing) throw new AppError("CONFLICT", "This angle is already drafted. Open the draft in AI Content Studio.");
  }
  // Optimistic claim so a double click cannot draft the same angle twice.
  const claimed = await db.contentIdea.updateMany({
    where: { id: idea.id, userId: ctx.userId, updatedAt: idea.updatedAt },
    data: { status: "DRAFTED" },
  });
  if (claimed.count !== 1) throw new AppError("CONFLICT", "This angle is already being drafted.");

  try {
    const res = await generatePostDraft(ctx, {
      idea: buildIdeaText(idea, notes, session),
      angle: (idea.angle ?? idea.title).slice(0, 600),
      hookFormulaId: idea.hookFormulaId,
      category: idea.category ?? undefined,
      length: notes.format === "SHORT_EDUCATIONAL" ? "SHORT" : "MEDIUM",
      language: session.source.language,
      targetAudience: session.source.audience ?? undefined,
      sourceMaterial: buildSourceMaterial(session, notes),
      save: true,
      title: idea.title,
      origin: "REPURPOSED",
      sourceType: session.source.type,
      sourceRef: (session.source.ref ?? session.source.title).slice(0, 2000),
    });
    const postId = res.post!.id;
    await markIdeaDrafted(ctx.userId, idea.id, postId);
    return { postId, title: res.post!.title, needsInput: res.draft.needsInput.length };
  } catch (error) {
    await db.contentIdea.update({ where: { id: idea.id }, data: { status: idea.status } }).catch(() => {});
    throw error;
  }
}
