import { Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { BreakdownItem, ProfileAnalysisView } from "@/services/profile";
import { DateTime } from "@/components/app/date-time";

function tone(item: BreakdownItem) {
  if (!item.provided) return "bg-muted text-muted-foreground";
  const ratio = item.score / item.points;
  if (ratio >= 0.9) return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
  if (ratio >= 0.5) return "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  return "bg-destructive/15 text-destructive";
}

/** PROFILE SCORE  41/100 — every rubric item, ordered by points lost (li-profile fix order). */
export function ScoreCard({ analysis }: { analysis: ProfileAnalysisView }) {
  const order = new Map(analysis.fixOrder.map((id, i) => [id, i]));
  const items = [...analysis.breakdown].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  const missing = analysis.breakdown.filter((i) => !i.provided);
  const rescore = analysis.rescore ?? analysis.rescoreDetail?.total ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile score</CardTitle>
        <CardDescription>
          Scored <DateTime value={analysis.createdAt} /> against the 12-part, 100-point rubric. The total is computed by
          the app from Claude&apos;s per-item marks.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Now</p>
            <p className="text-4xl font-semibold tabular-nums">
              {analysis.score}
              <span className="text-lg text-muted-foreground">/100</span>
            </p>
          </div>
          {rescore !== null ? (
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Honest estimate after the rewrites</p>
              <p className="text-4xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {rescore}
                <span className="text-lg text-muted-foreground">/100</span>
                <span className="ms-2 text-base font-medium">(+{Math.max(0, rescore - analysis.score)})</span>
              </p>
            </div>
          ) : null}
        </div>
        <Progress value={analysis.score} className="h-2" />
        {analysis.summary ? <p className="text-sm">{analysis.summary}</p> : null}
        {missing.length ? (
          <p className="flex gap-1.5 rounded-lg border border-dashed p-2.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {missing.length} item{missing.length === 1 ? " was" : "s were"} not provided and score 0 ({missing.map((m) => m.label).join(", ")}). Paste or describe them for an accurate
            score; nothing is inferred from your URL or name.
          </p>
        ) : null}
        <div className="divide-y rounded-lg border">
          {items.map((item) => (
            <div key={item.id} className="grid gap-1 p-3 sm:grid-cols-[minmax(0,14rem)_5rem_minmax(0,1fr)] sm:items-start sm:gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.label}</p>
                {item.lost > 0 ? <p className="text-xs text-muted-foreground">-{item.lost} pts</p> : null}
              </div>
              <div>
                <Badge variant="secondary" className={cn("border-transparent tabular-nums", tone(item))}>
                  {item.score}/{item.points}
                </Badge>
              </div>
              <div className="min-w-0 space-y-0.5 text-sm">
                <p>{item.note}</p>
                {item.lost > 0 ? <p className="text-xs text-muted-foreground">Full marks: {item.fix}</p> : null}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
