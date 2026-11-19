import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { hookLabel } from "@/lib/skills-data/hooks";
import { getZonedParts, isValidTimeZone } from "@/lib/time";
import { firstLine } from "@/services/metrics-import";

/**
 * Content audit (li-audit, linkedin-agent-skill). Every number here is computed deterministically
 * in code from imported metrics; Claude only interprets the table it is given.
 *
 *   Engagement rate = (reactions + comments + reposts) / impressions
 *   Comment ratio   = comments / reactions
 *   Reach multiple  = impressions / follower count
 *   Save/send rate  = (saves + sends) / impressions   ("if available")
 *
 * A metric is null — "not available", never zero — when any input is missing or the divisor is 0.
 * Posts are ranked by engagement rate and reach multiple, never by raw impressions.
 */

export interface MetricInputs {
  impressions: number | null;
  membersReached?: number | null;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  saves?: number | null;
  sends?: number | null;
  followerCount: number | null;
}

const known = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

export function engagementRate(m: MetricInputs): number | null {
  if (!known(m.impressions) || !known(m.reactions) || !known(m.comments) || !known(m.reposts)) return null;
  if (m.impressions <= 0) return null;
  return (m.reactions + m.comments + m.reposts) / m.impressions;
}

export function commentRatio(m: Pick<MetricInputs, "comments" | "reactions">): number | null {
  if (!known(m.comments) || !known(m.reactions) || m.reactions <= 0) return null;
  return m.comments / m.reactions;
}

export function reachMultiple(m: Pick<MetricInputs, "impressions" | "followerCount">): number | null {
  if (!known(m.impressions) || !known(m.followerCount) || m.followerCount <= 0) return null;
  return m.impressions / m.followerCount;
}

export function saveSendRate(m: Pick<MetricInputs, "impressions" | "saves" | "sends">): number | null {
  if (!known(m.impressions) || !known(m.saves) || !known(m.sends) || m.impressions <= 0) return null;
  return (m.saves + m.sends) / m.impressions;
}

export interface DerivedMetrics {
  engagementRate: number | null;
  commentRatio: number | null;
  reachMultiple: number | null;
  saveSendRate: number | null;
}

export function deriveMetrics(m: MetricInputs | null): DerivedMetrics {
  if (!m) return { engagementRate: null, commentRatio: null, reachMultiple: null, saveSendRate: null };
  return { engagementRate: engagementRate(m), commentRatio: commentRatio(m), reachMultiple: reachMultiple(m), saveSendRate: saveSendRate(m) };
}

export const METRIC_DEFINITIONS = [
  { key: "engagementRate", label: "Engagement rate", formula: "(reactions + comments + reposts) / impressions", meaning: "whether the post earned its reach" },
  { key: "commentRatio", label: "Comment ratio", formula: "comments / reactions", meaning: "whether it started something or just got a nod" },
  { key: "reachMultiple", label: "Reach multiple", formula: "impressions / follower count", meaning: "whether it travelled past the existing audience" },
  { key: "saveSendRate", label: "Save/send rate", formula: "(saves + sends) / impressions", meaning: "the strongest single predictor of future reach (if available)" },
] as const;

// =====================================================================
// Ranking, confidence, patterns (pure)
// =====================================================================

export type AuditConfidence = "INSUFFICIENT" | "LOW" | "MEDIUM" | "HIGH";

/** Below this many posts with a computable engagement rate no pattern is claimed (li-audit: "with 6 you cannot"). */
export const MIN_POSTS_FOR_PATTERNS = 10;

export function auditConfidence(rankable: number): AuditConfidence {
  if (rankable < MIN_POSTS_FOR_PATTERNS) return "INSUFFICIENT";
  if (rankable < 20) return "LOW";
  if (rankable < 30) return "MEDIUM";
  return "HIGH";
}

export function confidenceNote(confidence: AuditConfidence, rankable: number): string {
  switch (confidence) {
    case "INSUFFICIENT":
      return `Only ${rankable} post${rankable === 1 ? " has" : "s have"} the impressions, reactions, comments and reposts needed for an engagement rate. With so few posts no conclusion can be drawn — import more (about 30 is enough to see a pattern).`;
    case "LOW":
      return `${rankable} posts with complete metrics: treat any pattern as a hypothesis to test, not a conclusion.`;
    case "MEDIUM":
      return `${rankable} posts with complete metrics: patterns are suggestive; check them against the next few weeks.`;
    default:
      return `${rankable} posts with complete metrics: enough to see a pattern (li-audit works from ~30 posts).`;
  }
}

export interface Rankable extends DerivedMetrics {
  ref: string;
}

function compareByEngagement(a: Rankable, b: Rankable) {
  return (b.engagementRate! - a.engagementRate!) || ((b.reachMultiple ?? -1) - (a.reachMultiple ?? -1)) || a.ref.localeCompare(b.ref);
}

/**
 * Rank by engagement rate (tie-break: reach multiple). Top and bottom never overlap: with fewer
 * than 10 rankable posts they split the list in half.
 */
export function rankPosts<T extends Rankable>(rows: T[]) {
  const ranked = rows.filter((r) => r.engagementRate !== null).sort(compareByEngagement);
  const n = ranked.length;
  const topCount = Math.min(5, Math.ceil(n / 2));
  const bottomCount = Math.min(5, n - topCount);
  const byReach = rows.filter((r) => r.reachMultiple !== null).sort((a, b) => b.reachMultiple! - a.reachMultiple! || a.ref.localeCompare(b.ref));
  const rn = byReach.length;
  const reachTopCount = Math.min(5, Math.ceil(rn / 2));
  const reachBottomCount = Math.min(5, rn - reachTopCount);
  return {
    ranked,
    top: ranked.slice(0, topCount),
    /** Worst first. */
    bottom: bottomCount ? ranked.slice(n - bottomCount).reverse() : [],
    reachTop: byReach.slice(0, reachTopCount),
    reachBottom: reachBottomCount ? byReach.slice(rn - reachBottomCount).reverse() : [],
  };
}

function formulaLabel(id: number | null): string | null {
  if (!id) return null;
  const label = hookLabel(id);
  return label === "—" ? `#${id}` : label;
}

export type LengthBucket = "SHORT" | "MEDIUM" | "LONG" | "UNKNOWN";

/** Character buckets aligned with the li-post length guide (short ≤ ~700, long > 1,300). */
export function lengthBucket(chars: number | null): LengthBucket {
  if (!chars) return "UNKNOWN";
  if (chars < 700) return "SHORT";
  if (chars <= 1300) return "MEDIUM";
  return "LONG";
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export interface GroupStat {
  key: string;
  n: number;
  meanEngagementRate: number | null;
  medianEngagementRate: number | null;
  meanReachMultiple: number | null;
  refs: string[];
}

export function groupStats<T extends Rankable>(rows: T[], keyOf: (row: T) => string | null): GroupStat[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (row.engagementRate === null) continue;
    const key = keyOf(row) ?? "Unknown";
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.entries()]
    .map(([key, items]) => ({
      key,
      n: items.length,
      meanEngagementRate: mean(items.map((i) => i.engagementRate!)),
      medianEngagementRate: median(items.map((i) => i.engagementRate!)),
      meanReachMultiple: mean(items.map((i) => i.reachMultiple).filter(known)),
      refs: items.map((i) => i.ref),
    }))
    .sort((a, b) => (b.meanEngagementRate ?? 0) - (a.meanEngagementRate ?? 0) || b.n - a.n);
}

// =====================================================================
// Dataset (database)
// =====================================================================

export interface AuditPostRow extends Rankable {
  kind: "APP_POST" | "IMPORTED";
  id: string;
  label: string;
  hook: string;
  url: string | null;
  publishedAt: string | null;
  weekday: string | null;
  hour: number | null;
  format: string | null;
  lengthChars: number | null;
  lengthBucket: LengthBucket;
  hookFormulaId: number | null;
  hookFormula: string | null;
  theme: string | null;
  metrics: (MetricInputs & { capturedAt: string; source: string }) | null;
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function selectedHookFormula(hookAlternatives: unknown, selectedIndex: number | null): number | null {
  if (!Array.isArray(hookAlternatives) || selectedIndex === null || selectedIndex === undefined) return null;
  const hook = hookAlternatives[selectedIndex] as { formulaId?: unknown } | undefined;
  return typeof hook?.formulaId === "number" ? hook.formulaId : null;
}

function snapshotMetrics(s: {
  impressions: number | null;
  membersReached: number | null;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  saves: number | null;
  sends: number | null;
  followerCount: number | null;
  capturedAt: Date;
  source: string;
}) {
  return {
    impressions: s.impressions,
    membersReached: s.membersReached,
    reactions: s.reactions,
    comments: s.comments,
    reposts: s.reposts,
    saves: s.saves,
    sends: s.sends,
    followerCount: s.followerCount,
    capturedAt: s.capturedAt.toISOString(),
    source: s.source,
  };
}

export interface AuditDataset {
  timezone: string;
  rows: AuditPostRow[];
  from: string | null;
  to: string | null;
}

const latest = { orderBy: { capturedAt: "desc" as const }, take: 1 };

/** Published app posts + imported posts, each with its latest metric snapshot. */
export async function buildAuditDataset(userId: string, opts: { from?: Date | null; to?: Date | null } = {}): Promise<AuditDataset> {
  const settings = await db.userSettings.findUnique({ where: { userId }, select: { timezone: true } });
  const timezone = settings?.timezone && isValidTimeZone(settings.timezone) ? settings.timezone : "UTC";
  const range = opts.from || opts.to ? { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lt: opts.to } : {}) } : undefined;

  const [posts, imported] = await Promise.all([
    db.post.findMany({
      where: { userId, deletedAt: null, publishedAt: range ?? { not: null } },
      orderBy: { publishedAt: "desc" },
      take: 500,
      select: {
        id: true,
        title: true,
        format: true,
        category: true,
        publishedAt: true,
        linkedinPostUrl: true,
        currentVersion: { select: { content: true, hookAlternatives: true, selectedHookIndex: true } },
        metricSnapshots: latest,
      },
    }),
    db.importedPost.findMany({
      where: { userId, deletedAt: null, ...(range ? { publishedAt: range } : {}) },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 1000,
      include: { metrics: latest },
    }),
  ]);

  const rows: AuditPostRow[] = [];
  const timeParts = (d: Date | null) => {
    if (!d) return { weekday: null, hour: null };
    const p = getZonedParts(d, timezone);
    return { weekday: WEEKDAY_NAMES[p.weekday], hour: p.hour };
  };

  for (const p of posts) {
    const text = p.currentVersion?.content ?? "";
    const snap = p.metricSnapshots[0];
    const metrics = snap ? snapshotMetrics(snap) : null;
    const hookFormulaId = selectedHookFormula(p.currentVersion?.hookAlternatives, p.currentVersion?.selectedHookIndex ?? null);
    rows.push({
      ref: "",
      kind: "APP_POST",
      id: p.id,
      label: p.title,
      hook: firstLine(text, 160),
      url: p.linkedinPostUrl,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      ...timeParts(p.publishedAt),
      format: p.format,
      lengthChars: text.length || null,
      lengthBucket: lengthBucket(text.length || null),
      hookFormulaId,
      hookFormula: formulaLabel(hookFormulaId),
      theme: p.category,
      metrics,
      ...deriveMetrics(metrics),
    });
  }
  for (const p of imported) {
    const snap = p.metrics[0];
    const metrics = snap ? snapshotMetrics(snap) : null;
    rows.push({
      ref: "",
      kind: "IMPORTED",
      id: p.id,
      label: firstLine(p.text) || p.externalUrl || "Imported post",
      hook: firstLine(p.text, 160),
      url: p.externalUrl,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      ...timeParts(p.publishedAt),
      format: p.format,
      lengthChars: p.text.length || null,
      lengthBucket: lengthBucket(p.text.length || null),
      hookFormulaId: p.hookFormulaId,
      hookFormula: formulaLabel(p.hookFormulaId),
      theme: p.theme,
      metrics,
      ...deriveMetrics(metrics),
    });
  }
  rows.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  rows.forEach((r, i) => (r.ref = `P${i + 1}`));
  const dates = rows.map((r) => r.publishedAt).filter((d): d is string => Boolean(d)).sort();
  return { timezone, rows, from: dates[0] ?? null, to: dates.at(-1) ?? null };
}

export interface AuditComputation {
  totalPosts: number;
  postsWithMetrics: number;
  rankable: number;
  confidence: AuditConfidence;
  confidenceNote: string;
  ranking: string[];
  top: string[];
  bottom: string[];
  reachTop: string[];
  reachBottom: string[];
  overallMeanEngagementRate: number | null;
  groups: {
    hookFormula: GroupStat[];
    format: GroupStat[];
    length: GroupStat[];
    theme: GroupStat[];
    weekday: GroupStat[];
    hour: GroupStat[];
  };
}

function hourBucket(hour: number | null): string | null {
  if (hour === null) return null;
  if (hour >= 5 && hour < 11) return "Morning (05-11)";
  if (hour >= 11 && hour < 14) return "Midday (11-14)";
  if (hour >= 14 && hour < 18) return "Afternoon (14-18)";
  if (hour >= 18 && hour < 23) return "Evening (18-23)";
  return "Night (23-05)";
}

/** Everything deterministic about the audit: rankings, group means, confidence. */
export function computeAudit(rows: AuditPostRow[]): AuditComputation {
  const { ranked, top, bottom, reachTop, reachBottom } = rankPosts(rows);
  const rankable = ranked.length;
  const confidence = auditConfidence(rankable);
  return {
    totalPosts: rows.length,
    postsWithMetrics: rows.filter((r) => r.metrics).length,
    rankable,
    confidence,
    confidenceNote: confidenceNote(confidence, rankable),
    ranking: ranked.map((r) => r.ref),
    top: top.map((r) => r.ref),
    bottom: bottom.map((r) => r.ref),
    reachTop: reachTop.map((r) => r.ref),
    reachBottom: reachBottom.map((r) => r.ref),
    overallMeanEngagementRate: mean(ranked.map((r) => r.engagementRate!)),
    groups: {
      hookFormula: groupStats(rows, (r) => r.hookFormula),
      format: groupStats(rows, (r) => r.format),
      length: groupStats(rows, (r) => (r.lengthBucket === "UNKNOWN" ? null : r.lengthBucket)),
      theme: groupStats(rows, (r) => r.theme),
      weekday: groupStats(rows, (r) => r.weekday),
      hour: groupStats(rows, (r) => hourBucket(r.hour)),
    },
  };
}

// =====================================================================
// Report storage
// =====================================================================

export interface ContentAuditAiFinding {
  claim: string;
  evidence: string;
  dimension: string;
  refs: string[];
  n: number;
  confidence: "LOW" | "MEDIUM" | "HIGH";
}

export interface ContentAuditAi {
  headline: string;
  findings: ContentAuditAiFinding[];
  stop: string | null;
  doMore: string | null;
  dayTime: string;
  caveats: string[];
  planHints: string[];
}

export interface ContentAuditReportData {
  kind: "CONTENT_AUDIT";
  version: 1;
  generatedAt: string;
  timezone: string;
  definitions: typeof METRIC_DEFINITIONS;
  dataset: { totalPosts: number; postsWithMetrics: number; rankable: number; from: string | null; to: string | null };
  computation: AuditComputation;
  posts: AuditPostRow[];
  ai: ContentAuditAi | null;
  aiSkippedReason: string | null;
  meta: Record<string, unknown> | null;
  metricsNote: string;
}

export const METRICS_SOURCE_NOTE =
  "Metrics come only from data you imported (manual entry or your LinkedIn analytics export). LinkedIn member post analytics require r_member_postAnalytics, which this app is not authorized for.";

export async function saveContentAuditReport(
  userId: string,
  input: { dataset: AuditDataset; computation: AuditComputation; ai: ContentAuditAi | null; aiSkippedReason: string | null; meta: Record<string, unknown> | null; automated?: boolean },
) {
  const { dataset, computation, ai } = input;
  const data: ContentAuditReportData = {
    kind: "CONTENT_AUDIT",
    version: 1,
    generatedAt: new Date().toISOString(),
    timezone: dataset.timezone,
    definitions: METRIC_DEFINITIONS,
    dataset: { totalPosts: computation.totalPosts, postsWithMetrics: computation.postsWithMetrics, rankable: computation.rankable, from: dataset.from, to: dataset.to },
    computation,
    posts: dataset.rows,
    ai,
    aiSkippedReason: input.aiSkippedReason,
    meta: input.meta,
    metricsNote: METRICS_SOURCE_NOTE,
  };
  const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "?");
  const summary = ai
    ? [ai.headline, ai.stop ? `STOP: ${ai.stop}` : null, ai.doMore ? `DO MORE: ${ai.doMore}` : null, `Confidence: ${computation.confidence.toLowerCase()} (n=${computation.rankable}).`]
        .filter(Boolean)
        .join(" ")
    : (input.aiSkippedReason ?? computation.confidenceNote);
  const report = await db.report.create({
    data: {
      userId,
      type: "CONTENT_AUDIT",
      title: `Content audit · ${computation.totalPosts} post${computation.totalPosts === 1 ? "" : "s"} · ${day(dataset.from)} → ${day(dataset.to)}`,
      periodStart: dataset.from ? new Date(dataset.from) : null,
      periodEnd: dataset.to ? new Date(dataset.to) : null,
      data: data as unknown as Prisma.InputJsonValue,
      summary: summary.slice(0, 2000),
    },
  });
  await audit({
    userId,
    actorType: input.automated ? "WORKFLOW" : "USER",
    action: "report.content_audit_generated",
    entityType: "Report",
    entityId: report.id,
    metadata: { posts: computation.totalPosts, rankable: computation.rankable, confidence: computation.confidence, ai: Boolean(ai) },
  });
  return report;
}

export async function getLatestContentAudit(userId: string) {
  return db.report.findFirst({ where: { userId, type: "CONTENT_AUDIT" }, orderBy: { createdAt: "desc" } });
}

export async function getContentAuditReport(userId: string, reportId: string) {
  const report = await db.report.findFirst({ where: { id: reportId, userId, type: "CONTENT_AUDIT" } });
  if (!report) throw notFound("Report");
  return report;
}
