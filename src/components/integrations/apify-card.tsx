"use client";

import { Radar, ShieldAlert } from "lucide-react";
import { useState } from "react";

import { recordApifyReviewAction, setApifyEnabledAction } from "@/app/(app)/engagement/people/apify-actions";
import { PendingButton } from "@/components/app/form-controls";
import { IconBadge, Pill, type Tone } from "@/components/app/kit";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import type { ApifyStatusView } from "@/lib/integrations/apify";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  OPERATIONAL: { label: "Enabled", tone: "green" },
  NOT_CONFIGURED: { label: "Disabled", tone: "slate" },
  PERMISSION_RESTRICTED: { label: "Compliance review required", tone: "orange" },
  CREDENTIALS_MISSING: { label: "Token missing", tone: "amber" },
};

/**
 * Optional Apify integration card. Mount it in a Server Component with:
 *   <ApifyCard status={await getApifyStatus(user.id)} />
 * The token never reaches the browser; only "configured / missing" does.
 */
export function ApifyCard({ status }: { status: ApifyStatusView }) {
  const [reviewed, setReviewed] = useState(Boolean(status.complianceReviewedAt));
  const [notes, setNotes] = useState(status.complianceNotes ?? "");
  const review = useServerAction(recordApifyReviewAction);
  const toggle = useServerAction(setApifyEnabledAction, { success: (d) => (d.enabled ? "Apify enabled" : "Apify disabled") });
  const canEnable = status.tokenConfigured && Boolean(status.complianceReviewedAt);
  const badge = STATUS[status.status] ?? { label: status.status, tone: "slate" as Tone };

  return (
    <Card className="gap-0">
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <IconBadge icon={Radar} tone="orange" size="sm" />
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-[1.05rem] leading-snug font-bold tracking-tight">Apify (optional, third-party)</h2>
            <p className="text-sm text-muted-foreground">Read-only fetches of likers, commenters and comment threads. {status.dataLabel}. Off by default.</p>
          </div>
          <Pill tone={badge.tone}>{badge.label}</Pill>
        </div>

        <div className="flex gap-3 rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-950 ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/20">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
          <div className="space-y-1">
            <p className="font-semibold">Compliance and privacy</p>
            <ul className="list-disc space-y-0.5 ps-4 text-xs">
              <li>These actors scrape public LinkedIn pages without a login. This is not LinkedIn&apos;s official API, and LinkedIn&apos;s User Agreement restricts scraping. Get legal review before relying on it.</li>
              <li>Engagers are third parties (personal data under GDPR). Use it only on your own posts, keep what you need, and delete imports you don&apos;t.</li>
              <li>Nothing fetched is ever used to message, invite or follow anyone automatically.</li>
            </ul>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold">Cost per 1,000 results</p>
          <ul className="space-y-1.5">
            {status.actors.map((a) => (
              <li key={a.key} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-xl bg-muted/40 px-3 py-2 text-sm dark:bg-white/[0.03]">
                <span className="font-medium">{a.label}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{a.actor}</span>
                <Pill tone="green" className="tabular-nums">
                  ${a.pricePerThousandUsd}
                </Pill>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">About $0.25 for 50 engagers and $1.00 for 200 (verify on apify.com). Each fetch is capped and never retried automatically.</p>
        </div>

        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-muted/40 p-3 dark:bg-white/[0.03]">
            <dt className="text-xs text-muted-foreground">Apify token</dt>
            <dd className="font-medium">{status.tokenConfigured ? "Configured (never shown)" : "Not configured"}</dd>
          </div>
          <div className="rounded-xl bg-muted/40 p-3 dark:bg-white/[0.03]">
            <dt className="text-xs text-muted-foreground">Compliance review</dt>
            <dd className="font-medium">{status.complianceReviewedAt ? `Recorded ${status.complianceReviewedAt.slice(0, 10)}` : "Not recorded"}</dd>
          </div>
          {status.lastCheckedAt ? (
            <div className="rounded-xl bg-muted/40 p-3 dark:bg-white/[0.03]">
              <dt className="text-xs text-muted-foreground">Last call</dt>
              <dd className="font-medium">
                {status.lastCheckedAt.slice(0, 16).replace("T", " ")} UTC{status.lastError ? ` — ${status.lastError}` : " — OK"}
              </dd>
            </div>
          ) : null}
        </dl>

        <form
          className="space-y-3 rounded-2xl p-4 ring-1 ring-black/[0.06] dark:ring-white/10"
          onSubmit={(e) => {
            e.preventDefault();
            void review.run({ reviewed, notes });
          }}
        >
          <div className="flex items-start gap-2">
            <Checkbox id="apify-reviewed" checked={reviewed} onCheckedChange={(v) => setReviewed(v === true)} />
            <Label htmlFor="apify-reviewed" className="leading-snug font-normal">
              I reviewed the data access, cost, privacy implications and compliance of using Apify for my own account.
            </Label>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apify-notes">Review notes</Label>
            <Textarea
              id="apify-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="What you checked and decided: which actors, which posts (own posts only), budget, retention, legal advice… (20+ characters)"
            />
          </div>
          <PendingButton type="submit" size="sm" variant="outline" pending={review.pending} disabled={!reviewed && !status.complianceReviewedAt}>
            {reviewed ? "Save compliance review" : status.complianceReviewedAt ? "Withdraw review" : "Check the box to record a review"}
          </PendingButton>
        </form>

        {!status.usable && status.reasons.length ? (
          <ul className="list-disc space-y-0.5 ps-5 text-sm text-muted-foreground">
            {status.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 px-4 py-3 dark:bg-white/[0.04]">
          <div>
            <Label htmlFor="apify-enabled" className="text-sm font-semibold">
              Enable Apify fetches
            </Label>
            {!canEnable && !status.enabled ? (
              <p id="apify-enable-hint" className="text-xs text-muted-foreground">
                Needs an Apify token (Settings → API keys) and a recorded compliance review.
              </p>
            ) : null}
          </div>
          <Switch
            id="apify-enabled"
            checked={status.enabled}
            disabled={toggle.pending || (!status.enabled && !canEnable)}
            onCheckedChange={(v) => void toggle.run(v)}
            aria-describedby={!canEnable && !status.enabled ? "apify-enable-hint" : undefined}
          />
        </div>
      </CardContent>
    </Card>
  );
}
