import { scoreBand } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

/** Match score /100 with its band ("Strong match", "Partial match", "Weak match"), or "Not scored". */
export function ScoreBadge({ score, size = "sm", className }: { score: number | null; size?: "sm" | "lg"; className?: string }) {
  if (score === null) {
    return <span className={cn("inline-flex items-center rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground", className)}>Not scored</span>;
  }
  const band = scoreBand(score);
  if (size === "lg") {
    return (
      <div className={cn("flex items-baseline gap-2", className)}>
        <span className={cn("rounded-lg px-2.5 py-1 font-heading text-3xl font-semibold tabular-nums", band.className)}>{score}</span>
        <span className="text-sm text-muted-foreground">/ 100 · {band.label}</span>
      </div>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums", band.className, className)} title={band.label}>
      {score}
      <span className="font-normal opacity-80">/100</span>
    </span>
  );
}
