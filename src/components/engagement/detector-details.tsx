import { CircleHelp, TriangleAlert } from "lucide-react";

import { DetectorPanel } from "@/components/app/detector-panel";
import { StatusBadge } from "@/components/app/status-badge";

import type { DetectorView, FlagView, NeedsInputView } from "./types";

/** Collapsed five-check panel for short texts (comments, replies, messages). */
export function DetectorDetails({ detector, title = "Five-check panel" }: { detector: DetectorView | null | undefined; title?: string }) {
  if (!detector) return null;
  return (
    <details className="group text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-muted-foreground select-none hover:text-foreground">
        <span>Human score</span>
        <span className="font-medium tabular-nums text-foreground">{detector.humanScore.toFixed(1)}</span>
        <StatusBadge status={detector.verdict} />
        <span className="group-open:hidden">· show checks</span>
      </summary>
      <div className="mt-2">
        <DetectorPanel summary={detector} title={title} compact />
      </div>
    </details>
  );
}

export function FlagList({ flags }: { flags: FlagView[] }) {
  if (!flags.length) return null;
  return (
    <ul className="space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-xs ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:ring-amber-500/20">
      {flags.map((f, i) => (
        <li key={`${f.name}-${i}`} className="flex gap-1.5">
          <TriangleAlert className="mt-0.5 size-3 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
          <span>
            <span className="font-semibold text-amber-800 dark:text-amber-300">{f.name}</span>
            <span className="text-muted-foreground"> — {f.fix}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Missing facts the owner must supply ({{placeholders}}) — never invented. */
export function NeedsInputList({ items }: { items: NeedsInputView[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:ring-amber-500/20">
      <p className="mb-1 flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
        <CircleHelp className="size-3.5" aria-hidden /> Fill these in before posting (never invented)
      </p>
      <ul className="space-y-0.5">
        {items.map((n) => (
          <li key={n.placeholder}>
            <code className="rounded bg-card px-1">{n.placeholder}</code> <span className="text-muted-foreground">{n.question}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
