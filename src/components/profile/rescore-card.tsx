import { ChevronDown, MessageSquareQuote, Target } from "lucide-react";

import { CopyButton } from "@/components/app/copy-button";
import { Pill } from "@/components/app/kit";
import type { ProfileAnalysisView } from "@/services/profile";

import { ProfileCard } from "./profile-card";

/** li-profile: "if the rewrite gets to 88 and not 98, say 88, and say what the remaining points need". */
export function RescoreCard({ analysis, recommendationTemplate }: { analysis: ProfileAnalysisView; recommendationTemplate: string }) {
  const detail = analysis.rescoreDetail;
  if (!detail) return null;
  const improved = detail.items.filter((i) => i.after > i.before);
  const needsRecommendations = detail.remaining.some((r) => r.id === "recommendations");
  const left = 100 - detail.total;

  return (
    <ProfileCard icon={Target} tone="amber" title={left > 0 ? `What the last ${left} points need` : "Beyond the rewrites"} hint="Things a rewrite cannot create: only you can add them.">
      {improved.length ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">What the rewrites change</p>
          <ul className="flex flex-wrap gap-1.5">
            {improved.map((item) => (
              <li key={item.id} title={item.note || undefined}>
                <Pill tone="green" className="tabular-nums">
                  {item.label} {item.before} → {item.after}/{item.points}
                </Pill>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {detail.remaining.length ? (
        <ul className="divide-y divide-border/70">
          {detail.remaining.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
              <Pill tone="red" className="mt-0.5 shrink-0 tabular-nums">
                -{item.missing}
              </Pill>
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{item.label}</p>
                <p className="text-muted-foreground">{item.reason}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {needsRecommendations ? (
        <details className="group rounded-2xl bg-muted/50 dark:bg-white/[0.03]">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <MessageSquareQuote className="size-4 text-amber-600 dark:text-amber-300" aria-hidden />
            Recommendation request (send it yourself)
            <ChevronDown className="ms-auto size-4 text-muted-foreground transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-2 px-3.5 pb-3.5">
            <pre className="text-xs whitespace-pre-wrap text-muted-foreground">{recommendationTemplate}</pre>
            <CopyButton text={recommendationTemplate} label="Copy" />
          </div>
        </details>
      ) : null}

      {analysis.needsInput.length ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">Facts only you can supply</p>
          <ul className="space-y-1.5 text-sm">
            {analysis.needsInput.map((n) => (
              <li key={n.placeholder} className="flex flex-wrap items-baseline gap-2">
                <code className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">{n.placeholder}</code>
                <span dir="auto">{n.question}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {analysis.notes.length ? (
        <ul className="list-disc space-y-0.5 ps-5 text-xs text-muted-foreground">
          {analysis.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </ProfileCard>
  );
}
