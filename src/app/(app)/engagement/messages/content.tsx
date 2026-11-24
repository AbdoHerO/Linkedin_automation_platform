import { History, Inbox, ListOrdered, Send, Users } from "lucide-react";
import Link from "next/link";

import { EmptyState, ErrorState } from "@/components/app/states";
import { BentoCard, GroupTitle, PersonLine, SURFACE } from "@/components/engagement/bento";
import { BUCKET_GUIDANCE, BucketBadge, BucketCounts } from "@/components/engagement/bucket-badge";
import { UrlTabs } from "@/components/engagement/url-tabs";
import { TabsContent } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { INBOX_BUCKET_ORDER, formatUtc } from "@/lib/engagement/formats";
import { AppError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { getInboxBatch, listInboxBatches, readInboxBatchMeta } from "@/services/inbox";
import { getMessagingPolicies, listLeadOptions, listMessageDrafts } from "@/services/messages";

import { BatchActions, ConversationCard } from "./conversation-card";
import { DmForm } from "./dm-form";
import { InboxImportForm } from "./inbox-import-form";
import { MessageDraftCard } from "./message-draft-card";
import { toConversationView, toMessageDraftView } from "./views";
import { configured } from "@/lib/config/credentials";

const QUICK_PICKS = 6;

function param(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length <= 64 ? value : null;
}

async function loadBatch(userId: string, batchId: string | null) {
  if (!batchId) return null;
  try {
    return await getInboxBatch(userId, batchId);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

/** Engagement → Messages: the former Inbox Assistant (triage, li-inbox) and DM assistant (connection notes, li-dm). */
export async function MessagesContent({ searchParams }: { searchParams: PageProps<"/engagement/messages">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const personId = param(params.person);
  const tab = params.tab === "dm" || personId ? "dm" : "triage";
  const batchId = param(params.batch);
  const focusId = param(params.focus);

  const [settings, batches, rows, drafts, leads, policies] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    listInboxBatches(user.id),
    loadBatch(user.id, batchId),
    listMessageDrafts(user.id),
    listLeadOptions(user.id),
    getMessagingPolicies(user.id),
  ]);
  // "Write connection note" from People: make sure that person is in the picker even beyond the 200 most recent.
  if (personId && !leads.some((l) => l.id === personId)) {
    const person = await db.lead.findFirst({ where: { id: personId, userId: user.id, deletedAt: null }, select: { id: true, fullName: true, jobTitle: true, company: true } });
    if (person) leads.unshift(person);
  }
  const language = settings?.defaultLanguage ?? "EN";
  const aiConfigured = (await configured.anthropic(user.id));
  const focused = drafts.find((d) => d.id === focusId) ?? null;
  const others = drafts.filter((d) => d.id !== focused?.id);

  return (
    <UrlTabs
      defaultValue={tab}
      label="Messages"
      items={[
        { value: "triage", label: "Sort my messages", icon: <Inbox /> },
        { value: "dm", label: "Write connection note", icon: <Send className="rtl:-scale-x-100" /> },
      ]}
    >
      <TabsContent value="triage">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
          <div className="min-w-0 space-y-6">
            <InboxImportForm defaultLanguage={language} ownerName={user.name} aiConfigured={aiConfigured} />
            {batchId ? (
              rows ? (
                <InboxBatchView rows={rows} />
              ) : (
                <ErrorState title="Import not found" description="It may belong to another account or was removed." />
              )
            ) : batches.length ? null : (
              <EmptyState icon={Inbox} title="Nothing sorted yet" description="Paste a few conversations above (or upload a .txt) to see which ones deserve a reply first." />
            )}
          </div>
          <aside className="space-y-6">
            <BentoCard icon={History} tone="violet" title="Earlier imports" count={batches.length || undefined}>
              {batches.length ? (
                <ul className="space-y-1.5">
                  {batches.map((b) => {
                    const active = b.batchId === batchId;
                    return (
                      <li key={b.batchId}>
                        <Link
                          href={`/engagement/messages?batch=${b.batchId}`}
                          scroll={false}
                          aria-current={active ? "page" : undefined}
                          className={cn("block rounded-2xl p-3 transition hover:bg-muted/60", active && "bg-primary/10 ring-1 ring-primary/30 hover:bg-primary/10")}
                        >
                          <p className="text-sm font-semibold">
                            {b.total} conversation{b.total === 1 ? "" : "s"}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatUtc(b.createdAt.toISOString(), false)} · {b.byStatus.REPLIED ?? 0} replied · {b.byStatus.ARCHIVED ?? 0} archived
                            {b.byStatus.NEW ? ` · ${b.byStatus.NEW} not triaged` : ""}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {INBOX_BUCKET_ORDER.filter((k) => b.counts[k]).map((k) => (
                              <BucketBadge key={k} bucket={k} count={b.counts[k]} />
                            ))}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">The conversations you sort are kept here.</p>
              )}
            </BentoCard>
          </aside>
        </div>
      </TabsContent>

      <TabsContent value="dm">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
          <div className="min-w-0 space-y-6">
            <DmForm key={personId ?? "none"} leads={leads} defaultLanguage={language} aiConfigured={aiConfigured} initialLeadId={personId} policies={policies} />
            {focused ? (
              <section className="space-y-3" aria-label="Your connection note">
                <GroupTitle title="Your connection note" />
                <MessageDraftCard draft={toMessageDraftView(focused)} defaultOpen />
              </section>
            ) : null}
            <section className="space-y-3" aria-label="Earlier notes and messages">
              <GroupTitle title="Earlier notes and messages" icon={History} count={others.length || undefined} />
              {others.length ? (
                others.map((d) => <MessageDraftCard key={d.id} draft={toMessageDraftView(d)} />)
              ) : !focused ? (
                <EmptyState icon={Send} title="No connection note yet" description="Who, the specific reason and what you want: you get the invite note, a first message and two follow-ups." />
              ) : null}
            </section>
          </div>
          <aside className="space-y-6">
            <BentoCard icon={Users} tone="blue" title="From People">
              {leads.length ? (
                <ul className="divide-y divide-border/70">
                  {leads.slice(0, QUICK_PICKS).map((l) => (
                    <li key={l.id} className="py-2.5 first:pt-0 last:pb-0">
                      <PersonLine
                        name={l.fullName}
                        role={[l.jobTitle, l.company].filter(Boolean).join(" · ") || null}
                        href={`/engagement/people/${l.id}`}
                        size={36}
                        trailing={
                          <Link
                            href={`/engagement/messages?tab=dm&person=${encodeURIComponent(l.id)}`}
                            aria-label={`Write connection note to ${l.fullName}`}
                            aria-current={l.id === personId ? "true" : undefined}
                            className={cn(
                              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.8rem] font-semibold transition",
                              l.id === personId ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary hover:bg-primary/15 dark:bg-primary/20",
                            )}
                          >
                            <Send className="size-3.5 rtl:-scale-x-100" aria-hidden /> Note
                          </Link>
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
                  Nobody saved yet.{" "}
                  <Link href="/engagement/people" className="font-semibold text-primary hover:underline">
                    Add a person
                  </Link>
                </p>
              )}
            </BentoCard>
          </aside>
        </div>
      </TabsContent>
    </UrlTabs>
  );
}

function InboxBatchView({ rows }: { rows: Awaited<ReturnType<typeof getInboxBatch>> }) {
  const views = rows.map((r) => toConversationView(r));
  const meta = readInboxBatchMeta(rows.find((r) => r.aiMetadata)?.aiMetadata ?? null);
  const counts: Record<string, number> = {};
  for (const v of views) if (v.bucket) counts[v.bucket] = (counts[v.bucket] ?? 0) + 1;
  const untriaged = views.filter((v) => !v.bucket);
  const spamOpen = views.filter((v) => v.bucket === "SPAM" && (v.status === "NEW" || v.status === "TRIAGED")).length;
  const batchId = rows[0].batchId;
  return (
    <section className="space-y-5" aria-label="Sorted conversations">
      <div className={cn(SURFACE, "space-y-4 p-5")}>
        <div className="flex flex-wrap items-center gap-2">
          <ListOrdered className="size-5 text-muted-foreground" aria-hidden />
          <h2 className="font-heading text-lg font-bold tracking-tight">
            {views.length} conversation{views.length === 1 ? "" : "s"}, in the order to answer
          </h2>
          <div className="ms-auto">
            <BatchActions batchId={batchId} spamOpen={spamOpen} untriaged={untriaged.length} language={meta?.language ?? "EN"} />
          </div>
        </div>
        <BucketCounts order={INBOX_BUCKET_ORDER} counts={counts} />
        {meta?.summary ? <p className="text-sm text-muted-foreground">{meta.summary}</p> : null}
        {meta?.notes.length ? (
          <ul className="list-disc ps-5 text-xs text-muted-foreground">
            {meta.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {INBOX_BUCKET_ORDER.map((bucket) => {
        const items = views.filter((v) => v.bucket === bucket);
        if (!items.length) return null;
        return (
          <div key={bucket} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <BucketBadge bucket={bucket} count={items.length} className="px-3 py-1 text-sm" />
              <p className="text-xs text-muted-foreground">{BUCKET_GUIDANCE[bucket]}</p>
            </div>
            {items.map((c) => (
              <ConversationCard key={c.id} conversation={c} />
            ))}
          </div>
        );
      })}
      {untriaged.length ? (
        <div className="space-y-3">
          <h3 className="font-heading text-base font-bold">Not triaged yet ({untriaged.length})</h3>
          {untriaged.map((c) => (
            <ConversationCard key={c.id} conversation={c} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
