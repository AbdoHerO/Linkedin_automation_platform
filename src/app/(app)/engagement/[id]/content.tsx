import { Info, TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/app/states";
import { formatDateTime } from "@/components/leads/constants";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { APIFY_DATA_LABEL } from "@/lib/integrations/apify";
import { getDefaultIcp, getEngagementImport, readAnalysis, readItems } from "@/services/engagement-monitor";

import { SourceBadge, TIER_LABELS } from "../people/stage-badge";
import { EngagerRoster, type RosterRow } from "./engager-roster";
import { AnalyzeForm, DeleteImportButton } from "./import-actions";

export async function EngagementImportContent({ params }: { params: PageProps<"/engagement/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let row: Awaited<ReturnType<typeof getEngagementImport>>;
  try {
    row = await getEngagementImport(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  if (row.kind === "MY_COMMENTS") notFound();
  const defaultIcp = await getDefaultIcp(user.id);
  const items = readItems(row.items);
  const analysis = readAnalysis(row.analysis);
  const byIndex = new Map(analysis?.engagers.map((a) => [a.index, a]) ?? []);
  const rows: RosterRow[] = items.engagers.map((e) => {
    const a = byIndex.get(e.index);
    return {
      index: e.index,
      name: e.name,
      headline: e.headline,
      type: e.type,
      comment: e.comment,
      profileUrl: e.profileUrl,
      leadId: e.leadId ?? null,
      tier: a?.tier ?? null,
      reason: a?.reason ?? null,
      signal: a?.signal ?? null,
      followUp: a?.followUp ?? null,
      followUpNote: a?.followUpNote ?? null,
    };
  });
  const total = items.engagers.length;
  const title = row.kind === "ENGAGERS" ? "Engagers on your post" : "Comment thread on your post";

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SourceBadge source={row.source} />
            <span>{formatDateTime(row.createdAt)}</span>
            {row.postUrl ? (
              <a href={row.postUrl} target="_blank" rel="noopener noreferrer" className="truncate underline-offset-4 hover:underline">
                {row.postUrl}
              </a>
            ) : null}
          </span>
        }
        actions={<DeleteImportButton importId={row.id} />}
      />

      {row.source === "APIFY" ? (
        <Alert>
          <TriangleAlert />
          <AlertTitle>{APIFY_DATA_LABEL}</AlertTitle>
          <AlertDescription>
            Fetched through third-party Apify actors from public pages
            {items.apify ? ` on ${formatDateTime(items.apify.fetchedAt)} (about $${items.apify.estimatedCostUsd.toFixed(2)}, ${items.apify.runs} run${items.apify.runs === 1 ? "" : "s"})` : ""}. It
            may be incomplete or out of date. Delete it when you no longer need it.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Fit with who you want to reach</CardTitle>
          <CardDescription>
            Opportunity, peer, senior / mentor or other: judged only from each person&apos;s headline and comment against who you want to reach. No DMs or outreach lists are
            produced.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {analysis ? (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                {(["PROSPECT", "PEER", "ASPIRATIONAL", "OTHER"] as const).map((tier) => (
                  <div key={tier} className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">{TIER_LABELS[tier]}</p>
                    <p className="text-2xl font-semibold">{analysis.tiers[tier]}</p>
                    <p className="text-xs text-muted-foreground">{total ? `${Math.round((analysis.tiers[tier] / total) * 100)}% of ${total}` : ""}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm">{analysis.summary}</p>
              <p className="text-xs text-muted-foreground">Compared with: {analysis.icpUsed}</p>
              {analysis.commentThemes.length ? (
                <div className="space-y-1">
                  <p className="text-sm font-medium">Comment themes</p>
                  <div className="flex flex-wrap gap-2">
                    {analysis.commentThemes.map((t) => (
                      <Badge key={t.theme} variant="secondary">
                        {t.theme} · {t.count}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
              {analysis.warnings.length ? (
                <Alert>
                  <Info />
                  <AlertDescription>
                    <ul className="list-disc ps-4">
                      {analysis.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : null}
              <details>
                <summary className="cursor-pointer text-sm text-muted-foreground">Run the analysis again</summary>
                <div className="pt-3">
                  <AnalyzeForm importId={row.id} defaultIcp={defaultIcp} analysed people={total} />
                </div>
              </details>
            </>
          ) : (
            <AnalyzeForm importId={row.id} defaultIcp={defaultIcp} analysed={false} people={total} />
          )}
        </CardContent>
      </Card>

      {items.comments && items.stats ? (
        <Card>
          <CardHeader>
            <CardTitle>Comments and replies</CardTitle>
            <CardDescription>
              {items.stats.topLevel} comments · {items.stats.replies} replies · {items.stats.uniqueCommenters} people · {items.stats.ownerReplies} of your replies ·{" "}
              {items.stats.awaitingReply.length} awaiting your reply
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.comments.map((c) => {
              const awaiting = items.stats!.awaitingReply.includes(c.index);
              return (
                <div key={c.index} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium" dir="auto">
                      {c.author.name}
                    </span>
                    {c.author.headline ? (
                      <span className="text-xs text-muted-foreground" dir="auto">
                        {c.author.headline}
                      </span>
                    ) : null}
                    {c.isOwner ? <Badge variant="outline">You</Badge> : null}
                    {awaiting ? <Badge className="border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300">Awaiting your reply</Badge> : null}
                  </div>
                  <p className="content-text text-sm whitespace-pre-wrap" dir="auto">
                    {c.text}
                  </p>
                  {c.replies.length ? (
                    <div className="space-y-2 border-s-2 ps-3">
                      {c.replies.map((r) => (
                        <div key={r.index} className="text-sm">
                          <span className="font-medium" dir="auto">
                            {r.author.name}
                          </span>
                          {r.isOwner ? (
                            <Badge variant="outline" className="ms-2">
                              You
                            </Badge>
                          ) : null}
                          <p className="content-text whitespace-pre-wrap text-muted-foreground" dir="auto">
                            {r.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">Reply on LinkedIn yourself; the Replies tab drafts replies for you.</p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>People ({total})</CardTitle>
          <CardDescription>
            &quot;Save to People&quot; adds someone to your People list only when you click it. Nobody is messaged, invited or followed automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EngagerRoster importId={row.id} rows={rows} />
          {items.skipped?.length ? (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted-foreground">{items.skipped.length} pasted line(s) were skipped</summary>
              <ul className="mt-2 list-disc ps-5 text-muted-foreground">
                {items.skipped.slice(0, 50).map((s, i) => (
                  <li key={i}>
                    {s.line ? `Line ${s.line}` : s.block ? `Block ${s.block}` : "Item"}: {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
