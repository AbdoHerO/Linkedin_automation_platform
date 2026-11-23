import Link from "next/link";

import { AnalyticsSourceNote } from "@/components/analytics/analytics-nav";
import { ActivityChart, CategoryChart, EngagementRateChart, ImpressionsChart, RankedBars } from "@/components/analytics/charts";
import { DateRangeFilter } from "@/components/analytics/date-range-filter";
import { fmtDuration, fmtInt, fmtUsd, humanizeKey } from "@/components/analytics/format";
import { MetricValue, StatTile } from "@/components/analytics/metric-value";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { getAnalyticsDashboard, resolveRange } from "@/services/analytics";

function NoData({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export async function DashboardContent({ searchParams }: { searchParams: PageProps<"/analytics">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const range = resolveRange(params);
  const d = await getAnalyticsDashboard(user.id, range);
  const totalAiTokens = d.ai.inputTokens + d.ai.outputTokens;
  const hasActivity = d.activity.series.some((s) => s.created || s.published);
  const workflowStatuses = Object.entries(d.workflows.byStatus).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      <DateRangeFilter range={range.key} fromDay={range.fromDay} toDay={range.toDay} error={range.error} />

      <section aria-label="Posts and publishing" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatTile label="Posts created" value={d.posts.created} />
        <StatTile label="Posts published" value={d.posts.published} />
        <StatTile label="Drafts" value={d.posts.draftsCreated} hint={`${fmtInt(d.posts.draftsOpen)} open drafts in total`} />
        <StatTile label="Publishing success rate" value={d.publishing.successRate} kind="pct" unavailableHint="No publishing attempts in this period" />
        <StatTile label="Publishing failures" value={d.publishing.failures} hint={d.publishing.failures ? <Link href="/publishing" className="underline">Review failures</Link> : undefined} />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Posts created and published</CardTitle>
            <CardDescription>{d.activity.granularity === "week" ? "Per week" : "Per day"} · from the app&apos;s own records</CardDescription>
          </CardHeader>
          <CardContent>{hasActivity ? <ActivityChart series={d.activity.series} granularity={d.activity.granularity} /> : <NoData>No posts were created or published in this period.</NoData>}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Content categories</CardTitle>
            <CardDescription>Posts created and published per category in this period</CardDescription>
          </CardHeader>
          <CardContent>{d.categories.length ? <CategoryChart data={d.categories} /> : <NoData>No posts in this period.</NoData>}</CardContent>
        </Card>
      </div>

      <section className="space-y-4" aria-label="Engagement">
        <div className="space-y-1">
          <h2 className="font-heading text-lg font-semibold">Engagement (imported metrics)</h2>
          <p className="text-sm text-muted-foreground">
            Posts published in this period, using the latest snapshot you imported for each. {fmtInt(d.engagement.postsWithMetrics)} of{" "}
            {fmtInt(d.engagement.postsPublished)} published posts have metrics.
          </p>
        </div>
        <AnalyticsSourceNote />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatTile label="Impressions" value={d.engagement.totals.impressions} unavailableHint="No imported impressions" />
          <StatTile label="Reactions" value={d.engagement.totals.reactions} unavailableHint="No imported reactions" />
          <StatTile label="Comments" value={d.engagement.totals.comments} unavailableHint="No imported comments" />
          <StatTile label="Reposts" value={d.engagement.totals.reposts} unavailableHint="No imported reposts" />
          <StatTile
            label="Engagement rate"
            value={d.engagement.totals.engagementRate}
            kind="ratioPct"
            hint="(reactions + comments + reposts) / impressions, posts with all four"
            unavailableHint="Needs impressions, reactions, comments and reposts"
          />
        </div>
        {d.engagement.postsWithMetrics ? (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Engagement rate</CardTitle>
                <CardDescription>By publish {d.engagement.granularity}; gaps mean no complete metrics for that period</CardDescription>
              </CardHeader>
              <CardContent>
                <EngagementRateChart trend={d.engagement.trend} granularity={d.engagement.granularity} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Impressions</CardTitle>
                <CardDescription>Sum of imported impressions by publish {d.engagement.granularity}</CardDescription>
              </CardHeader>
              <CardContent>
                <ImpressionsChart trend={d.engagement.trend} granularity={d.engagement.granularity} />
              </CardContent>
            </Card>
          </div>
        ) : (
          <NoData>
            No engagement metrics for posts published in this period.{" "}
            <Link href="/analytics/metrics" className="underline">
              Import your LinkedIn analytics export or enter metrics
            </Link>
            .
          </NoData>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Best-performing content</CardTitle>
            <CardDescription>Ranked by engagement rate (then reach multiple), never by raw impressions</CardDescription>
          </CardHeader>
          <CardContent>
            {d.engagement.best.length ? (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Post</TableHead>
                      <TableHead>Published</TableHead>
                      <TableHead className="text-end">Impressions</TableHead>
                      <TableHead className="text-end">Reactions</TableHead>
                      <TableHead className="text-end">Comments</TableHead>
                      <TableHead className="text-end">Reposts</TableHead>
                      <TableHead className="text-end">Engagement rate</TableHead>
                      <TableHead className="text-end">Comment ratio</TableHead>
                      <TableHead className="text-end">Reach multiple</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.engagement.best.map((p) => (
                      <TableRow key={p.key}>
                        <TableCell className="max-w-72 truncate" dir="auto">
                          {p.url ? (
                            <a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                              {p.label}
                            </a>
                          ) : (
                            p.label
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums">{p.publishedAt.slice(0, 10)}</TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={p.impressions} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={p.reactions} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={p.comments} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={p.reposts} />
                        </TableCell>
                        <TableCell className="text-end font-medium">
                          <MetricValue value={p.engagementRate} kind="ratioPct" />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={p.commentRatio} kind="ratioPct" />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={p.reachMultiple} kind="multiple" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <NoData>Needs at least one post published in this period with impressions, reactions, comments and reposts imported.</NoData>
            )}
            <div className="mt-3">
              <Button variant="outline" size="sm" asChild>
                <Link href="/analytics/audit">Run a full content audit</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>AI usage by feature</CardTitle>
            <CardDescription>
              {fmtInt(d.ai.calls)} calls · {fmtInt(totalAiTokens)} tokens · {fmtUsd(d.ai.costUsd)} estimated
              {d.ai.byStatus.ERROR || d.ai.byStatus.INVALID_OUTPUT || d.ai.byStatus.REFUSAL
                ? ` · ${fmtInt((d.ai.byStatus.ERROR ?? 0) + (d.ai.byStatus.INVALID_OUTPUT ?? 0) + (d.ai.byStatus.REFUSAL ?? 0))} unsuccessful`
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {d.ai.byFeature.length ? (
              <RankedBars
                caption="AI calls by feature"
                valueLabel="Calls"
                data={d.ai.byFeature.map((f) => ({
                  label: humanizeKey(f.feature),
                  value: f.calls,
                  extra: [fmtInt(f.inputTokens), fmtInt(f.outputTokens), fmtUsd(f.costUsd)],
                }))}
                extraColumns={["Input tokens", "Output tokens", "Cost (est.)"]}
              />
            ) : (
              <NoData>No AI calls in this period.</NoData>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Costs are estimates from the model price table (see Settings → AI).</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Workflow executions</CardTitle>
            <CardDescription>Automation runs started in this period</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatTile label="Runs" value={d.workflows.total} />
              <StatTile label="Success rate" value={d.workflows.successRate} kind="pct" unavailableHint="No finished runs" />
              <div className="flex flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                <p className="text-sm text-muted-foreground">Median duration</p>
                <p className="text-2xl font-semibold">{fmtDuration(d.workflows.medianDurationSeconds) ?? <span className="text-muted-foreground">—</span>}</p>
              </div>
            </div>
            {workflowStatuses.length ? (
              <div className="flex flex-wrap gap-2">
                {workflowStatuses.map(([status, count]) => (
                  <span key={status} className="inline-flex items-center gap-1.5 text-sm">
                    <StatusBadge status={status} /> <span className="tabular-nums">{count}</span>
                  </span>
                ))}
              </div>
            ) : null}
            {d.workflows.byWorkflow.length ? (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Workflow</TableHead>
                      <TableHead className="text-end">Runs</TableHead>
                      <TableHead className="text-end">Succeeded</TableHead>
                      <TableHead className="text-end">Failed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.workflows.byWorkflow.map((w) => (
                      <TableRow key={w.name}>
                        <TableCell>{w.name}</TableCell>
                        <TableCell className="text-end tabular-nums">{w.runs}</TableCell>
                        <TableCell className="text-end tabular-nums">{w.succeeded}</TableCell>
                        <TableCell className="text-end tabular-nums">{w.failed}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <NoData>No workflow runs in this period.</NoData>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
