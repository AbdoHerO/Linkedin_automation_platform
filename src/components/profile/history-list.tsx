import { History } from "lucide-react";
import Link from "next/link";

import { DateTime } from "@/components/app/date-time";
import { scoreTone, TONES } from "@/components/app/kit";
import { cn } from "@/lib/utils";

import { ProfileCard } from "./profile-card";

export interface AnalysisHistoryItem {
  id: string;
  createdAt: string;
  score: number;
  rescore: number | null;
}

/** Earlier analyses, newest first, with the change since the previous one. */
export function HistoryList({ items, selectedId }: { items: AnalysisHistoryItem[]; selectedId: string | null }) {
  if (!items.length) return null;
  return (
    <ProfileCard icon={History} tone="slate" title={`Earlier analyses (${items.length})`}>
      <ol className="max-h-80 space-y-1 overflow-y-auto">
        {items.map((item, index) => {
          const previous = items[index + 1];
          const delta = previous ? item.score - previous.score : null;
          return (
            <li key={item.id}>
              <Link
                href={`/profile?analysis=${item.id}`}
                aria-current={item.id === selectedId ? "true" : undefined}
                className={cn("flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition hover:bg-muted/60", item.id === selectedId && "bg-primary/10 ring-1 ring-primary/20")}
              >
                <span className={cn("inline-flex h-7 min-w-11 items-center justify-center rounded-lg px-1.5 text-xs font-bold tabular-nums", TONES[scoreTone(item.score)].badge)}>{item.score}</span>
                <span className="min-w-0 flex-1 truncate">
                  <DateTime value={item.createdAt} />
                </span>
                {item.rescore !== null ? <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">estimate {item.rescore}</span> : null}
                {delta !== null ? (
                  <span
                    className={cn(
                      "w-10 text-end text-xs font-semibold tabular-nums",
                      delta > 0 ? "text-emerald-600 dark:text-emerald-300" : delta < 0 ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </span>
                ) : (
                  <span className="w-10" />
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </ProfileCard>
  );
}
