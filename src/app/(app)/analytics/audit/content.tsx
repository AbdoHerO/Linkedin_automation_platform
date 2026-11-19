import Link from "next/link";

import { AnalyticsSourceNote } from "@/components/analytics/analytics-nav";
import { ConfidenceBadge, ContentAuditView } from "@/components/analytics/content-audit-view";
import { RunAuditForm } from "@/components/analytics/run-audit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { listReports } from "@/services/analytics";
import { buildAuditDataset, computeAudit, getLatestContentAudit, MIN_POSTS_FOR_PATTERNS, type ContentAuditReportData } from "@/services/content-audit";

export async function AuditContent() {
  const user = await requireUser();
  const [dataset, latest, audits] = await Promise.all([buildAuditDataset(user.id), getLatestContentAudit(user.id), listReports(user.id, { type: "CONTENT_AUDIT", take: 10 })]);
  const readiness = computeAudit(dataset.rows);

  return (
    <div className="space-y-6">
      <AnalyticsSourceNote />
      <Card>
        <CardHeader>
          <CardTitle>Run a content audit</CardTitle>
          <CardDescription>
            Engagement rate, comment ratio and reach multiple are computed in code for every post with imported metrics. Posts are ranked by engagement
            rate and reach multiple (never impressions), the top and bottom posts are compared by hook formula, format, length and theme (day and time
            last), and Claude writes findings with the evidence, a confidence level and one STOP / DO MORE line. The result is saved as a report.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>
              Right now: {readiness.totalPosts} posts, {readiness.postsWithMetrics} with metrics, {readiness.rankable} with a computable engagement rate.
            </span>
            <ConfidenceBadge level={readiness.confidence} />
          </div>
          {readiness.rankable < MIN_POSTS_FOR_PATTERNS ? (
            <p className="text-sm text-muted-foreground">
              {readiness.confidenceNote} You can still run the audit to get the ranking; no AI findings are produced until at least {MIN_POSTS_FOR_PATTERNS} posts
              have complete metrics.{" "}
              <Link href="/analytics/metrics" className="underline">
                Import metrics
              </Link>
            </p>
          ) : null}
          <RunAuditForm hasAudit={Boolean(latest)} />
        </CardContent>
      </Card>

      {latest ? (
        <ContentAuditView report={{ id: latest.id, title: latest.title, createdAt: latest.createdAt, data: latest.data as unknown as ContentAuditReportData }} />
      ) : null}

      {audits.length > 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Earlier audits</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {audits.slice(1).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/analytics/reports/${a.id}`} className="font-medium hover:underline">
                    {a.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">{a.createdAt.toISOString().slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
