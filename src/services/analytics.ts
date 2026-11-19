import "server-only";

import type { Report } from "@/generated/prisma/client";
import type { ReportType } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { deriveMetrics, type AuditPostRow, type ContentAuditReportData } from "@/services/content-audit";
import { firstLine, toCsv } from "@/services/metrics-import";
import { assertPolicyAllows } from "@/services/policies";
import { computePeriodStats, generatePerformanceReport } from "@/services/reports";

/**
 * Analytics (Module 19): dashboards built ONLY from data that exists — app records (posts,
 * publishing attempts, workflows, AI usage) and metrics the owner imported. Missing metrics are null
 * and rendered as "—" (not available), never as zero. Days are UTC days.
 */

// =====================================================================
// Date ranges (pure)
// =====================================================================

export const RANGE_KEYS = ["today", "7d", "30d", "90d", "custom"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export interface DateRange {
  key: RangeKey;
  from: Date;
  /** Exclusive end. */
  to: Date;
  fromDay: string;
  toDay: string;
  days: number;
  label: string;
  error: string | null;
}

const DAY = 86_400_000;
const dayStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const iso = (d: Date) => d.toISOString().slice(0, 10);

function parseDay(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || iso(d) !== value ? null : d;
}

export function resolveRange(params: { range?: string | string[]; from?: string | string[]; to?: string | string[] }, now = new Date()): DateRange {
  const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const requested = pick(params.range);
  let key: RangeKey = (RANGE_KEYS as readonly string[]).includes(requested ?? "") ? (requested as RangeKey) : "30d";
  const tomorrow = new Date(dayStart(now).getTime() + DAY);
  let from: Date;
  let to = tomorrow;
  let error: string | null = null;

  if (key === "custom") {
    const f = parseDay(pick(params.from));
    const t = parseDay(pick(params.to));
    if (!f || !t) error = "Pick both a start and an end date.";
    else if (f > t) error = "The start date must be on or before the end date.";
    else if ((t.getTime() - f.getTime()) / DAY > 366) error = "Custom ranges are limited to 366 days.";
    if (error || !f || !t) {
      key = "30d";
    } else {
      from = f;
      to = new Date(t.getTime() + DAY);
      const days = Math.round((to.getTime() - from.getTime()) / DAY);
      return { key, from, to, fromDay: iso(from), toDay: iso(t), days, label: `${iso(from)} → ${iso(t)}`, error: null };
    }
  }
  const days = key === "today" ? 1 : key === "7d" ? 7 : key === "90d" ? 90 : 30;
  from = new Date(tomorrow.getTime() - days * DAY);
  const label = key === "today" ? "Today" : `Last ${days} days`;
  return { key, from, to, fromDay: iso(from), toDay: iso(new Date(to.getTime() - DAY)), days, label, error };
}

/** Day buckets up to ~3 months, weekly (Monday-based UTC) beyond. */
export function bucketKey(date: Date, granularity: "day" | "week"): string {
  const d = dayStart(date);
  if (granularity === "day") return iso(d);
  const weekday = (d.getUTCDay() + 6) % 7;
  return iso(new Date(d.getTime() - weekday * DAY));
}

export function bucketKeys(range: Pick<DateRange, "from" | "to">, granularity: "day" | "week"): string[] {
  const keys: string[] = [];
  for (let t = range.from.getTime(); t < range.to.getTime(); t += DAY) {
    const k = bucketKey(new Date(t), granularity);
    if (keys.at(-1) !== k) keys.push(k);
  }
  return keys;
}

/** Sum of the values that exist; null when none exist (never 0 for "no data"). */
export function sumAvailable(values: Array<number | null | undefined>): number | null {
  const present = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}

/**
 * Aggregate engagement rate over posts whose four inputs are all known:
 * Σ(reactions + comments + reposts) / Σ impressions. Null when no post qualifies.
 */
export function aggregateEngagementRate(rows: Array<{ impressions: number | null; reactions: number | null; comments: number | null; reposts: number | null }>): number | null {
  const complete = rows.filter((r) => r.impressions !== null && r.impressions > 0 && r.reactions !== null && r.comments !== null && r.reposts !== null);
  if (!complete.length) return null;
  const impressions = complete.reduce((a, r) => a + r.impressions!, 0);
  const interactions = complete.reduce((a, r) => a + r.reactions! + r.comments! + r.reposts!, 0);
  return impressions > 0 ? interactions / impressions : null;
}

// =====================================================================
// Dashboard
// =====================================================================

interface EngagementRow {
  key: string;
  kind: "APP_POST" | "IMPORTED";
  id: string;
  label: string;
  url: string | null;
  category: string | null;
  format: string | null;
  publishedAt: Date;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  followerCount: number | null;
  engagementRate: number | null;
  commentRatio: number | null;
  reachMultiple: number | null;
  hasMetrics: boolean;
}

const latestSnapshot = { orderBy: { capturedAt: "desc" as const }, take: 1 };

async function engagementRows(userId: string, range: DateRange): Promise<EngagementRow[]> {
  const window = { gte: range.from, lt: range.to };
  const [posts, imported] = await Promise.all([
    db.post.findMany({
      where: { userId, deletedAt: null, publishedAt: window },
      select: { id: true, title: true, category: true, format: true, publishedAt: true, linkedinPostUrl: true, metricSnapshots: latestSnapshot },
    }),
    db.importedPost.findMany({
      where: { userId, deletedAt: null, publishedAt: window },
      select: { id: true, text: true, theme: true, format: true, publishedAt: true, externalUrl: true, metrics: latestSnapshot },
    }),
  ]);
  const toRow = (base: Omit<EngagementRow, "impressions" | "reactions" | "comments" | "reposts" | "followerCount" | "engagementRate" | "commentRatio" | "reachMultiple" | "hasMetrics">, s: { impressions: number | null; reactions: number | null; comments: number | null; reposts: number | null; followerCount: number | null } | undefined): EngagementRow => {
    const m = s ? { impressions: s.impressions, reactions: s.reactions, comments: s.comments, reposts: s.reposts, followerCount: s.followerCount } : null;
    const derived = deriveMetrics(m);
    return {
      ...base,
      impressions: m?.impressions ?? null,
      reactions: m?.reactions ?? null,
      comments: m?.comments ?? null,
      reposts: m?.reposts ?? null,
      followerCount: m?.followerCount ?? null,
      engagementRate: derived.engagementRate,
      commentRatio: derived.commentRatio,
      reachMultiple: derived.reachMultiple,
      hasMetrics: Boolean(s),
    };
  };
  return [
    ...posts.map((p) =>
      toRow({ key: `post:${p.id}`, kind: "APP_POST", id: p.id, label: p.title, url: p.linkedinPostUrl, category: p.category, format: p.format, publishedAt: p.publishedAt! }, p.metricSnapshots[0]),
    ),
    ...imported.map((p) =>
      toRow(
        { key: `imported:${p.id}`, kind: "IMPORTED", id: p.id, label: firstLine(p.text) || p.externalUrl || "Imported post", url: p.externalUrl, category: p.theme, format: p.format, publishedAt: p.publishedAt! },
        p.metrics[0],
      ),
    ),
  ];
}

export async function getAnalyticsDashboard(userId: string, range: DateRange) {
  const window = { gte: range.from, lt: range.to };
  const [stats, draftsCreated, draftsOpen, categoriesCreated, aiByFeature, aiByStatus, createdDates, engagement, workflowRuns] = await Promise.all([
    computePeriodStats(userId, range.from, range.to),
    db.post.count({ where: { userId, deletedAt: null, status: "DRAFT", createdAt: window } }),
    db.post.count({ where: { userId, deletedAt: null, status: "DRAFT" } }),
    // Same population as computePeriodStats.postsCreated (archived posts were still created).
    db.post.groupBy({ by: ["category"], where: { userId, createdAt: window }, _count: true }),
    db.aIUsage.groupBy({
      by: ["feature"],
      where: { userId, createdAt: window },
      _count: true,
      _sum: { inputTokens: true, outputTokens: true, costUsd: true },
    }),
    db.aIUsage.groupBy({ by: ["status"], where: { userId, createdAt: window }, _count: true }),
    db.post.findMany({ where: { userId, createdAt: window }, select: { createdAt: true } }),
    engagementRows(userId, range),
    db.workflowExecution.findMany({
      where: { userId, createdAt: window },
      select: { status: true, startedAt: true, finishedAt: true, workflow: { select: { name: true } } },
    }),
  ]);

  const granularity: "day" | "week" = range.days > 92 ? "week" : "day";
  const keys = bucketKeys(range, granularity);
  const activity = keys.map((k) => ({ bucket: k, created: 0, published: 0 }));
  const activityIndex = new Map(activity.map((a) => [a.bucket, a]));
  for (const p of createdDates) {
    const a = activityIndex.get(bucketKey(p.createdAt, granularity));
    if (a) a.created += 1;
  }
  for (const p of stats.published) {
    if (!p.publishedAt) continue;
    const a = activityIndex.get(bucketKey(p.publishedAt, granularity));
    if (a) a.published += 1;
  }

  // Categories: created vs published in the period.
  const publishedByCategory = new Map<string, number>();
  for (const p of stats.published) publishedByCategory.set(p.category, (publishedByCategory.get(p.category) ?? 0) + 1);
  const categoryNames = new Set([...categoriesCreated.map((c) => c.category as string), ...publishedByCategory.keys()]);
  const categories = [...categoryNames]
    .map((category) => ({
      category,
      created: categoriesCreated.find((c) => c.category === category)?._count ?? 0,
      published: publishedByCategory.get(category) ?? 0,
    }))
    .sort((a, b) => b.created + b.published - (a.created + a.published));

  // AI usage by feature.
  const ai = aiByFeature
    .map((f) => ({
      feature: f.feature as string,
      calls: f._count,
      inputTokens: f._sum.inputTokens ?? 0,
      outputTokens: f._sum.outputTokens ?? 0,
      costUsd: Number(f._sum.costUsd ?? 0),
    }))
    .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
  const aiStatus = Object.fromEntries(aiByStatus.map((s) => [s.status, s._count])) as Record<string, number>;

  // Workflows.
  const finished = workflowRuns.filter((w) => w.status === "SUCCEEDED" || w.status === "FAILED" || w.status === "CANCELLED");
  const succeeded = workflowRuns.filter((w) => w.status === "SUCCEEDED").length;
  const durations = workflowRuns
    .filter((w) => w.startedAt && w.finishedAt)
    .map((w) => (w.finishedAt!.getTime() - w.startedAt!.getTime()) / 1000);
  const byWorkflow = new Map<string, { name: string; runs: number; succeeded: number; failed: number }>();
  for (const w of workflowRuns) {
    const entry = byWorkflow.get(w.workflow.name) ?? { name: w.workflow.name, runs: 0, succeeded: 0, failed: 0 };
    entry.runs += 1;
    if (w.status === "SUCCEEDED") entry.succeeded += 1;
    if (w.status === "FAILED") entry.failed += 1;
    byWorkflow.set(w.workflow.name, entry);
  }

  // Engagement (latest snapshot per post published in the period).
  const engagementGranularity: "day" | "week" = range.days > 31 ? "week" : "day";
  const engagementKeys = bucketKeys(range, engagementGranularity);
  const trend = engagementKeys.map((bucket) => {
    const rows = engagement.filter((r) => bucketKey(r.publishedAt, engagementGranularity) === bucket);
    const withMetrics = rows.filter((r) => r.hasMetrics);
    return {
      bucket,
      posts: rows.length,
      postsWithMetrics: withMetrics.length,
      impressions: sumAvailable(withMetrics.map((r) => r.impressions)),
      reactions: sumAvailable(withMetrics.map((r) => r.reactions)),
      comments: sumAvailable(withMetrics.map((r) => r.comments)),
      reposts: sumAvailable(withMetrics.map((r) => r.reposts)),
      engagementRate: aggregateEngagementRate(withMetrics),
    };
  });
  const withMetrics = engagement.filter((r) => r.hasMetrics);
  const best = engagement
    .filter((r) => r.engagementRate !== null)
    .sort((a, b) => b.engagementRate! - a.engagementRate! || (b.reachMultiple ?? -1) - (a.reachMultiple ?? -1))
    .slice(0, 5)
    .map((r) => ({ ...r, publishedAt: r.publishedAt.toISOString() }));

  return {
    range: { key: range.key, from: range.from.toISOString(), to: range.to.toISOString(), fromDay: range.fromDay, toDay: range.toDay, label: range.label, days: range.days },
    posts: { created: stats.postsCreated, published: stats.postsPublished, draftsCreated, draftsOpen },
    publishing: {
      successRate: stats.publishingSuccessRate,
      failures: stats.publishingFailures,
    },
    approvals: stats.approvals as Record<string, number>,
    ai: {
      calls: stats.ai.calls,
      costUsd: stats.ai.costUsd,
      inputTokens: stats.ai.inputTokens,
      outputTokens: stats.ai.outputTokens,
      byFeature: ai,
      byStatus: aiStatus,
    },
    workflows: {
      byStatus: stats.workflowExecutions as Record<string, number>,
      total: workflowRuns.length,
      successRate: finished.length ? Math.round((succeeded / finished.length) * 1000) / 10 : null,
      medianDurationSeconds: durations.length ? [...durations].sort((a, b) => a - b)[Math.floor(durations.length / 2)] : null,
      byWorkflow: [...byWorkflow.values()].sort((a, b) => b.runs - a.runs).slice(0, 10),
    },
    categories,
    activity: { granularity, series: activity },
    engagement: {
      granularity: engagementGranularity,
      trend,
      postsPublished: engagement.length,
      postsWithMetrics: withMetrics.length,
      totals: {
        impressions: sumAvailable(withMetrics.map((r) => r.impressions)),
        reactions: sumAvailable(withMetrics.map((r) => r.reactions)),
        comments: sumAvailable(withMetrics.map((r) => r.comments)),
        reposts: sumAvailable(withMetrics.map((r) => r.reposts)),
        engagementRate: aggregateEngagementRate(withMetrics),
      },
      best,
    },
    metricsNote: stats.metricsNote,
  };
}

export type AnalyticsDashboard = Awaited<ReturnType<typeof getAnalyticsDashboard>>;

// =====================================================================
// Reports
// =====================================================================

export async function listReports(userId: string, opts: { type?: ReportType; take?: number } = {}) {
  return db.report.findMany({
    where: { userId, ...(opts.type ? { type: opts.type } : {}) },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 50,
    select: { id: true, type: true, title: true, periodStart: true, periodEnd: true, summary: true, createdAt: true, workflowExecutionId: true },
  });
}

export async function getReport(userId: string, reportId: string) {
  const report = await db.report.findFirst({ where: { id: reportId, userId } });
  if (!report) throw notFound("Report");
  return report;
}

/** Manual "generate now" for weekly / monthly performance reports (same builder the workflows use). */
export async function generateReportNow(userId: string, periodDays: 7 | 30) {
  await assertPolicyAllows(userId, "GENERATE_ANALYTICS", { automated: false });
  if (periodDays !== 7 && periodDays !== 30) throw new AppError("VALIDATION", "Choose a weekly (7 days) or monthly (30 days) report.");
  return generatePerformanceReport(userId, periodDays);
}

const pct = (v: number | null | undefined, digits = 2) => (typeof v === "number" ? Math.round(v * 100 * 10 ** digits) / 10 ** digits : null);
const round = (v: number | null | undefined, digits = 2) => (typeof v === "number" ? Math.round(v * 10 ** digits) / 10 ** digits : null);

/** Flatten nested JSON into [path, value] rows (arrays of objects become indexed paths). */
export function flattenForCsv(value: unknown, prefix = ""): Array<[string, unknown]> {
  if (value === null || value === undefined || typeof value !== "object" || value instanceof Date) return [[prefix || "value", value ?? null]];
  const entries: Array<[string, unknown]> = [];
  if (Array.isArray(value)) {
    if (!value.length) return [[prefix, ""]];
    value.forEach((v, i) => entries.push(...flattenForCsv(v, `${prefix}[${i + 1}]`)));
    return entries;
  }
  const obj = value as Record<string, unknown>;
  if (!Object.keys(obj).length) return [[prefix, ""]];
  for (const [k, v] of Object.entries(obj)) entries.push(...flattenForCsv(v, prefix ? `${prefix}.${k}` : k));
  return entries;
}

function auditPostCsvRow(p: AuditPostRow, rank: number | null) {
  const m = p.metrics;
  return [
    rank,
    p.ref,
    p.label,
    p.publishedAt ? p.publishedAt.slice(0, 10) : null,
    p.kind === "APP_POST" ? "App post" : "Imported",
    p.format,
    p.hookFormula,
    p.theme,
    p.lengthChars,
    m?.impressions ?? null,
    m?.membersReached ?? null,
    m?.reactions ?? null,
    m?.comments ?? null,
    m?.reposts ?? null,
    m?.saves ?? null,
    m?.sends ?? null,
    m?.followerCount ?? null,
    pct(p.engagementRate),
    pct(p.commentRatio),
    round(p.reachMultiple),
    pct(p.saveSendRate),
    p.url,
  ];
}

export function reportToCsv(report: Pick<Report, "title" | "type" | "periodStart" | "periodEnd" | "summary" | "createdAt" | "data">): string {
  const rows: unknown[][] = [
    ["Report", report.title],
    ["Type", report.type],
    ["Period start", report.periodStart?.toISOString() ?? null],
    ["Period end", report.periodEnd?.toISOString() ?? null],
    ["Generated", report.createdAt.toISOString()],
    ["Summary", report.summary],
    ["Note", "Empty metric cells mean not available from an authorized source (never zero)."],
    [],
  ];
  if (report.type === "CONTENT_AUDIT") {
    const data = report.data as unknown as ContentAuditReportData;
    const rankOf = new Map((data.computation?.ranking ?? []).map((ref, i) => [ref, i + 1]));
    const posts = [...(data.posts ?? [])].sort((a, b) => (rankOf.get(a.ref) ?? 1e9) - (rankOf.get(b.ref) ?? 1e9));
    rows.push(["Confidence", data.computation?.confidence, data.computation?.confidenceNote]);
    rows.push([]);
    rows.push([
      "Rank",
      "Ref",
      "Post",
      "Published",
      "Source",
      "Format",
      "Hook formula",
      "Theme",
      "Length (chars)",
      "Impressions",
      "Members reached",
      "Reactions",
      "Comments",
      "Reposts",
      "Saves",
      "Sends",
      "Followers",
      "Engagement rate (%)",
      "Comment ratio (%)",
      "Reach multiple (x)",
      "Save/send rate (%)",
      "URL",
    ]);
    for (const p of posts) rows.push(auditPostCsvRow(p, rankOf.get(p.ref) ?? null));
    if (data.ai) {
      rows.push([]);
      rows.push(["Finding", "Evidence", "Dimension", "Confidence", "Posts"]);
      for (const f of data.ai.findings) rows.push([f.claim, f.evidence, f.dimension, f.confidence, f.refs.join(" ")]);
      rows.push([]);
      rows.push(["STOP", data.ai.stop]);
      rows.push(["DO MORE", data.ai.doMore]);
      rows.push(["Day/time", data.ai.dayTime]);
      for (const c of data.ai.caveats) rows.push(["Caveat", c]);
    } else if (data.aiSkippedReason) {
      rows.push([]);
      rows.push(["Findings", data.aiSkippedReason]);
    }
    return toCsv(rows);
  }
  rows.push(["Metric", "Value"]);
  for (const [path, value] of flattenForCsv(report.data)) rows.push([path, value]);
  return toCsv(rows);
}

export function reportToJson(report: Pick<Report, "id" | "title" | "type" | "periodStart" | "periodEnd" | "summary" | "createdAt" | "data">): string {
  return JSON.stringify(
    {
      id: report.id,
      title: report.title,
      type: report.type,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
      generatedAt: report.createdAt,
      summary: report.summary,
      note: "null metric values mean not available from an authorized source (never zero).",
      data: report.data,
    },
    null,
    2,
  );
}

export async function recordReportExport(userId: string, reportId: string, format: "csv" | "json") {
  await audit({ userId, action: "report.exported", entityType: "Report", entityId: reportId, metadata: { format } });
}
