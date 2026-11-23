import { CircleSlash, Download, Info, ThumbsUp } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AuditPostRow, ContentAuditReportData, GroupStat } from "@/services/content-audit";

import { fmtRatioPct, humanizeKey } from "./format";
import { MetricValue } from "./metric-value";

const CONFIDENCE_TONE: Record<string, string> = {
  INSUFFICIENT: "bg-muted text-muted-foreground",
  LOW: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  MEDIUM: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  HIGH: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
};

export function ConfidenceBadge({ level }: { level: string }) {
  return (
    <Badge variant="secondary" className={`border-transparent ${CONFIDENCE_TONE[level] ?? ""}`}>
      {level === "INSUFFICIENT" ? "Not enough data" : `${humanizeKey(level)} confidence`}
    </Badge>
  );
}

function PostsTable({ rows, rankOf }: { rows: AuditPostRow[]; rankOf: Map<string, number> }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">Rank</TableHead>
            <TableHead>Post</TableHead>
            <TableHead>Published</TableHead>
            <TableHead>Hook</TableHead>
            <TableHead>Format</TableHead>
            <TableHead className="text-end">Impressions</TableHead>
            <TableHead className="text-end">Engagement rate</TableHead>
            <TableHead className="text-end">Comment ratio</TableHead>
            <TableHead className="text-end">Reach multiple</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((p) => (
            <TableRow key={p.ref}>
              <TableCell className="text-muted-foreground tabular-nums">{rankOf.get(p.ref) ?? "—"}</TableCell>
              <TableCell className="max-w-80">
                <p className="truncate" dir="auto" title={p.hook || p.label}>
                  <span className="me-1 text-xs text-muted-foreground">{p.ref}</span>
                  {p.url ? (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {p.hook || p.label}
                    </a>
                  ) : (
                    p.hook || p.label
                  )}
                </p>
              </TableCell>
              <TableCell className="tabular-nums whitespace-nowrap">{p.publishedAt ? p.publishedAt.slice(0, 10) : "—"}</TableCell>
              <TableCell className="whitespace-nowrap">{p.hookFormula ?? <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell>{p.format ? p.format.toLowerCase() : <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell className="text-end">
                <MetricValue value={p.metrics?.impressions} />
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
  );
}

function GroupTable({ title, groups }: { title: string; groups: GroupStat[] }) {
  if (!groups.length) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{title}</p>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Value</TableHead>
              <TableHead className="text-end">Posts</TableHead>
              <TableHead className="text-end">Mean engagement rate</TableHead>
              <TableHead className="text-end">Median</TableHead>
              <TableHead className="text-end">Mean reach multiple</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => (
              <TableRow key={g.key}>
                <TableCell>{g.key}</TableCell>
                <TableCell className="text-end tabular-nums">{g.n}</TableCell>
                <TableCell className="text-end">
                  <MetricValue value={g.meanEngagementRate} kind="ratioPct" />
                </TableCell>
                <TableCell className="text-end">
                  <MetricValue value={g.medianEngagementRate} kind="ratioPct" />
                </TableCell>
                <TableCell className="text-end">
                  <MetricValue value={g.meanReachMultiple} kind="multiple" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function ContentAuditView({ report }: { report: { id: string; title: string; createdAt: Date; data: ContentAuditReportData } }) {
  const d = report.data;
  const c = d.computation;
  const byRef = new Map(d.posts.map((p) => [p.ref, p]));
  const rankOf = new Map(c.ranking.map((ref, i) => [ref, i + 1]));
  const pick = (refs: string[]) => refs.map((r) => byRef.get(r)).filter((p): p is AuditPostRow => Boolean(p));
  const unranked = d.posts.filter((p) => !rankOf.has(p.ref));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{report.title}</CardTitle>
          <CardDescription>
            Generated {report.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · {c.totalPosts} posts · {c.postsWithMetrics} with metrics ·{" "}
            {c.rankable} with a computable engagement rate · mean engagement rate {fmtRatioPct(c.overallMeanEngagementRate) ?? "—"}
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
          <div className="flex flex-wrap items-center gap-2">
            <ConfidenceBadge level={c.confidence} />
            <span className="text-sm text-muted-foreground">{c.confidenceNote}</span>
          </div>
          {d.ai ? (
            <>
              <p className="text-base font-medium">{d.ai.headline}</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <CircleSlash className="size-3.5" /> Stop
                  </p>
                  <p className="mt-1 text-sm">{d.ai.stop ?? "Nothing the data clearly supports stopping."}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <ThumbsUp className="size-3.5" /> Do more
                  </p>
                  <p className="mt-1 text-sm">{d.ai.doMore ?? "Nothing the data clearly supports doubling down on yet."}</p>
                </div>
              </div>
              {d.ai.findings.length ? (
                <ol className="space-y-3">
                  {d.ai.findings.map((f, i) => (
                    <li key={i} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">
                          {i + 1}. {f.claim}
                        </p>
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          {humanizeKey(f.dimension)} · n={f.n}
                          <ConfidenceBadge level={f.confidence} />
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{f.evidence}</p>
                      {f.refs.length ? <p className="mt-1 text-xs text-muted-foreground">Posts: {f.refs.join(", ")}</p> : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing clearly separates your best and worst posts yet.</p>
              )}
              <p className="text-sm">
                <span className="font-medium">Day and time (checked last):</span> {d.ai.dayTime}
              </p>
              {d.ai.caveats.length ? (
                <Alert>
                  <Info />
                  <AlertTitle>Caveats</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc ps-4">
                      {d.ai.caveats.map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : null}
              {d.ai.planHints.length ? (
                <div className="space-y-1">
                  <p className="text-sm font-medium">For next week&apos;s plan</p>
                  <ul className="list-disc space-y-0.5 ps-5 text-sm">
                    {d.ai.planHints.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <Alert>
              <Info />
              <AlertTitle>No conclusions drawn</AlertTitle>
              <AlertDescription>{d.aiSkippedReason ?? c.confidenceNote}</AlertDescription>
            </Alert>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">How the numbers are computed</summary>
            <ul className="mt-2 list-disc space-y-1 ps-5">
              {d.definitions.map((def) => (
                <li key={def.key}>
                  <span className="font-medium">{def.label}</span> = {def.formula} — {def.meaning}.
                </li>
              ))}
              <li>A metric is “—” (not available) when any input is missing or its divisor is 0. Posts are ranked by engagement rate, then reach multiple — never by impressions.</li>
              <li>{d.metricsNote}</li>
            </ul>
          </details>
        </CardContent>
      </Card>

      {c.top.length ? (
        <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Top {c.top.length} by engagement rate</CardTitle>
            </CardHeader>
            <CardContent>
              <PostsTable rows={pick(c.top)} rankOf={rankOf} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Bottom {c.bottom.length} (worst first)</CardTitle>
            </CardHeader>
            <CardContent>{c.bottom.length ? <PostsTable rows={pick(c.bottom)} rankOf={rankOf} /> : <p className="text-sm text-muted-foreground">—</p>}</CardContent>
          </Card>
        </div>
      ) : null}

      {c.reachTop.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Travelled furthest (reach multiple = impressions / followers)</CardTitle>
          </CardHeader>
          <CardContent>
            <PostsTable rows={pick(c.reachTop)} rankOf={rankOf} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Pattern tables</CardTitle>
          <CardDescription>Mean engagement rate by hook formula, format, length and theme. Day and time come last on purpose.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <GroupTable title="Hook formula" groups={c.groups.hookFormula} />
          <GroupTable title="Format" groups={c.groups.format} />
          <GroupTable title="Length" groups={c.groups.length} />
          <GroupTable title="Theme / category" groups={c.groups.theme} />
          <GroupTable title={`Weekday (${d.timezone})`} groups={c.groups.weekday} />
          <GroupTable title={`Time of day (${d.timezone})`} groups={c.groups.hour} />
          {!c.rankable ? <p className="text-sm text-muted-foreground">No post has the metrics needed for these tables yet.</p> : null}
        </CardContent>
      </Card>

      {unranked.length ? (
        <details className="rounded-xl border p-4 text-sm">
          <summary className="cursor-pointer">
            {unranked.length} post{unranked.length === 1 ? "" : "s"} not ranked (missing impressions, reactions, comments or reposts)
          </summary>
          <div className="mt-3">
            <PostsTable rows={unranked} rankOf={rankOf} />
          </div>
        </details>
      ) : null}
    </div>
  );
}
