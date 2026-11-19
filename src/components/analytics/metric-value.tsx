import { Unavailable } from "@/components/app/states";
import { cn } from "@/lib/utils";

import { fmtCompact, fmtInt, fmtMultiple, fmtPct, fmtRatioPct, fmtUsd, UNAVAILABLE_REASON } from "./format";

export type MetricKind = "int" | "compact" | "ratioPct" | "pct" | "multiple" | "usd";

const FORMATTERS: Record<MetricKind, (v: number | null | undefined) => string | null> = {
  int: fmtInt,
  compact: fmtCompact,
  ratioPct: fmtRatioPct,
  pct: fmtPct,
  multiple: fmtMultiple,
  usd: fmtUsd,
};

/** A metric cell: null renders "—" with the tooltip "Not available from an authorized source"; 0 renders 0. */
export function MetricValue({ value, kind = "int", className }: { value: number | null | undefined; kind?: MetricKind; className?: string }) {
  const text = FORMATTERS[kind](value);
  if (text === null) return <Unavailable reason={UNAVAILABLE_REASON} />;
  return <span className={cn("tabular-nums", className)}>{text}</span>;
}

/** Stat tile (label · value · optional hint). Value uses proportional figures at display size. */
export function StatTile({
  label,
  value,
  kind = "int",
  hint,
  unavailableHint,
}: {
  label: string;
  value: number | null | undefined;
  kind?: MetricKind;
  hint?: React.ReactNode;
  unavailableHint?: string;
}) {
  const text = FORMATTERS[kind](value);
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <p className="text-sm text-muted-foreground">{label}</p>
      {text === null ? (
        <p className="text-2xl font-semibold text-muted-foreground" title={UNAVAILABLE_REASON}>
          —
        </p>
      ) : (
        <p className="text-2xl font-semibold">{text}</p>
      )}
      {text === null && unavailableHint ? <p className="text-xs text-muted-foreground">{unavailableHint}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
