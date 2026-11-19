import { ArrowRight } from "lucide-react";

import { CopyButton } from "@/components/app/copy-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProfileAnalysisView } from "@/services/profile";

/** li-profile: "if the rewrite gets to 88 and not 98, say 88, and say what the remaining points need". */
export function RescoreCard({ analysis, recommendationTemplate }: { analysis: ProfileAnalysisView; recommendationTemplate: string }) {
  const detail = analysis.rescoreDetail;
  if (!detail) return null;
  const improved = detail.items.filter((i) => i.after > i.before);
  const needsRecommendations = detail.remaining.some((r) => r.id === "recommendations");

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Honest re-score: {detail.before} <ArrowRight className="inline size-4" /> {detail.total}/100
        </CardTitle>
        <CardDescription>
          Estimated if you paste the rewrites. Recommendations, a real banner image, your photo, posting activity and contact details cannot be created by a rewrite, so
          they keep their current score.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {improved.length ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">What the rewrites change</p>
            <ul className="space-y-1 text-sm">
              {improved.map((item) => (
                <li key={item.id} className="flex flex-wrap gap-x-2">
                  <span className="font-medium">{item.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {item.before} → {item.after}/{item.points}
                  </span>
                  {item.note ? <span className="text-muted-foreground">· {item.note}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {detail.remaining.length ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">What the remaining {100 - detail.total} points need</p>
            <ul className="space-y-1 text-sm">
              {detail.remaining.map((item) => (
                <li key={item.id}>
                  <span className="font-medium">{item.label}</span> <span className="tabular-nums text-muted-foreground">(-{item.missing})</span>: {item.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {needsRecommendations ? (
          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Recommendation request (send it yourself)</p>
              <CopyButton text={recommendationTemplate} label="Copy" />
            </div>
            <pre className="whitespace-pre-wrap text-xs text-muted-foreground">{recommendationTemplate}</pre>
            <p className="text-[11px] text-muted-foreground">Template from linkedin-skills (profile optimizer). Ask for specifics; offer to draft bullets.</p>
          </div>
        ) : null}
        {analysis.needsInput.length ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Facts only you can supply</p>
            <ul className="list-disc space-y-0.5 ps-5 text-sm">
              {analysis.needsInput.map((n) => (
                <li key={n.placeholder}>
                  <code>{n.placeholder}</code>: {n.question}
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
      </CardContent>
    </Card>
  );
}
