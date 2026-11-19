import { BarChart3, Plus } from "lucide-react";

import { AnalyticsSourceNote } from "@/components/analytics/analytics-nav";
import { DeleteImportedPostButton, ImportedPostDialog } from "@/components/analytics/imported-post-dialog";
import { MetricsCsvImport } from "@/components/analytics/metrics-csv-import";
import { MetricsEntryDialog } from "@/components/analytics/metrics-entry-dialog";
import { MetricValue } from "@/components/analytics/metric-value";
import { EmptyState } from "@/components/app/states";
import { formatDay } from "@/components/leads/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { HOOK_FORMULAS } from "@/lib/skills-data/hooks";
import { deriveMetrics } from "@/services/content-audit";
import { listMetricTargets } from "@/services/metrics-import";

const SOURCE_LABEL: Record<string, string> = { APP: "Published in app", MANUAL: "Added manually", CSV_IMPORT: "CSV import", APIFY: "Third-party (Apify)", LINKEDIN_API: "LinkedIn API" };

export async function MetricsContent() {
  const user = await requireUser();
  const { posts, imported } = await listMetricTargets(user.id);
  const hookFormulas = HOOK_FORMULAS.map((h) => ({ id: h.id, name: h.name }));
  const rows = [...posts, ...imported].sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));

  return (
    <div className="space-y-6">
      <AnalyticsSourceNote />

      <Card>
        <CardHeader>
          <CardTitle>Import your LinkedIn analytics export</CardTitle>
          <CardDescription>
            Creates past posts and metric snapshots. Rows that match a post published from this app attach to it; re-importing adds a new snapshot instead of
            duplicating posts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MetricsCsvImport />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Posts and their latest metrics</CardTitle>
            <CardDescription>Published app posts and past posts you added. Enter metrics per post whenever you check LinkedIn.</CardDescription>
          </div>
          <ImportedPostDialog
            hookFormulas={hookFormulas}
            trigger={
              <Button variant="outline">
                <Plus /> Add a past post
              </Button>
            }
          />
        </CardHeader>
        <CardContent>
          {rows.length ? (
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
                    <TableHead className="text-end">Followers</TableHead>
                    <TableHead className="text-end">Engagement rate</TableHead>
                    <TableHead>As of</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const m = r.latest;
                    const derived = deriveMetrics(m ? { impressions: m.impressions, reactions: m.reactions, comments: m.comments, reposts: m.reposts, followerCount: m.followerCount } : null);
                    return (
                      <TableRow key={`${r.kind}-${r.id}`}>
                        <TableCell className="max-w-80">
                          <div className="space-y-0.5">
                            <p className="truncate font-medium" dir="auto" title={r.label}>
                              {r.url ? (
                                <a href={r.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                  {r.label}
                                </a>
                              ) : (
                                r.label
                              )}
                            </p>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="outline">{SOURCE_LABEL[r.source] ?? r.source}</Badge>
                              {r.format ? <Badge variant="secondary">{r.format.toLowerCase()}</Badge> : null}
                              {r.hookFormulaId ? <Badge variant="secondary">hook #{r.hookFormulaId}</Badge> : null}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">{formatDay(r.publishedAt) ?? <span className="text-muted-foreground">—</span>}</TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={m?.impressions} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={m?.reactions} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={m?.comments} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={m?.reposts} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={m?.followerCount} />
                        </TableCell>
                        <TableCell className="text-end">
                          <MetricValue value={derived.engagementRate} kind="ratioPct" />
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                          {m ? `${formatDay(m.capturedAt)}${r.snapshotCount > 1 ? ` (${r.snapshotCount} snapshots)` : ""}` : "No metrics yet"}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <MetricsEntryDialog
                              target={{ kind: r.kind, id: r.id }}
                              label={r.label}
                              trigger={
                                <Button size="sm" variant="outline">
                                  Enter metrics
                                </Button>
                              }
                            />
                            {r.kind === "imported" ? (
                              <>
                                <ImportedPostDialog
                                  postId={r.id}
                                  hookFormulas={hookFormulas}
                                  initial={{
                                    text: r.text,
                                    externalUrl: r.url ?? "",
                                    publishedAt: formatDay(r.publishedAt) ?? "",
                                    format: r.format ?? "",
                                    theme: r.theme ?? "",
                                    hookFormulaId: r.hookFormulaId ? String(r.hookFormulaId) : "",
                                  }}
                                  trigger={
                                    <Button size="sm" variant="ghost">
                                      Edit
                                    </Button>
                                  }
                                />
                                <DeleteImportedPostButton postId={r.id} />
                              </>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyState
              icon={BarChart3}
              title="No posts with metrics yet"
              description="Import your LinkedIn analytics export above, or add a past post and type its numbers."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
