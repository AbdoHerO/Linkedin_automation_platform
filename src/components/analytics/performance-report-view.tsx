import { Download } from "lucide-react";

import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { fmtInt, fmtUsd } from "./format";
import { StatTile } from "./metric-value";

/** Shape written by services/reports.ts computePeriodStats (weekly / monthly performance reports). */
export interface PerformanceReportData {
  from?: string;
  to?: string;
  postsCreated?: number;
  postsPublished?: number;
  published?: Array<{ id: string; title: string; category: string; publishedAt: string | null; linkedinPostUrl: string | null }>;
  publishingSuccessRate?: number | null;
  publishingFailures?: number;
  approvals?: Record<string, number>;
  workflowExecutions?: Record<string, number>;
  ai?: { calls: number; costUsd: number; inputTokens: number; outputTokens: number };
  metrics?: { impressions: number | null; reactions: number | null; comments: number | null; reposts: number | null; postsWithMetrics: number };
  metricsNote?: string;
}

function StatusCounts({ title, counts }: { title: string; counts?: Record<string, number> }) {
  const entries = Object.entries(counts ?? {});
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{title}</p>
      {entries.length ? (
        <div className="flex flex-wrap gap-2">
          {entries.map(([status, n]) => (
            <span key={status} className="inline-flex items-center gap-1.5 text-sm">
              <StatusBadge status={status} /> <span className="tabular-nums">{n}</span>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">None in this period.</p>
      )}
    </div>
  );
}

export function PerformanceReportView({
  report,
}: {
  report: { id: string; title: string; type: string; createdAt: Date; summary: string | null; workflowExecutionId: string | null; data: PerformanceReportData };
}) {
  const d = report.data;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{report.title}</CardTitle>
          <CardDescription>
            {report.type === "MONTHLY_PERFORMANCE" ? "Monthly" : "Weekly"} performance report · generated {report.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
            {report.workflowExecutionId ? " by a workflow" : ""}
          </CardDescription>
          <CardAction className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/reports/${report.id}?format=csv`} download>
                <Download /> CSV
              </a>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={`/api/reports/${report.id}?format=json`} download>
                <Download /> JSON
              </a>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-4">
          {report.summary ? <p className="text-sm">{report.summary}</p> : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Posts created" value={d.postsCreated} />
            <StatTile label="Posts published" value={d.postsPublished} />
            <StatTile label="Publishing success rate" value={d.publishingSuccessRate} kind="pct" unavailableHint="No publishing attempts" />
            <StatTile label="Publishing failures" value={d.publishingFailures} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="AI calls" value={d.ai?.calls} />
            <StatTile label="AI cost (estimate)" value={d.ai?.costUsd} kind="usd" />
            <StatTile label="Input tokens" value={d.ai?.inputTokens} kind="compact" />
            <StatTile label="Output tokens" value={d.ai?.outputTokens} kind="compact" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <StatusCounts title="Approvals" counts={d.approvals} />
            <StatusCounts title="Workflow executions" counts={d.workflowExecutions} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Imported engagement metrics</CardTitle>
          <CardDescription>{d.metricsNote}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="Impressions" value={d.metrics?.impressions} unavailableHint="Not imported" />
            <StatTile label="Reactions" value={d.metrics?.reactions} unavailableHint="Not imported" />
            <StatTile label="Comments" value={d.metrics?.comments} unavailableHint="Not imported" />
            <StatTile label="Reposts" value={d.metrics?.reposts} unavailableHint="Not imported" />
          </div>
          <p className="text-xs text-muted-foreground">
            Sums over metric snapshots captured in the report period ({fmtInt(d.metrics?.postsWithMetrics ?? 0)} posts with metrics).
          </p>
        </CardContent>
      </Card>

      {d.published?.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Published in this period</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Post</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Published</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.published.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="max-w-96 truncate">
                        {p.linkedinPostUrl ? (
                          <a href={p.linkedinPostUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                            {p.title}
                          </a>
                        ) : (
                          p.title
                        )}
                      </TableCell>
                      <TableCell>{p.category.toLowerCase().replace(/_/g, " ")}</TableCell>
                      <TableCell className="tabular-nums">{p.publishedAt ? String(p.publishedAt).slice(0, 10) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}
      <p className="text-xs text-muted-foreground">AI cost {fmtUsd(d.ai?.costUsd ?? null) ?? "—"} is an estimate from the model price table.</p>
    </div>
  );
}
