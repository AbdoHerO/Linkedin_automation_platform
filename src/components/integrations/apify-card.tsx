"use client";

import { ShieldAlert } from "lucide-react";
import { useState } from "react";

import { recordApifyReviewAction, setApifyEnabledAction } from "@/app/(app)/engagement/people/apify-actions";
import { PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import type { ApifyStatusView } from "@/lib/integrations/apify";

const STATUS_LABEL: Record<string, string> = {
  OPERATIONAL: "Enabled",
  NOT_CONFIGURED: "Disabled",
  PERMISSION_RESTRICTED: "Compliance review required",
  CREDENTIALS_MISSING: "APIFY_TOKEN missing",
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Apify (optional, third-party)</CardTitle>
        <CardDescription>
          Read-only fetches of likers, commenters and comment threads through third-party Apify actors. {status.dataLabel}. Disabled by default.
        </CardDescription>
        <CardAction>
          <StatusBadge status={status.status} label={STATUS_LABEL[status.status] ?? status.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-5">
        <Alert>
          <ShieldAlert />
          <AlertTitle>Compliance and privacy</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-1 ps-4">
              <li>
                These actors scrape public LinkedIn pages without a login. This is not LinkedIn&apos;s official API, and LinkedIn&apos;s User Agreement restricts
                scraping. Get legal review before relying on it.
              </li>
              <li>Engagers are third parties (personal data under GDPR). Use it only on your own posts, keep what you need, and delete imports you don&apos;t.</li>
              <li>Nothing fetched is ever used to message, invite or follow anyone automatically.</li>
            </ul>
          </AlertDescription>
        </Alert>

        <div className="space-y-2">
          <p className="text-sm font-medium">Cost (Apify pricing as documented by the skill authors — verify on apify.com)</p>
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Use</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead className="text-end">Per 1,000 results</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {status.actors.map((a) => (
                  <TableRow key={a.key}>
                    <TableCell>{a.label}</TableCell>
                    <TableCell className="font-mono text-xs break-all whitespace-normal">{a.actor}</TableCell>
                    <TableCell className="text-end tabular-nums">${a.pricePerThousandUsd}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">
            About $0.25 for 50 engagers and $1.00 for 200. Each fetch is capped (200 engagers, 100 comments) and never retried automatically, so a
            timeout cannot bill twice. Apify advertises a $5/month free credit.
          </p>
        </div>

        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">APIFY_TOKEN</dt>
            <dd>{status.tokenConfigured ? "Configured on the server (never shown)" : "Not configured — add it to .env.local / your host's environment"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Compliance review</dt>
            <dd>{status.complianceReviewedAt ? `Recorded ${status.complianceReviewedAt.slice(0, 10)}` : "Not recorded"}</dd>
          </div>
          {status.lastCheckedAt ? (
            <div>
              <dt className="text-muted-foreground">Last call</dt>
              <dd>
                {status.lastCheckedAt.slice(0, 16).replace("T", " ")} UTC{status.lastError ? ` — ${status.lastError}` : " — OK"}
              </dd>
            </div>
          ) : null}
        </dl>

        <form
          className="space-y-3 rounded-lg border p-4"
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
          <Field>
            <FieldLabel htmlFor="apify-notes">Review notes</FieldLabel>
            <Textarea
              id="apify-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="What you checked and decided: which actors, which posts (own posts only), budget, retention, legal advice…"
            />
            <FieldDescription>Required (20+ characters) to record a review. Withdrawing the review also disables the integration.</FieldDescription>
          </Field>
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
      </CardContent>
      <CardFooter className="justify-between gap-3 border-t pt-4">
        <Label htmlFor="apify-enabled" className="text-sm">
          Enable Apify fetches
        </Label>
        <Switch
          id="apify-enabled"
          checked={status.enabled}
          disabled={toggle.pending || (!status.enabled && !canEnable)}
          onCheckedChange={(v) => void toggle.run(v)}
          aria-describedby="apify-enable-hint"
        />
      </CardFooter>
      {!canEnable && !status.enabled ? (
        <p id="apify-enable-hint" className="px-4 pb-4 text-xs text-muted-foreground">
          Enabling requires APIFY_TOKEN and a recorded compliance review.
        </p>
      ) : null}
    </Card>
  );
}
