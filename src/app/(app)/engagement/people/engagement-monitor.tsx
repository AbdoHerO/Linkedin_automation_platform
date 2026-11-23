import { ChevronDown, ChevronRight, MessageCircleReply, MessagesSquare, Radar, Reply, Sparkles, Unplug, UserPlus, Users } from "lucide-react";
import Link from "next/link";

import { IconBadge, Pill } from "@/components/app/kit";
import { BentoCard, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { UrlTabs } from "@/components/engagement/url-tabs";
import { ApifyCard } from "@/components/integrations/apify-card";
import { formatDateTime } from "@/components/leads/constants";
import { TabsContent } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { getApifyStatus } from "@/lib/integrations/apify";
import { cn } from "@/lib/utils";
import { getEngagementOverview, listEngagementImports } from "@/services/engagement-monitor";

import { ApifyFetchForm } from "./apify-fetch-form";
import { EngagementImportForm } from "./engagement-import-form";
import { SourceBadge, StageBadge, TIER_LABELS, TIER_TONES } from "./stage-badge";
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

  return (
    <section className="space-y-5 pt-2" aria-labelledby="from-your-posts">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <IconBadge icon={Radar} tone="teal" />
          <div className="min-w-0 flex-1">
            <h2 id="from-your-posts" className="font-heading text-2xl font-extrabold tracking-tight">
              Find people from your posts
            </h2>
            <p className="text-sm text-muted-foreground">Paste who liked or commented on one of your posts, then save the ones worth keeping.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Last 30 days">
          <span className="me-1 text-xs font-semibold text-muted-foreground">Last 30 days</span>
          <Pill tone="slate" icon={Users}>
            {overview.people.toLocaleString()} people reviewed
          </Pill>
          <Pill tone="green" icon={Sparkles}>
            {overview.tiers.PROSPECT.toLocaleString()} possible opportunities
          </Pill>
          <Pill tone="orange" icon={MessageCircleReply}>
            {overview.awaitingReply.toLocaleString()} awaiting your reply
          </Pill>
          <Pill tone="blue" icon={UserPlus}>
            {overview.leadsAdded.toLocaleString()} saved to People
          </Pill>
          <Pill tone="violet" icon={Reply}>
            {overview.threadChecks.toLocaleString()} threads checked
          </Pill>
        </div>
      </div>

      <UrlTabs
        defaultValue={tab}
        label="Find people from your posts"
        items={[
          { value: "engagers", label: "Who engaged", icon: <MessagesSquare /> },
          { value: "threads", label: "Threads you joined", icon: <Reply /> },
          { value: "apify", label: "Apify (optional)", icon: <Unplug /> },
        ]}
      >
        <TabsContent value="engagers">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
            <BentoCard icon={MessagesSquare} tone="teal" title="Who engaged with your post" subtitle="Grouped by fit: opportunity, peer, senior / mentor, other.">
              <EngagementImportForm ownerName={user.name} />
            </BentoCard>
            <BentoCard icon={Radar} tone="slate" title="Recent posts you checked" count={engagementImports.length || undefined}>
              {engagementImports.length ? (
                <ul className="space-y-1.5">
                  {engagementImports.map((imp) => (
                    <li key={imp.id}>
                      <Link href={`/engagement/${imp.id}`} className="group block rounded-2xl p-3 transition hover:bg-muted/60">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold group-hover:text-primary">{imp.kind === "ENGAGERS" ? "Likers & commenters" : "Comment thread"}</p>
                          <ChevronRight className="ms-auto size-4 text-muted-foreground/60 rtl:rotate-180" aria-hidden />
                        </div>
                        <p className="truncate text-xs text-muted-foreground" dir="auto">
                          {imp.postUrl ?? imp.postExcerpt ?? "Post not specified"}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <SourceBadge source={imp.source} />
                          <Pill tone="slate">
                            {imp.people} {imp.people === 1 ? "person" : "people"}
                          </Pill>
                          {imp.awaitingReply ? <Pill tone="orange">{imp.awaitingReply} awaiting reply</Pill> : null}
                          {imp.addedToCrm ? <Pill tone="blue">{imp.addedToCrm} saved</Pill> : null}
                          {imp.tiers
                            ? (Object.entries(imp.tiers) as Array<[string, number]>)
                                .filter(([, n]) => n > 0)
                                .map(([k, n]) => (
                                  <Pill key={k} tone={TIER_TONES[k] ?? "slate"}>
                                    {n} {TIER_LABELS[k]?.toLowerCase() ?? k}
                                  </Pill>
                                ))
                            : null}
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {imp.comments !== null ? `${imp.comments} comments · ` : ""}
                          {imp.tiers ? "" : "Not grouped yet · "}
                          {formatDateTime(imp.createdAt)}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">No post checked yet.</p>
              )}
            </BentoCard>
          </div>
        </TabsContent>

        <TabsContent value="threads" className="space-y-6">
          <BentoCard icon={Reply} tone="violet" title="Threads you joined" subtitle="Did the author answer your comment? Get the right moment and a reply to post.">
            <ThreadCheckForm />
          </BentoCard>
          {threads.length ? (
            <div className="space-y-3">
              <h3 className="font-heading text-lg font-bold tracking-tight">Recent thread checks</h3>
              {threads.map((t) =>
                t.thread ? (
                  <details key={t.id} className={cn(SURFACE, "group p-4")}>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                      <StageBadge stage={t.thread.stage.stage} />
                      <span className="font-semibold" dir="auto">
                        {t.thread.thread.postAuthor}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground" dir="auto">
                        “{t.thread.thread.myComment.slice(0, 80)}”
                      </span>
                      <span className="text-xs text-muted-foreground">checked {formatDateTime(t.createdAt)}</span>
                      <ChevronDown className="size-4 text-muted-foreground transition group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className={cn(SUBTLE, "mt-3 p-4")}>
                      <ThreadResult stage={t.thread.stage} draft={t.threadDraft} language={t.thread.thread.language} />
                    </div>
                  </details>
                ) : null,
              )}
              <p className="text-xs text-muted-foreground">The stage is computed when you check a thread: check again later for an updated window.</p>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="apify">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <ApifyCard status={apify} />
            <BentoCard icon={Unplug} tone="amber" title="Import engagement through Apify" subtitle="Third-party data, not the official LinkedIn API. Only for your own posts.">
              {apify.usable ? (
                <ApifyFetchForm ownerName={user.name} />
              ) : (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
                  Off: {apify.reasons.join(" ")} Pasting in &quot;Who engaged&quot; always works and costs nothing.
                </p>
              )}
            </BentoCard>
          </div>
        </TabsContent>
      </UrlTabs>
    </section>
  );
}
