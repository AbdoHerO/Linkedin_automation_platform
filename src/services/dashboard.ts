import "server-only";

import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { configured } from "@/lib/config/credentials";

export type RangeKey = "today" | "7d" | "30d" | "90d" | "custom";

export function resolveRange(range: string | undefined, fromParam?: string, toParam?: string, now = new Date()): { key: RangeKey; from: Date; to: Date } {
  const end = new Date(now);
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);
  if (range === "custom" && fromParam && toParam && !Number.isNaN(Date.parse(fromParam)) && !Number.isNaN(Date.parse(toParam))) {
    const from = new Date(`${fromParam}T00:00:00Z`);
    const to = new Date(`${toParam}T23:59:59Z`);
    if (from <= to) return { key: "custom", from, to };
  }
  if (range === "today") return { key: "today", from: startOfToday, to: end };
  const days = range === "30d" ? 30 : range === "90d" ? 90 : 7;
  return { key: (range === "30d" || range === "90d" ? range : "7d") as RangeKey, from: new Date(end.getTime() - days * 86_400_000), to: end };
}

function sumNullable(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}

export async function getDashboard(userId: string, from: Date, to: Date) {
  const [
    created,
    publishedInRange,
    statusCounts,
    pendingApprovals,
    leads,
    usage,
    workflows,
    recentExecutions,
    attempts,
    upcomingJobs,
    activity,
    notifications,
    snapshots,
    createdPerDay,
    connection,
    voice,
    anyPost,
    anyApproval,
  ] = await Promise.all([
    db.post.count({ where: { userId, deletedAt: null, createdAt: { gte: from, lte: to } } }),
    db.post.count({ where: { userId, publishedAt: { gte: from, lte: to } } }),
    db.post.groupBy({ by: ["status"], where: { userId, deletedAt: null }, _count: true }),
    db.approval.count({ where: { userId, status: "PENDING" } }),
    db.lead.count({ where: { userId, deletedAt: null } }),
    db.aIUsage.aggregate({ where: { userId, createdAt: { gte: from, lte: to } }, _sum: { costUsd: true, inputTokens: true, outputTokens: true }, _count: true }),
    db.automationWorkflow.findMany({ where: { userId, deletedAt: null }, select: { id: true, name: true, enabled: true, status: true, nextRunAt: true, allowAutoPublish: true } }),
    db.workflowExecution.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5, include: { workflow: { select: { name: true } } } }),
    db.publishingAttempt.findMany({ where: { userId }, orderBy: { startedAt: "desc" }, take: 6, include: { post: { select: { id: true, title: true } } } }),
    db.scheduledJob.findMany({
      where: { userId, status: { in: ["PENDING", "RUNNING"] }, type: { in: ["PUBLISH_POST", "RUN_WORKFLOW"] } },
      orderBy: { runAt: "asc" },
      take: 8,
      include: { post: { select: { id: true, title: true } } },
    }),
    db.auditLog.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.postMetricSnapshot.findMany({ where: { userId, capturedAt: { gte: from, lte: to } }, select: { impressions: true, reactions: true, comments: true, reposts: true } }),
    db.$queryRaw<Array<{ day: Date; count: bigint }>>`
      SELECT date_trunc('day', "createdAt") AS day, count(*) AS count
      FROM "Post" WHERE "userId" = ${userId} AND "deletedAt" IS NULL AND "createdAt" BETWEEN ${from} AND ${to}
      GROUP BY 1 ORDER BY 1`,
    getConnectionStatus(userId),
    db.voiceProfile.findUnique({ where: { userId }, select: { id: true, voiceMarkdown: true } }),
    db.post.count({ where: { userId } }),
    db.approval.count({ where: { userId, status: "APPROVED" } }),
  ]);

  const byStatus = Object.fromEntries(statusCounts.map((s) => [s.status, s._count])) as Record<string, number>;
  const checklist = [
    { label: "Claude API key configured", done: (await configured.anthropic(userId)), href: "/integrations" },
    { label: "Voice profile written from 3 of your posts", done: Boolean(voice?.voiceMarkdown?.trim()), href: "/profile/voice" },
    { label: "LinkedIn connected (official OAuth)", done: Boolean(connection.accountId), href: "/integrations" },
    { label: "Personal profile ownership confirmed", done: connection.ownershipConfirmed, href: "/integrations" },
    { label: "First draft created", done: anyPost > 0, href: "/studio" },
    { label: "First approval granted", done: anyApproval > 0, href: "/content?filter=review" },
    { label: "Background scheduler configured (Trigger.dev or CRON_SECRET)", done: features.trigger() || features.cron(), href: "/integrations" },
  ];

  return {
    stats: {
      createdInRange: created,
      publishedInRange,
      published: byStatus.PUBLISHED ?? 0,
      scheduled: byStatus.SCHEDULED ?? 0,
      drafts: (byStatus.DRAFT ?? 0) + (byStatus.REJECTED ?? 0),
      approved: byStatus.APPROVED ?? 0,
      failed: byStatus.FAILED ?? 0,
      pendingApprovals,
      leads,
      ai: { calls: usage._count, costUsd: Number(usage._sum.costUsd ?? 0), tokens: (usage._sum.inputTokens ?? 0) + (usage._sum.outputTokens ?? 0) },
    },
    engagement: {
      impressions: sumNullable(snapshots.map((s) => s.impressions)),
      reactions: sumNullable(snapshots.map((s) => s.reactions)),
      comments: sumNullable(snapshots.map((s) => s.comments)),
      reposts: sumNullable(snapshots.map((s) => s.reposts)),
      snapshots: snapshots.length,
    },
    createdPerDay: createdPerDay.map((r) => ({ day: r.day.toISOString().slice(0, 10), count: Number(r.count) })),
    workflows: {
      total: workflows.length,
      enabled: workflows.filter((w) => w.enabled && w.status === "ACTIVE").length,
      paused: workflows.filter((w) => w.status === "PAUSED").length,
      autoPublish: workflows.filter((w) => w.allowAutoPublish).length,
      next: workflows.filter((w) => w.enabled && w.nextRunAt).sort((a, b) => a.nextRunAt!.getTime() - b.nextRunAt!.getTime())[0] ?? null,
      recent: recentExecutions,
    },
    attempts,
    upcomingJobs,
    activity,
    notifications,
    connection,
    checklist,
  };
}
