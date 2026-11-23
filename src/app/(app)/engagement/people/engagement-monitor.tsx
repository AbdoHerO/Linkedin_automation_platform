import { Info, MessagesSquare, Radar, Reply, Unplug } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/app/states";
import { UrlTabs } from "@/components/engagement/url-tabs";
import { ApifyCard } from "@/components/integrations/apify-card";
import { formatDateTime } from "@/components/leads/constants";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { getApifyStatus } from "@/lib/integrations/apify";
import { getEngagementOverview, listEngagementImports } from "@/services/engagement-monitor";

import { ApifyFetchForm } from "./apify-fetch-form";
import { EngagementImportForm } from "./engagement-import-form";
import { SourceBadge, StageBadge, TIER_LABELS } from "./stage-badge";
import { ThreadCheckForm, ThreadResult } from "./thread-check-form";

const TABS = ["engagers", "threads", "apify"] as const;

/**
 * People → "From your posts" (the former Engagement Monitor): who engaged with your own posts and
 * which threads you joined deserve a follow-up. Pasted data, or the optional, off-by-default Apify import.
 */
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

  const stats = [
    { label: "people reviewed", value: overview.people },
    { label: "possible opportunities", value: overview.tiers.PROSPECT },
    { label: "comments awaiting your reply", value: overview.awaitingReply },
    { label: "saved to People", value: overview.leadsAdded },
    { label: "threads checked", value: overview.threadChecks },
  ];

  return (
    <section className="space-y-4 border-t pt-6" aria-labelledby="from-your-posts">
      <div className="space-y-1">
        <h2 id="from-your-posts" className="flex items-center gap-2 text-lg font-semibold">
          <Radar className="size-5" /> Find people from your posts
        </h2>
        <p className="text-sm text-muted-foreground">
          Paste who liked or commented on one of your posts: you see who fits the people you want to reach, which comments still need your reply, and you save
          the ones worth keeping with one click. Last 30 days: {stats.map((s) => `${s.value.toLocaleString()} ${s.label}`).join(" · ")}.
        </p>
      </div>

      <Alert>
        <Info />
        <AlertTitle>Where this data comes from</AlertTitle>
        <AlertDescription>
          LinkedIn does not let this app read who engaged with your posts. Paste what you see on LinkedIn. The optional Apify import is third-party data, not the
          official LinkedIn API, and it is off until you turn it on.
        </AlertDescription>
      </Alert>

      <UrlTabs
        defaultValue={tab}
        items={[
          { value: "engagers", label: "Who engaged", icon: <MessagesSquare /> },
          { value: "threads", label: "Threads you joined", icon: <Reply /> },
          { value: "apify", label: "Apify (optional)", icon: <Unplug /> },
        ]}
      >
        <TabsContent value="engagers" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Who engaged with your post</CardTitle>
              <CardDescription>
                Paste the likers and commenters, or the comment thread. Claude groups them (opportunity, peer, senior / mentor, other) against the people you
                want to reach, and you save the ones worth following up.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EngagementImportForm ownerName={user.name} />
            </CardContent>
          </Card>
          <div className="space-y-3">
            <h3 className="font-heading font-semibold">Recent posts you checked</h3>
            {engagementImports.length ? (
              <div className="grid gap-3 md:grid-cols-2">
                {engagementImports.map((imp) => (
                  <Link key={imp.id} href={`/engagement/${imp.id}`} className="rounded-xl border p-4 transition-colors hover:bg-muted/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{imp.kind === "ENGAGERS" ? "Likers & commenters" : "Comment thread"}</p>
                      <SourceBadge source={imp.source} />
                    </div>
                    <p className="mt-1 truncate text-sm text-muted-foreground">{imp.postUrl ?? imp.postExcerpt ?? "Post not specified"}</p>
                    <p className="mt-2 text-sm">
                      {imp.people} {imp.people === 1 ? "person" : "people"}
                      {imp.comments !== null ? ` · ${imp.comments} comments` : ""}
                      {imp.awaitingReply ? ` · ${imp.awaitingReply} awaiting your reply` : ""}
                      {imp.addedToCrm ? ` · ${imp.addedToCrm} saved to People` : ""}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {imp.tiers
                        ? (Object.entries(imp.tiers) as Array<[string, number]>)
                            .filter(([, n]) => n > 0)
                            .map(([k, n]) => `${n} ${TIER_LABELS[k]?.toLowerCase() ?? k}`)
                            .join(" · ")
                        : "Not grouped yet"}{" "}
                      · {formatDateTime(imp.createdAt)}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState icon={MessagesSquare} title="No post checked yet" description="Paste the likers or the comments of one of your posts above." />
            )}
          </div>
        </TabsContent>

        <TabsContent value="threads" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Threads you joined</CardTitle>
              <CardDescription>
                Did the author answer a comment you left on their post? Paste both: you get the right moment to follow up and a reply you post yourself.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ThreadCheckForm />
            </CardContent>
          </Card>
          {threads.length ? (
            <div className="space-y-3">
              <h3 className="font-heading font-semibold">Recent thread checks</h3>
              <p className="text-sm text-muted-foreground">The stage is computed when you check a thread; check again later for an updated window.</p>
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
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="apify" className="space-y-6">
          <ApifyCard status={apify} />
          <Card>
            <CardHeader>
              <CardTitle>Import engagement through Apify</CardTitle>
              <CardDescription>Third-party data, not the official LinkedIn API. Only for your own posts.</CardDescription>
            </CardHeader>
            <CardContent>
              {apify.usable ? (
                <ApifyFetchForm ownerName={user.name} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Off: {apify.reasons.join(" ")} Pasting in &quot;Who engaged&quot; always works and costs nothing.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </UrlTabs>
    </section>
  );
}
