import { History } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/app/states";
import { cn } from "@/lib/utils";
import { DateTime } from "@/components/app/date-time";

export interface AnalysisHistoryItem {
  id: string;
  createdAt: string;
  score: number;
  rescore: number | null;
}

export function HistoryList({ items, selectedId }: { items: AnalysisHistoryItem[]; selectedId: string | null }) {
  if (!items.length) {
    return <EmptyState icon={History} title="No scores yet" description="Each time you score your profile, the result is kept here so you can compare before and after." />;
  }
  return (
    <ol className="divide-y rounded-xl border">
      {items.map((item, index) => {
        const previous = items[index + 1];
        const delta = previous ? item.score - previous.score : null;
        return (
          <li key={item.id}>
            <Link
              href={`/profile?analysis=${item.id}`}
              className={cn("flex flex-wrap items-center justify-between gap-2 p-3 text-sm hover:bg-muted/50", item.id === selectedId && "bg-muted/60")}
            >
              <span><DateTime value={item.createdAt} /></span>
              <span className="flex items-center gap-3 tabular-nums">
                <span className="font-semibold">{item.score}/100</span>
                {item.rescore !== null ? <span className="text-muted-foreground">estimate {item.rescore}</span> : null}
                {delta !== null ? (
                  <span className={cn("text-xs", delta > 0 ? "text-emerald-700 dark:text-emerald-400" : delta < 0 ? "text-destructive" : "text-muted-foreground")}>
                    {delta > 0 ? `+${delta}` : delta} vs previous
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
