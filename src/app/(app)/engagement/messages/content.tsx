import { History, Inbox, Send } from "lucide-react";
import Link from "next/link";

import { EmptyState, ErrorState } from "@/components/app/states";
import { BUCKET_GUIDANCE, BucketBadge, BucketCounts } from "@/components/engagement/bucket-badge";
import { INBOX_BUCKET_ORDER, formatUtc } from "@/lib/engagement/formats";
import { ManualSendNotice } from "@/components/engagement/notices";
import { UrlTabs } from "@/components/engagement/url-tabs";
import { TabsContent } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { getInboxBatch, listInboxBatches, readInboxBatchMeta } from "@/services/inbox";
import { getMessagingPolicies, listLeadOptions, listMessageDrafts } from "@/services/messages";

import { BatchActions, ConversationCard } from "./conversation-card";
import { DmForm } from "./dm-form";
import { InboxImportForm } from "./inbox-import-form";
import { MessageDraftCard } from "./message-draft-card";
import { toConversationView, toMessageDraftView } from "./views";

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
  const aiConfigured = features.anthropic();
  const focused = drafts.find((d) => d.id === focusId) ?? null;
  const others = drafts.filter((d) => d.id !== focused?.id);

  return (
    <UrlTabs
      defaultValue={tab}
      items={[
        { value: "triage", label: "Sort my messages", icon: <Inbox /> },
        { value: "dm", label: "Write connection note", icon: <Send /> },
      ]}
    >
      <TabsContent value="triage" className="space-y-6">
        <InboxImportForm defaultLanguage={language} ownerName={user.name} aiConfigured={aiConfigured} />
        {batchId ? rows ? <InboxBatchView rows={rows} /> : <ErrorState title="Import not found" description="It may belong to another account or was removed." /> : null}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <History className="size-4" /> Earlier imports
          </h2>
          {batches.length ? (
            <div className="grid gap-2">
              {batches.map((b) => (
                <Link
                  key={b.batchId}
                  href={`/engagement/messages?batch=${b.batchId}`}
                  scroll={false}
                  className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm hover:bg-muted/40 data-[active=true]:border-[#0A66C2]"
                  data-active={b.batchId === batchId}
                >
                  <span className="font-medium">
                    {b.total} conversation{b.total === 1 ? "" : "s"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatUtc(b.createdAt.toISOString())} · {b.byStatus.REPLIED ?? 0} replied · {b.byStatus.ARCHIVED ?? 0} archived
                    {b.byStatus.NEW ? ` · ${b.byStatus.NEW} not triaged` : ""}
                  </span>
                  <span className="ms-auto flex flex-wrap gap-1">
                    {INBOX_BUCKET_ORDER.filter((k) => b.counts[k]).map((k) => (
                      <BucketBadge key={k} bucket={k} count={b.counts[k]} />
                    ))}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState icon={Inbox} title="Nothing sorted yet" description="Paste a few conversations above (or upload a .txt) to see which ones deserve a reply first." />
          )}
        </section>
      </TabsContent>

      <TabsContent value="dm" className="space-y-6">
        <ManualSendNotice sendDm={policies.sendDm} sendInvitation={policies.sendInvitation} />
        <DmForm key={personId ?? "none"} leads={leads} defaultLanguage={language} aiConfigured={aiConfigured} initialLeadId={personId} />
        {focused ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Your connection note</h2>
            <MessageDraftCard draft={toMessageDraftView(focused)} defaultOpen />
          </section>
        ) : null}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <History className="size-4" /> Earlier notes and messages
          </h2>
          {others.length ? (
            others.map((d) => <MessageDraftCard key={d.id} draft={toMessageDraftView(d)} />)
          ) : !focused ? (
            <EmptyState icon={Send} title="No connection note yet" description="Fill in who, the specific reason and what you want: you get the invite note, a first message and two follow-ups." />
          ) : null}
        </section>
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
    <section className="space-y-4">
      <div className="space-y-3 rounded-xl border p-4">
        <BucketCounts label="INBOX" total={views.length} noun="item" order={INBOX_BUCKET_ORDER} counts={counts} />
        {meta?.summary ? <p className="text-sm">{meta.summary}</p> : null}
        {meta?.notes.length ? (
          <ul className="list-disc ps-5 text-xs text-muted-foreground">
            {meta.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
        <BatchActions batchId={batchId} spamOpen={spamOpen} untriaged={untriaged.length} language={meta?.language ?? "EN"} />
      </div>
      {INBOX_BUCKET_ORDER.map((bucket) => {
        const items = views.filter((v) => v.bucket === bucket);
        if (!items.length) return null;
        return (
          <div key={bucket} className="space-y-3">
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <BucketBadge bucket={bucket} count={items.length} />
              <span className="font-normal text-muted-foreground">{BUCKET_GUIDANCE[bucket]}</span>
            </h3>
            {items.map((c) => (
              <ConversationCard key={c.id} conversation={c} />
            ))}
          </div>
        );
      })}
      {untriaged.length ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">Not triaged yet ({untriaged.length})</h3>
          {untriaged.map((c) => (
            <ConversationCard key={c.id} conversation={c} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
