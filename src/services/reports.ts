import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

/**
 * Reports built ONLY from data that exists: app records (posts, approvals, publishing attempts,
 * workflows, AI usage) and metrics the owner imported. Missing metrics are null ("not available"),
 * never zero. LinkedIn post analytics need r_member_postAnalytics, which this app does not have.
 */

export interface MetricTotals {
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  postsWithMetrics: number;
}

function sumNullable(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null && v !== undefined);
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}

export async function computePeriodStats(userId: string, from: Date, to: Date) {
  const [created, published, failedAttempts, succeededAttempts, approvals, executions, usage, snapshots] = await Promise.all([
    db.post.count({ where: { userId, createdAt: { gte: from, lt: to } } }),
    db.post.findMany({
      where: { userId, publishedAt: { gte: from, lt: to } },
      select: { id: true, title: true, category: true, publishedAt: true, linkedinPostUrl: true },
    }),
    db.publishingAttempt.count({ where: { userId, startedAt: { gte: from, lt: to }, status: { in: ["FAILED", "UNKNOWN"] } } }),
    db.publishingAttempt.count({ where: { userId, startedAt: { gte: from, lt: to }, status: "SUCCEEDED" } }),
    db.approval.groupBy({ by: ["status"], where: { userId, createdAt: { gte: from, lt: to } }, _count: true }),
    db.workflowExecution.groupBy({ by: ["status"], where: { userId, createdAt: { gte: from, lt: to } }, _count: true }),
    db.aIUsage.aggregate({
      where: { userId, createdAt: { gte: from, lt: to } },
      _sum: { costUsd: true, inputTokens: true, outputTokens: true },
      _count: true,
    }),
    db.postMetricSnapshot.findMany({ where: { userId, capturedAt: { gte: from, lt: to } } }),
  ]);
  const attemptsTotal = failedAttempts + succeededAttempts;
  // Snapshots are cumulative per post: importing the same post twice must not double its numbers.
  const latestPerPost = new Map<string, (typeof snapshots)[number]>();
  for (const snap of snapshots) {
    const key = snap.postId ?? snap.importedPostId ?? snap.id;
    const current = latestPerPost.get(key);
    if (!current || snap.capturedAt > current.capturedAt) latestPerPost.set(key, snap);
  }
  const latest = [...latestPerPost.values()];
  const metrics: MetricTotals = {
    impressions: sumNullable(latest.map((s) => s.impressions)),
    reactions: sumNullable(latest.map((s) => s.reactions)),
    comments: sumNullable(latest.map((s) => s.comments)),
    reposts: sumNullable(latest.map((s) => s.reposts)),
    postsWithMetrics: latest.length,
  };
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    postsCreated: created,
    postsPublished: published.length,
    published,
    publishingSuccessRate: attemptsTotal ? Math.round((succeededAttempts / attemptsTotal) * 1000) / 10 : null,
    publishingFailures: failedAttempts,
    approvals: Object.fromEntries(approvals.map((a) => [a.status, a._count])),
    workflowExecutions: Object.fromEntries(executions.map((e) => [e.status, e._count])),
    ai: {
      calls: usage._count,
      costUsd: Number(usage._sum.costUsd ?? 0),
      inputTokens: usage._sum.inputTokens ?? 0,
      outputTokens: usage._sum.outputTokens ?? 0,
    },
    metrics,
    metricsNote:
      "Engagement metrics come only from data you imported (manual entry or CSV export). LinkedIn member post analytics require r_member_postAnalytics, which this app is not authorized for.",
  };
}

export async function generatePerformanceReport(userId: string, periodDays: number, opts: { workflowExecutionId?: string | null } = {}) {
  const to = new Date();
  const from = new Date(to.getTime() - periodDays * 86_400_000);
  const stats = await computePeriodStats(userId, from, to);
  const summaryParts = [
    `${stats.postsCreated} posts created, ${stats.postsPublished} published.`,
    stats.publishingSuccessRate === null ? "No publishing attempts." : `Publishing success rate ${stats.publishingSuccessRate}%.`,
    `${stats.ai.calls} AI calls, about $${stats.ai.costUsd.toFixed(2)}.`,
    stats.metrics.impressions === null ? "No engagement metrics imported for this period." : `${stats.metrics.impressions} impressions across ${stats.metrics.postsWithMetrics} posts with imported metrics.`,
  ];
  const report = await db.report.create({
    data: {
      userId,
      type: periodDays > 7 ? "MONTHLY_PERFORMANCE" : "WEEKLY_PERFORMANCE",
      title: `Performance ${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}`,
      periodStart: from,
      periodEnd: to,
      data: stats as unknown as Prisma.InputJsonValue,
      summary: summaryParts.join(" "),
      workflowExecutionId: opts.workflowExecutionId ?? null,
    },
  });
  await audit({ userId, actorType: opts.workflowExecutionId ? "WORKFLOW" : "USER", action: "report.generated", entityType: "Report", entityId: report.id });
  return report;
}
