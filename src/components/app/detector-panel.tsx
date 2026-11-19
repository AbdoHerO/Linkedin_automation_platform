import { Info } from "lucide-react";

import { StatusBadge } from "@/components/app/status-badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export interface DetectorSummaryView {
  humanScore: number;
  verdict: string;
  weakest: string | null;
  checks: Array<{ name: string; score: number; detail: string; applicable: boolean }>;
  disclaimer?: string;
}

/** Five-check panel (port of linkedin-agent-skill li-human/detect.py). */
export function DetectorPanel({ summary, title = "Five-check panel", compact = false }: { summary: DetectorSummaryView; title?: string; compact?: boolean }) {
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold tabular-nums">{summary.humanScore.toFixed(1)}</span>
          <StatusBadge status={summary.verdict} />
        </div>
      </div>
      <div className="space-y-2">
        {summary.checks.map((check) => (
          <div key={check.name} className={cn("space-y-1", !check.applicable && "opacity-60")}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium tracking-wide">{check.name}</span>
              <span className="tabular-nums text-muted-foreground">{check.applicable ? check.score.toFixed(1) : "n/a"}</span>
            </div>
            <Progress value={check.applicable ? check.score : 0} className="h-1.5" />
            {!compact ? <p className="text-[11px] text-muted-foreground">{check.detail}</p> : null}
          </div>
        ))}
      </div>
      {summary.weakest ? <p className="text-xs">Weakest signal: <strong>{summary.weakest}</strong> — fix that first.</p> : null}
      <p className="flex gap-1.5 text-[11px] leading-snug text-muted-foreground">
        <Info className="mt-0.5 size-3 shrink-0" />
        {summary.disclaimer ??
          "Local heuristics, not an external AI detector. A score never proves text is human-written or undetectable."}
      </p>
    </div>
  );
}
