import { ChartColumn, ChevronDown } from "lucide-react";

import { scoreTone, type Tone } from "@/components/app/kit";
import { cn } from "@/lib/utils";
import type { BreakdownItem } from "@/services/profile";

import { ProfileCard } from "./profile-card";

const BAR: Partial<Record<Tone, string>> = {
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  slate: "bg-slate-300 dark:bg-slate-600",
};

/** Every rubric item as a horizontal bar (score / points); open a row for the note and what full marks need. */
export function SectionScores({ items }: { items: BreakdownItem[] }) {
  return (
    <ProfileCard icon={ChartColumn} tone="blue" title="Section scores">
      <ul className="space-y-1">
        {items.map((item) => {
          const pct = item.points ? Math.round((item.score / item.points) * 100) : 0;
          const tone: Tone = item.provided ? scoreTone(pct) : "slate";
          return (
            <li key={item.id}>
              <details className="group rounded-xl transition open:bg-muted/50">
                <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)_3.75rem_1rem] items-center gap-3 rounded-xl px-2 py-1.5 text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <span className="truncate" title={item.label}>{item.label}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-muted dark:bg-white/10" role="img" aria-label={`${item.score} out of ${item.points}`}>
                    <span className={cn("block h-full rounded-full", BAR[tone])} style={{ width: `${Math.max(pct, item.score > 0 ? 4 : 0)}%` }} />
                  </span>
                  <span className="text-end font-bold tabular-nums">
                    {item.score} <span className="font-medium text-muted-foreground">/ {item.points}</span>
                  </span>
                  <ChevronDown className="size-4 text-muted-foreground transition group-open:rotate-180" aria-hidden />
                </summary>
                <div className="space-y-1 px-2 pt-0.5 pb-2.5 text-xs">
                  {!item.provided ? <p className="font-semibold text-amber-700 dark:text-amber-300">Not provided: scored 0.</p> : null}
                  {item.note ? <p dir="auto">{item.note}</p> : null}
                  {item.lost > 0 && item.fix ? (
                    <p className="text-muted-foreground" dir="auto">
                      <span className="font-semibold">Full marks:</span> {item.fix}
                    </p>
                  ) : null}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </ProfileCard>
  );
}
