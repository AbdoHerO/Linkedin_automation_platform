import { Info, MessagesSquare } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/app/states";
import { ApifyCard } from "@/components/integrations/apify-card";
import { formatDateTime } from "@/components/leads/constants";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { getApifyStatus } from "@/lib/integrations/apify";
import { getEngagementOverview, listEngagementImports } from "@/services/engagement-monitor";

import { ApifyFetchForm } from "./apify-fetch-form";
import { EngagementImportForm } from "./engagement-import-form";
import { SourceBadge, StageBadge, TIER_LABELS } from "./stage-badge";
import { ThreadCheckForm, ThreadResult } from "./thread-check-form";

const TABS = ["engagers", "threads", "apify"] as const;

export async function EngagementMonitor({ searchParams }: { searchParams: PageProps<"/engagement/people">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const requested = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const tab = (TABS as readonly string[]).includes(requested ?? "") ? (requested as (typeof TABS)[number]) : "engagers";

  const [overview, engagementImports, threads, apify] = await Promise.all([
    getEngagementOverview(user.id),
    listEngagementImports(user.id, { kinds: ["ENGAGERS", "COMMENT_THREAD"], take: 30 }),
    listEngagementImports(user.id, { kinds: ["MY_COMMENTS"], take: 10 }),
    getApifyStatus(user.id),
  ]);

  const tiles = [
    { label: "Imports (30 days)", value: overview.imports },
    { label: "People reviewed", value: overview.people },
    { label: "Prospects found", value: overview.tiers.PROSPECT },
    { label: "Comments awaiting your reply", value: overview.awaitingReply },
    { label: "Added to CRM", value: overview.leadsAdded },
    { label: "Thread checks", value: overview.threadChecks },
  ];

  return (
    <div className="space-y-6">
      <Alert>
        <Info />
        <AlertTitle>Where this data comes from</AlertTitle>
        <AlertDescription>
          This app has no LinkedIn permission to read engagers, comments or post analytics (those need partner APIs such as r_member_postAnalytics or the
          Community Management API). Paste what you see on your own posts. The optional Apify integration is third-party data, not official LinkedIn API.
        </AlertDescription>
      </Alert>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <Card key={t.label} size="sm">
            <CardContent className="space-y-1">
              <p className="text-xs text-muted-foreground">{t.label}</p>
              <p className="text-2xl font-semibold">{t.value.toLocaleString()}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue={tab}>
        <TabsList>
          <TabsTrigger value="engagers">Engagers & comments</TabsTrigger>
          <TabsTrigger value="threads">Thread monitor</TabsTrigger>
          <TabsTrigger value="apify">Apify (optional)</TabsTrigger>
        </TabsList>

        <TabsContent value="engagers" className="space-y-6 pt-2">
          <Card>
            <CardHeader>
              <CardTitle>Add engagement from your post</CardTitle>
              <CardDescription>
                Paste likers/commenters or a comment thread. You then get an ICP breakdown (peer / aspirational / prospect), comments that still need
                your reply, and one-click &quot;Add to CRM&quot; for the people worth tracking.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EngagementImportForm ownerName={user.name} />
            </CardContent>
          </Card>
          <section className="space-y-3">
            <h2 className="font-heading text-lg font-semibold">Recent imports</h2>
            {engagementImports.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {engagementImports.map((imp) => (
                  <Link key={imp.id} href={`/engagement/${imp.id}`} className="rounded-xl border p-4 transition-colors hover:bg-muted/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{imp.kind === "ENGAGERS" ? "Engagers" : "Comment thread"}</p>
                      <SourceBadge source={imp.source} />
                    </div>
                    <p className="mt-1 truncate text-sm text-muted-foreground">{imp.postUrl ?? imp.postExcerpt ?? "Post not specified"}</p>
                    <p className="mt-2 text-sm">
                      {imp.people} {imp.people === 1 ? "person" : "people"}
                      {imp.comments !== null ? ` · ${imp.comments} comments` : ""}
                      {imp.awaitingReply ? ` · ${imp.awaitingReply} awaiting your reply` : ""}
                      {imp.addedToCrm ? ` · ${imp.addedToCrm} in CRM` : ""}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {imp.tiers
                        ? (Object.entries(imp.tiers) as Array<[string, number]>)
                            .filter(([, n]) => n > 0)
                            .map(([k, n]) => `${n} ${TIER_LABELS[k]?.toLowerCase() ?? k}`)
                            .join(" · ")
                        : "Not analysed yet"}{" "}
                      · {formatDateTime(imp.createdAt)}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState icon={MessagesSquare} title="No engagement imported yet" description="Paste the likers or comments of one of your posts above." />
            )}
          </section>
        </TabsContent>

        <TabsContent value="threads" className="space-y-6 pt-2">
          <Card>
            <CardHeader>
              <CardTitle>Thread monitor</CardTitle>
              <CardDescription>
                Did the author answer a comment you left on their post? Paste both to get the follow-up window and a reply you can post yourself.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ThreadCheckForm />
            </CardContent>
          </Card>
          {threads.length ? (
            <section className="space-y-3">
              <h2 className="font-heading text-lg font-semibold">Recent thread checks</h2>
              <p className="text-sm text-muted-foreground">Stages are computed when you check a thread; check again later for an updated window.</p>
              <div className="space-y-3">
                {threads.map((t) =>
                  t.thread ? (
                    <details key={t.id} className="rounded-xl border p-4">
                      <summary className="flex cursor-pointer flex-wrap items-center gap-2">
                        <StageBadge stage={t.thread.stage.stage} />
                        <span className="font-medium" dir="auto">
                          {t.thread.thread.postAuthor}
                        </span>
                        <span className="truncate text-sm text-muted-foreground" dir="auto">
                          “{t.thread.thread.myComment.slice(0, 80)}”
                        </span>
                        <span className="ms-auto text-xs text-muted-foreground">checked {formatDateTime(t.createdAt)}</span>
                      </summary>
                      <div className="mt-3">
                        <ThreadResult stage={t.thread.stage} draft={t.threadDraft} language={t.thread.thread.language} />
                      </div>
                    </details>
                  ) : null,
                )}
              </div>
            </section>
          ) : null}
        </TabsContent>

        <TabsContent value="apify" className="space-y-6 pt-2">
          <ApifyCard status={apify} />
          <Card>
            <CardHeader>
              <CardTitle>Fetch engagement via Apify</CardTitle>
              <CardDescription>Third-party data, not official LinkedIn API. Only for your own posts.</CardDescription>
            </CardHeader>
            <CardContent>
              {apify.usable ? (
                <ApifyFetchForm ownerName={user.name} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Unavailable: {apify.reasons.join(" ")} Pasting engagement in the first tab always works and costs nothing.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
