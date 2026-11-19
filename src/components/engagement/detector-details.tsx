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
    <ul className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs">
      {flags.map((f, i) => (
        <li key={`${f.name}-${i}`}>
          <span className="font-medium text-amber-700 dark:text-amber-400">{f.name}</span>
          <span className="text-muted-foreground"> — {f.fix}</span>
        </li>
      ))}
    </ul>
  );
}

/** Missing facts the owner must supply ({{placeholders}}) — never invented. */
export function NeedsInputList({ items }: { items: NeedsInputView[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2 text-xs">
      <p className="mb-1 font-medium">Fill these in before posting (never invented):</p>
      <ul className="space-y-0.5">
        {items.map((n) => (
          <li key={n.placeholder}>
            <code className="rounded bg-muted px-1">{n.placeholder}</code> <span className="text-muted-foreground">{n.question}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
