import "server-only";

import { runDeterministicHumanizer, type AgentContext } from "@/agents/content-agent";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { contentAuditPrompt, type ContentAuditOutput, type ContentAuditPromptInput } from "@/prompts/content-audit";
import { engagementAnalysisPrompt, threadFollowUpPrompt, type EngagementAnalysisOutput } from "@/prompts/engagement-analysis";
import { leadSummaryPrompt, type LeadSummaryInput, type LeadSummaryOutput } from "@/prompts/lead-summary";
import { LANGUAGES, type Language } from "@/prompts/shared";
import {
  buildAuditDataset,
  computeAudit,
  saveContentAuditReport,
  type AuditComputation,
  type AuditPostRow,
  type ContentAuditAi,
  type GroupStat,
} from "@/services/content-audit";
import {
  classifyThreadStage,
  getEngagementImport,
  readItems,
  reconcileAnalysis,
  saveEngagementAnalysis,
  saveThreadCheck,
  validateThreadInput,
  type EngagementAnalysis,
  type ThreadCheckAnalysis,
  type ThreadCheckInput,
} from "@/services/engagement-monitor";
import { getLead, saveLeadAiSummary } from "@/services/leads";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Insights agent — the AI side of Leads & CRM (lead summaries), the Engagement Monitor (ICP
 * analysis, thread follow-ups) and Analytics (li-audit content audit). Numbers are always computed
 * by services; prompts only interpret them. Nothing here contacts anyone.
 */

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

// =====================================================================
// Leads (Module 17)
// =====================================================================

export async function summarizeLead(ctx: AgentContext, leadId: string): Promise<LeadSummaryOutput> {
  await assertPolicyAllows(ctx.userId, "GENERATE_ANALYTICS", { automated: Boolean(ctx.automated) });
  const lead = await getLead(ctx.userId, leadId);
  assertMaxLength("Lead notes", lead.notes ?? "", 10_000);
  const input: LeadSummaryInput = {
    today: day(new Date())!,
    lead: {
      fullName: lead.fullName,
      jobTitle: lead.jobTitle,
      company: lead.company,
      industry: lead.industry,
      location: lead.location,
      linkedinUrl: lead.linkedinUrl,
      status: lead.status,
      source: lead.source,
      tags: lead.tags.map((t) => t.name),
      createdAt: day(lead.createdAt)!,
      lastInteractionAt: day(lead.lastInteractionAt),
      followUpAt: day(lead.followUpAt),
    },
    notes: lead.notes,
    replyDrafts: lead.replyDrafts.slice(0, 10).map((r) => ({
      date: day(r.createdAt)!,
      theirComment: r.commentText.slice(0, 1500),
      myReply: r.selectedText?.slice(0, 1000) ?? null,
      status: r.status,
      bucket: r.bucket,
    })),
    conversations: lead.conversations.slice(0, 10).map((c) => ({
      date: day(c.createdAt)!,
      bucket: c.bucket,
      summary: c.summary,
      excerpt: c.rawText.slice(0, 2000),
      status: c.status,
    })),
    messageDrafts: lead.messageDrafts.slice(0, 10).map((m) => ({ date: day(m.createdAt)!, reason: m.reason.slice(0, 300), goal: m.goal, status: m.status })),
  };
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(leadSummaryPrompt, input, { userId: ctx.userId, context });
  const { summary, ...details } = res.data;
  await saveLeadAiSummary(ctx.userId, leadId, {
    summary,
    details: { ...details, meta: aiMetadata(res, { promptKey: leadSummaryPrompt.key, promptVersion: leadSummaryPrompt.version }) },
    automated: ctx.automated,
  });
  return res.data;
}

// =====================================================================
// Engagement Monitor (Module 18)
// =====================================================================

/** The owner's ICP: an explicit override, else the voice profile's target audience (+ what they sell). */
export async function resolveIcp(userId: string, override?: string | null): Promise<string> {
  const custom = override?.trim();
  if (custom) {
    assertMaxLength("ICP", custom, 3000);
    return custom;
  }
  const [voice, profile] = await Promise.all([
    db.voiceProfile.findUnique({ where: { userId }, select: { targetAudience: true, whatISell: true, professionalBackground: true } }),
    db.userProfile.findUnique({ where: { userId }, select: { targetAudience: true } }),
  ]);
  const audience = voice?.targetAudience?.trim() || profile?.targetAudience?.trim();
  if (!audience) {
    throw new AppError("VALIDATION", "Describe your ICP first: set the target audience in your voice profile (Settings) or type it in the ICP field.");
  }
  return [
    `Target audience / ICP: ${audience}`,
    voice?.whatISell ? `What I sell: ${voice.whatISell}` : null,
    voice?.professionalBackground ? `My background: ${voice.professionalBackground}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export const ANALYSIS_BATCH_SIZE = 75;
export const MAX_ANALYSED_ENGAGERS = 300;

export async function analyzeEngagementImport(ctx: AgentContext, importId: string, opts: { icp?: string | null } = {}): Promise<EngagementAnalysis> {
  await assertPolicyAllows(ctx.userId, "GENERATE_ANALYTICS", { automated: Boolean(ctx.automated) });
  const row = await getEngagementImport(ctx.userId, importId);
  if (row.kind === "MY_COMMENTS") throw new AppError("VALIDATION", "Thread checks are not analysed for ICP fit.");
  const items = readItems(row.items);
  if (!items.engagers.length) throw new AppError("VALIDATION", "There is nobody to analyse in this import.");
  const icp = await resolveIcp(ctx.userId, opts.icp);
  const context = await buildVoiceContext(ctx.userId);

  const toAnalyse = items.engagers.slice(0, MAX_ANALYSED_ENGAGERS);
  const merged: EngagementAnalysisOutput = { icpUsed: "", engagers: [], commentThemes: [], summary: "", warnings: [] };
  const metas: Array<Record<string, unknown>> = [];
  for (let start = 0; start < toAnalyse.length; start += ANALYSIS_BATCH_SIZE) {
    const batch = toAnalyse.slice(start, start + ANALYSIS_BATCH_SIZE);
    const res = await runPrompt(
      engagementAnalysisPrompt,
      {
        icp,
        postText: row.postText,
        postUrl: row.postUrl,
        engagers: batch.map((e) => ({ index: e.index, type: e.type, name: e.name, headline: e.headline, comment: e.comment })),
      },
      { userId: ctx.userId, context },
    );
    merged.icpUsed ||= res.data.icpUsed;
    merged.summary = merged.summary ? merged.summary : res.data.summary;
    merged.engagers.push(...res.data.engagers);
    merged.warnings.push(...res.data.warnings);
    for (const theme of res.data.commentThemes) {
      const existing = merged.commentThemes.find((t) => t.theme.toLowerCase() === theme.theme.toLowerCase());
      if (existing) {
        existing.count += theme.count;
        existing.exampleIndexes.push(...theme.exampleIndexes);
      } else merged.commentThemes.push({ ...theme, exampleIndexes: [...theme.exampleIndexes] });
    }
    metas.push(aiMetadata(res, { promptKey: engagementAnalysisPrompt.key, promptVersion: engagementAnalysisPrompt.version }));
  }
  if (items.engagers.length > MAX_ANALYSED_ENGAGERS) {
    merged.warnings.push(`Only the first ${MAX_ANALYSED_ENGAGERS} of ${items.engagers.length} people were analysed.`);
  }
  if (metas.length > 1) merged.summary = `${merged.summary} (Analysed in ${metas.length} batches.)`;
  const analysis = reconcileAnalysis(items.engagers, merged);
  await saveEngagementAnalysis(ctx.userId, importId, analysis, { batches: metas }, { automated: ctx.automated });
  return analysis;
}

/**
 * Thread monitor: the stage and timing window are deterministic (linkedin-thread-monitor matrix).
 * Claude drafts reply options only when replying in the thread is still appropriate.
 */
export async function checkThread(ctx: AgentContext, input: ThreadCheckInput) {
  const thread = validateThreadInput(input);
  const stage = classifyThreadStage({
    commentedAt: thread.commentedAt,
    authorRepliedAt: thread.authorRepliedAt,
    hasAuthorReply: Boolean(thread.authorReply),
    myRepliesInThread: thread.myRepliesInThread,
    authorDeletedReply: thread.authorDeletedReply,
  });
  let draft: ThreadCheckAnalysis | null = null;
  let meta: Record<string, unknown> | null = null;
  if (stage.canReplyInThread && thread.authorReply) {
    await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
    const language: Language = (LANGUAGES as readonly string[]).includes(thread.language) ? (thread.language as Language) : "EN";
    const context = await buildVoiceContext(ctx.userId);
    const res = await runPrompt(
      threadFollowUpPrompt,
      {
        stage: stage.stage,
        respondWithin: stage.respondWithin,
        postAuthor: thread.postAuthor,
        postAuthorHeadline: thread.postAuthorHeadline,
        postText: thread.postText,
        myComment: thread.myComment,
        authorReply: thread.authorReply,
        language,
      },
      { userId: ctx.userId, context },
    );
    draft = {
      read: res.data.read,
      avoid: res.data.avoid,
      needsInput: res.data.needsInput,
      options: res.data.options.map((o) => {
        const humanized = runDeterministicHumanizer(o.text, language);
        return { text: humanized.text, approach: o.approach, humanScore: Math.round(humanized.after.humanScore) };
      }),
    };
    meta = aiMetadata(res, { promptKey: threadFollowUpPrompt.key, promptVersion: threadFollowUpPrompt.version });
  }
  const row = await saveThreadCheck(ctx.userId, thread, stage, draft, meta);
  return { id: row.id, stage, draft };
}

// =====================================================================
// Content audit (Module 19, li-audit)
// =====================================================================

const fmtPct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(2)}%`);
const fmtX = (v: number | null) => (v === null ? "—" : `${v.toFixed(2)}x`);
const fmtN = (v: number | null | undefined) => (v === null || v === undefined ? "—" : String(v));

export const MAX_AUDIT_TABLE_ROWS = 120;

export function buildAuditPromptInput(rows: AuditPostRow[], computation: AuditComputation, timezone: string): ContentAuditPromptInput {
  const byRef = new Map(rows.map((r) => [r.ref, r]));
  const priority = [...new Set([...computation.top, ...computation.bottom, ...computation.reachTop, ...computation.ranking])];
  const withAnyMetric = rows.filter((r) => r.engagementRate !== null || r.reachMultiple !== null || r.commentRatio !== null);
  const ordered = [...priority.map((ref) => byRef.get(ref)!).filter(Boolean), ...withAnyMetric.filter((r) => !priority.includes(r.ref))].slice(0, MAX_AUDIT_TABLE_ROWS);
  const header = "ref | published (weekday hour) | format | length | hook formula | theme | impressions | reactions | comments | reposts | followers | engagement rate | comment ratio | reach multiple | save/send rate | first line";
  const lines = ordered.map((r) =>
    [
      r.ref,
      r.publishedAt ? `${r.publishedAt.slice(0, 10)} (${r.weekday ?? "?"} ${r.hour ?? "?"}h)` : "—",
      r.format ?? "—",
      r.lengthChars ? `${r.lengthBucket} (${r.lengthChars} chars)` : "—",
      r.hookFormula ?? "—",
      r.theme ?? "—",
      fmtN(r.metrics?.impressions),
      fmtN(r.metrics?.reactions),
      fmtN(r.metrics?.comments),
      fmtN(r.metrics?.reposts),
      fmtN(r.metrics?.followerCount),
      fmtPct(r.engagementRate),
      fmtPct(r.commentRatio),
      fmtX(r.reachMultiple),
      fmtPct(r.saveSendRate),
      r.hook ? r.hook.slice(0, 140).replace(/\|/g, "/") : "(no text)",
    ].join(" | "),
  );
  const groupLines = (name: string, groups: GroupStat[]) =>
    groups.map((g) => `${name} | ${g.key} | n=${g.n} | mean ER ${fmtPct(g.meanEngagementRate)} | median ER ${fmtPct(g.medianEngagementRate)} | mean reach ${fmtX(g.meanReachMultiple)} | ${g.refs.slice(0, 12).join(" ")}`);
  const groupsTable = [
    "dimension | value | n | mean engagement rate | median engagement rate | mean reach multiple | refs",
    ...groupLines("hook formula", computation.groups.hookFormula),
    ...groupLines("format", computation.groups.format),
    ...groupLines("length", computation.groups.length),
    ...groupLines("theme", computation.groups.theme),
    ...groupLines("weekday (check LAST)", computation.groups.weekday),
    ...groupLines("time of day (check LAST)", computation.groups.hour),
  ].join("\n");
  return {
    confidence: computation.confidence,
    confidenceNote: computation.confidenceNote,
    rankable: computation.rankable,
    totalPosts: computation.totalPosts,
    timezone,
    overallMeanEngagementRate: computation.overallMeanEngagementRate,
    postsTable: [header, ...lines].join("\n"),
    top: computation.top,
    bottom: computation.bottom,
    reachTop: computation.reachTop,
    groupsTable,
  };
}

const LEVEL = { LOW: 1, MEDIUM: 2, HIGH: 3 } as const;

/** Keep the model honest: known refs only, never more confident than the data allows. */
export function sanitizeAuditOutput(out: ContentAuditOutput, computation: AuditComputation, knownRefs: Set<string>): ContentAuditAi {
  const cap: keyof typeof LEVEL = computation.confidence === "HIGH" ? "HIGH" : computation.confidence === "MEDIUM" ? "MEDIUM" : "LOW";
  return {
    headline: out.headline.slice(0, 500),
    findings: out.findings.map((f) => {
      const refs = [...new Set(f.refs.filter((r) => knownRefs.has(r)))];
      let confidence: keyof typeof LEVEL = LEVEL[f.confidence] > LEVEL[cap] ? cap : f.confidence;
      if (f.n < 3 || refs.length < 2) confidence = "LOW";
      return { claim: f.claim.slice(0, 600), evidence: f.evidence.slice(0, 800), dimension: f.dimension, refs, n: f.n, confidence };
    }),
    stop: out.stop?.slice(0, 300) || null,
    doMore: out.doMore?.slice(0, 300) || null,
    dayTime: out.dayTime.slice(0, 500),
    caveats: out.caveats.map((c) => c.slice(0, 300)).slice(0, 8),
    planHints: out.planHints.map((c) => c.slice(0, 300)),
  };
}

/**
 * li-audit: deterministic metrics + rankings, then Claude's findings (evidence, confidence,
 * STOP / DO MORE), saved as a CONTENT_AUDIT report. With too few posts no AI call is made and the
 * report says no conclusion can be drawn.
 */
export async function runContentAudit(ctx: AgentContext, opts: { from?: Date | null; to?: Date | null } = {}) {
  await assertPolicyAllows(ctx.userId, "GENERATE_ANALYTICS", { automated: Boolean(ctx.automated) });
  const dataset = await buildAuditDataset(ctx.userId, opts);
  if (!dataset.rows.length) {
    throw new AppError("VALIDATION", "There are no published or imported posts yet. Import your LinkedIn analytics export or add past posts first.");
  }
  const computation = computeAudit(dataset.rows);
  if (computation.confidence === "INSUFFICIENT") {
    return saveContentAuditReport(ctx.userId, { dataset, computation, ai: null, aiSkippedReason: computation.confidenceNote, meta: null, automated: ctx.automated });
  }
  const input = buildAuditPromptInput(dataset.rows, computation, dataset.timezone);
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(contentAuditPrompt, input, { userId: ctx.userId, context });
  const ai = sanitizeAuditOutput(res.data, computation, new Set(dataset.rows.map((r) => r.ref)));
  const meta = aiMetadata(res, { promptKey: contentAuditPrompt.key, promptVersion: contentAuditPrompt.version });
  return saveContentAuditReport(ctx.userId, { dataset, computation, ai, aiSkippedReason: null, meta, automated: ctx.automated });
}
