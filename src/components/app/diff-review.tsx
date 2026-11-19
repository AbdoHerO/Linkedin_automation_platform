"use client";

import { Check, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { applySegments, type DiffSegment } from "@/lib/text/diff";
import { cn } from "@/lib/utils";

/**
 * Before/after review with per-change accept/reject. Used by the Humanizer and Profile Optimizer.
 * Every change starts accepted; click a change to toggle it.
 */
export function DiffReview({
  segments,
  onApply,
  applying,
  applyLabel = "Apply accepted changes",
  dir,
}: {
  segments: DiffSegment[];
  onApply: (text: string, accepted: number, total: number) => void;
  applying?: boolean;
  applyLabel?: string;
  dir?: "ltr" | "rtl" | "auto";
}) {
  const changeIds = useMemo(() => segments.filter((s) => s.type === "change").map((s) => s.hunk!.id), [segments]);
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set(changeIds));
  const result = useMemo(() => applySegments(segments, accepted), [segments, accepted]);

  const toggle = (id: string) =>
    setAccepted((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!changeIds.length) {
    return <p className="text-sm text-muted-foreground">No changes proposed — the draft is already clean.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>
          {accepted.size}/{changeIds.length} changes accepted
        </span>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAccepted(new Set(changeIds))}>
          <Check /> Accept all
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAccepted(new Set())}>
          <X /> Reject all
        </Button>
      </div>
      <div dir={dir ?? "auto"} className="post-preview content-text rounded-lg border bg-muted/30 p-3 text-sm leading-relaxed">
        {segments.map((s, i) =>
          s.type === "equal" ? (
            <span key={i}>{s.text}</span>
          ) : (
            <button
              key={s.hunk!.id}
              type="button"
              onClick={() => toggle(s.hunk!.id)}
              title={accepted.has(s.hunk!.id) ? "Click to reject this change" : "Click to accept this change"}
              className="rounded px-0.5 text-start align-baseline outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {s.hunk!.before ? (
                <del className={cn("decoration-2", accepted.has(s.hunk!.id) ? "bg-destructive/15 text-destructive" : "no-underline")}>{s.hunk!.before}</del>
              ) : null}
              {s.hunk!.after ? (
                <ins className={cn("no-underline", accepted.has(s.hunk!.id) ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300" : "hidden")}>{s.hunk!.after}</ins>
              ) : null}
            </button>
          ),
        )}
      </div>
      <Button type="button" onClick={() => onApply(result, accepted.size, changeIds.length)} disabled={applying}>
        {applyLabel}
      </Button>
    </div>
  );
}
