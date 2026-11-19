import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ContentCategory, ContentLanguage, PostLength } from "@/generated/prisma/enums";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { detect, roundScore, type DetectorLanguage, type DetectorResult } from "@/lib/humanizer/detect";
import { humanize, type HumanizeReport } from "@/lib/humanizer/humanize";
import { diffSegments, type DiffSegment } from "@/lib/text/diff";
import { anglesPrompt, ideasPrompt, postWriterPrompt, type PostWriterInput } from "@/prompts/post-writer";
import { humanizerPrompt } from "@/prompts/humanizer";
import { postAuditPrompt } from "@/prompts/post-audit";
import { attachVersionAnalysis, createPost, createVersion } from "@/services/posts";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Content agent — orchestrates the original li-post five-stage loop:
 * Idea -> Draft -> Humanize -> Score -> (Approve happens in the Approval Center).
 */

export interface AgentContext {
  userId: string;
  automated?: boolean;
}

export interface HumanizeOutcome {
  text: string;
  report: HumanizeReport;
  artefactsRemoved: number;
  before: DetectorResult;
  after: DetectorResult;
}

export function toDetectorLanguage(language: ContentLanguage | string): DetectorLanguage {
  return language === "FR" || language === "AR" || language === "DARIJA" ? language : "EN";
}

/** Deterministic humanizer (port of humanize.py) + five-check panel before/after (port of detect.py). */
export function runDeterministicHumanizer(text: string, language: ContentLanguage | string): HumanizeOutcome {
  const lang = toDetectorLanguage(language);
  const result = humanize(text, { preserveBidiMarks: lang === "AR" || lang === "DARIJA" });
  return {
    text: result.text.replace(/\n$/, ""),
    report: result.report,
    artefactsRemoved: result.artefactsRemoved,
    before: detect(text, { language: lang }),
    after: detect(result.text, { language: lang }),
  };
}

/**
 * humanize.py deletes some stock phrases outright ("here's the thing", "what are your thoughts?").
 * If that empties the post's first line, the hook switcher (which replaces line 1) would edit the
 * wrong line, so the writer's hook is kept and flagged. A deleted closing line is the humanizer
 * working as intended; the owner gets a note to end with a specific question instead.
 */
export function guardHookAndClose(original: string, outcome: HumanizeOutcome, language: ContentLanguage | string) {
  const lines = original.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const notes: string[] = [];
  if (!lines.length) return { outcome, notes, closingRemoved: null as string | null };
  const lang = toDetectorLanguage(language);
  const vanishes = (line: string) => humanize(line, { preserveBidiMarks: lang === "AR" || lang === "DARIJA" }).text.trim() === "";
  let text = outcome.text;
  const first = lines[0];
  if (vanishes(first)) {
    text = [first, text.trim()].filter(Boolean).join("\n\n");
    notes.push(`Kept the opening line "${first}" although the humanizer removes it as a stock phrase. Pick a stronger hook from the alternatives.`);
  }
  const last = lines[lines.length - 1];
  const closingRemoved = lines.length > 1 && vanishes(last) ? last : null;
  if (closingRemoved) notes.push(`The humanizer removed the closing line "${closingRemoved}" (a stock phrase). End with one specific question instead.`);
  if (text === outcome.text) return { outcome, notes, closingRemoved };
  return { outcome: { ...outcome, text, after: detect(text, { language: lang }) }, notes, closingRemoved };
}

export function detectorSummary(d: DetectorResult) {
  return {
    humanScore: roundScore(d.humanScore),
    verdict: d.verdict,
    weakest: d.weakest,
    language: d.language,
    checks: d.checks.map((c) => ({ name: c.name, score: roundScore(c.score), detail: c.detail, applicable: c.applicable })),
    disclaimer: d.disclaimer,
  };
}

export interface GenerateDraftInput extends PostWriterInput {
  save: boolean;
  title?: string;
  calendarItemId?: string | null;
  origin?: "AI_GENERATED" | "WORKFLOW" | "REPURPOSED";
  sourceType?: string | null;
  sourceRef?: string | null;
}

export async function generatePostDraft(ctx: AgentContext, input: GenerateDraftInput) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  assertMaxLength("Idea", input.idea, 4000);
  if (input.sourceMaterial) assertMaxLength("Source material", input.sourceMaterial, 60_000);

  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(postWriterPrompt, input, { userId: ctx.userId, context });
  const draft = res.data;
  const guarded = guardHookAndClose(draft.content, runDeterministicHumanizer(draft.content, input.language), input.language);
  const humanized = guarded.outcome;
  if (guarded.notes.length) draft.notes = [...draft.notes, ...guarded.notes];
  // The stored CTA must match the text: drop it when the humanizer removed that exact closing line.
  if (guarded.closingRemoved && draft.cta.trim().toLowerCase() === guarded.closingRemoved.toLowerCase()) draft.cta = "";
  const meta = aiMetadata(res, { promptKey: postWriterPrompt.key, promptVersion: postWriterPrompt.version, effort: postWriterPrompt.effort });

  if (!input.save) return { draft, humanized, meta, post: null };

  const post = await createPost(ctx.userId, {
    title: input.title ?? draft.title,
    origin: input.origin ?? "AI_GENERATED",
    category: draft.category as ContentCategory,
    language: input.language as ContentLanguage,
    tone: draft.tone,
    length: input.length as PostLength,
    targetAudience: draft.targetAudience,
    content: humanized.text,
    hashtags: draft.hashtags,
    cta: draft.cta || null,
    hookAlternatives: draft.hooks as unknown as Prisma.InputJsonValue,
    selectedHookIndex: draft.recommendedHookIndex,
    source: "AI_GENERATION",
    changeNote: "Generated by Post Writer and humanized (li-post loop).",
    aiMetadata: {
      ...meta,
      needsInput: draft.needsInput,
      notes: draft.notes,
      firstCommentLink: draft.firstCommentLink,
      // Kept so the draft can be regenerated from the same brief.
      brief: { idea: input.idea, angle: input.angle ?? null, category: input.category ?? null, length: input.length, tone: input.tone ?? null, targetAudience: input.targetAudience ?? null, cta: input.cta ?? null },
    } as Prisma.InputJsonValue,
    humanizerReport: humanized.report as unknown as Prisma.InputJsonValue,
    detectorReport: { before: detectorSummary(humanized.before), after: detectorSummary(humanized.after) } as Prisma.InputJsonValue,
    humanScore: Math.round(humanized.after.humanScore),
    sourceType: input.sourceType ?? null,
    sourceRef: input.sourceRef ?? null,
  });

  if (input.calendarItemId) {
    await db.contentCalendarItem.updateMany({
      where: { id: input.calendarItemId, userId: ctx.userId, postId: null },
      data: { postId: post.id, status: "DRAFTED" },
    });
  }
  if (draft.needsInput.length) {
    // Surface missing facts instead of inventing them.
    await db.postVersion.update({ where: { id: post.currentVersionId }, data: { changeNote: `Needs your input: ${draft.needsInput.map((n) => n.placeholder).join(", ")}` } });
  }
  return { draft, humanized, meta, post };
}

export interface HumanizeProposal {
  original: string;
  proposed: string;
  segments: DiffSegment[];
  deterministic: { report: HumanizeReport; artefactsRemoved: number };
  aiChanges: Array<{ original: string; revised: string; reason: string }>;
  before: ReturnType<typeof detectorSummary>;
  after: ReturnType<typeof detectorSummary>;
  versionId: string;
}

/**
 * Builds a humanization PROPOSAL for the current version (nothing is saved).
 * The owner accepts or rejects individual changes, then `applyHumanized` saves a new version.
 */
export async function proposeHumanization(ctx: AgentContext, postId: string, opts: { aiRewrite: boolean }): Promise<HumanizeProposal> {
  await assertPolicyAllows(ctx.userId, "HUMANIZE_CONTENT", { automated: Boolean(ctx.automated) });
  const post = await db.post.findFirst({ where: { id: postId, userId: ctx.userId, deletedAt: null }, include: { currentVersion: true } });
  if (!post?.currentVersion) throw notFound("Post");
  const original = post.currentVersion.content;
  const first = runDeterministicHumanizer(original, post.language);
  let proposed = first.text;
  let aiChanges: HumanizeProposal["aiChanges"] = [];

  if (opts.aiRewrite && (first.report.structures.length > 0 || first.after.verdict !== "PASS")) {
    const context = await buildVoiceContext(ctx.userId);
    const res = await runPrompt(
      humanizerPrompt,
      {
        text: first.text,
        flags: first.report.structures.map((s) => ({ name: s.name, fix: s.fix })),
        weakestCheck: first.after.weakest,
        language: post.language,
      },
      { userId: ctx.userId, context },
    );
    // The AI output goes back through the deterministic pass (it may reintroduce dashes or curly quotes).
    const second = runDeterministicHumanizer(res.data.rewritten, post.language);
    proposed = second.text;
    aiChanges = res.data.changes;
  }

  const lang = toDetectorLanguage(post.language);
  return {
    original,
    proposed,
    segments: diffSegments(original, proposed),
    deterministic: { report: first.report, artefactsRemoved: first.artefactsRemoved },
    aiChanges,
    before: detectorSummary(detect(original, { language: lang })),
    after: detectorSummary(detect(proposed, { language: lang })),
    versionId: post.currentVersion.id,
  };
}

export async function applyHumanized(ctx: AgentContext, postId: string, input: { text: string; basedOnVersionId: string; acceptedChanges: number; totalChanges: number }) {
  const post = await db.post.findFirst({ where: { id: postId, userId: ctx.userId, deletedAt: null }, include: { currentVersion: true } });
  if (!post?.currentVersion) throw notFound("Post");
  if (post.currentVersion.id !== input.basedOnVersionId) {
    throw new AppError("CONFLICT", "The post changed while you were reviewing. Re-run the humanizer on the latest version.");
  }
  const lang = toDetectorLanguage(post.language);
  const result = detect(input.text, { language: lang });
  const { report } = humanize(input.text, { preserveBidiMarks: lang === "AR" || lang === "DARIJA" });
  return createVersion(ctx.userId, postId, {
    content: input.text,
    hashtags: post.currentVersion.hashtags,
    cta: post.currentVersion.cta,
    source: "HUMANIZER",
    changeNote: `Humanizer: accepted ${input.acceptedChanges}/${input.totalChanges} changes.`,
    humanizerReport: report as unknown as Prisma.InputJsonValue,
    detectorReport: { after: detectorSummary(result) } as Prisma.InputJsonValue,
    humanScore: Math.round(result.humanScore),
  });
}

/**
 * "Regenerate" from the Approval Center / editor: rewrite the post from its original brief as a NEW
 * version (any pending or granted approval of the old version is invalidated by createVersion).
 */
export async function regeneratePost(ctx: AgentContext, postId: string) {
  const post = await db.post.findFirst({
    where: { id: postId, userId: ctx.userId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: "asc" }, take: 1 }, currentVersion: true },
  });
  if (!post?.currentVersion) throw notFound("Post");
  const firstMeta = (post.versions[0]?.aiMetadata ?? post.currentVersion.aiMetadata ?? {}) as { brief?: Partial<PostWriterInput> };
  const brief = firstMeta.brief;
  const idea = brief?.idea ?? `Rewrite this post with a stronger hook, same facts:\n\n${post.currentVersion.content}`;
  const res = await generatePostDraft(ctx, {
    idea,
    angle: brief?.angle ?? undefined,
    category: brief?.category ?? post.category,
    length: (brief?.length as PostWriterInput["length"]) ?? post.length ?? "MEDIUM",
    tone: brief?.tone ?? post.tone ?? undefined,
    targetAudience: brief?.targetAudience ?? post.targetAudience ?? undefined,
    cta: brief?.cta ?? undefined,
    language: post.language,
    save: false,
  });
  return createVersion(ctx.userId, postId, {
    content: res.humanized.text,
    hashtags: res.draft.hashtags,
    cta: res.draft.cta || null,
    hookAlternatives: res.draft.hooks as unknown as Prisma.InputJsonValue,
    selectedHookIndex: res.draft.recommendedHookIndex,
    source: "AI_REGENERATION",
    changeNote: "Regenerated from the original brief.",
    aiMetadata: { ...res.meta, needsInput: res.draft.needsInput, notes: res.draft.notes } as Prisma.InputJsonValue,
    humanizerReport: res.humanized.report as unknown as Prisma.InputJsonValue,
    detectorReport: { before: detectorSummary(res.humanized.before), after: detectorSummary(res.humanized.after) } as Prisma.InputJsonValue,
    humanScore: Math.round(res.humanized.after.humanScore),
  });
}

/** Module 5 — audit the current version; the report is attached to that exact version. */
export async function auditPost(ctx: AgentContext, postId: string) {
  await assertPolicyAllows(ctx.userId, "AUDIT_CONTENT", { automated: Boolean(ctx.automated) });
  const post = await db.post.findFirst({ where: { id: postId, userId: ctx.userId, deletedAt: null }, include: { currentVersion: true } });
  if (!post?.currentVersion) throw notFound("Post");
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    postAuditPrompt,
    {
      text: post.currentVersion.content + (post.currentVersion.hashtags.length ? `\n\n${post.currentVersion.hashtags.map((h) => `#${h}`).join(" ")}` : ""),
      language: post.language,
      targetAudience: post.targetAudience,
      category: post.category,
    },
    { userId: ctx.userId, context },
  );
  const lang = toDetectorLanguage(post.language);
  const detector = detectorSummary(detect(post.currentVersion.content, { language: lang }));
  const auditReport = {
    ...res.data,
    detector,
    meta: aiMetadata(res, { promptKey: postAuditPrompt.key, promptVersion: postAuditPrompt.version }),
    disclaimer: "Writing-quality review only. It does not predict reach or virality and is not a LinkedIn algorithm score.",
  };
  await attachVersionAnalysis(ctx.userId, post.currentVersion.id, {
    auditReport: auditReport as unknown as Prisma.InputJsonValue,
    qualityScore: res.data.overallScore,
    humanScore: Math.round(detector.humanScore),
  });
  return auditReport;
}

export async function generateAngles(ctx: AgentContext, input: { idea: string; language: ContentLanguage; targetAudience?: string }) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  assertMaxLength("Idea", input.idea, 4000);
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(anglesPrompt, input, { userId: ctx.userId, context });
  return res.data.angles;
}

export async function generateIdeas(
  ctx: AgentContext,
  input: { count: number; themes: string[]; recentEvents?: string; language: ContentLanguage; save: boolean },
) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const recent = await db.contentIdea.findMany({
    where: { userId: ctx.userId, createdAt: { gte: new Date(Date.now() - 14 * 86_400_000) } },
    select: { theme: true },
    take: 50,
  });
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    ideasPrompt,
    {
      count: Math.min(Math.max(input.count, 1), 20),
      themes: input.themes,
      recentEvents: input.recentEvents,
      recentThemes: [...new Set(recent.map((r) => r.theme).filter((t): t is string => Boolean(t)))],
      language: input.language,
    },
    { userId: ctx.userId, context },
  );
  if (!input.save) return { ideas: res.data.ideas, saved: [] as string[] };
  const saved: string[] = [];
  for (const idea of res.data.ideas) {
    const row = await db.contentIdea.create({
      data: {
        userId: ctx.userId,
        title: idea.title,
        angle: idea.angle,
        theme: idea.theme,
        category: idea.category as ContentCategory,
        hookFormulaId: idea.hookFormulaId,
        source: ctx.automated ? "WORKFLOW" : "AI",
      },
    });
    saved.push(row.id);
  }
  return { ideas: res.data.ideas, saved };
}
