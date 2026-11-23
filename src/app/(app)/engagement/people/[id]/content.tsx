import { ExternalLink, IdCard, Info, MessageSquare, NotebookPen, Send, Sparkles, StickyNote } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CopyButton } from "@/components/app/copy-button";
import { humanizeEnum } from "@/components/app/status-badge";
import { InitialsAvatar, Pill } from "@/components/app/kit";
import { ComposeEmailButton } from "@/components/email/compose-email";
import { BentoCard, Note, PILL_TABS_LIST, PILL_TABS_TRIGGER, StatusPill, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { BucketBadge } from "@/components/engagement/bucket-badge";
import { connectionNoteHref, formatDateTime, formatDay, leadToFormValues, sourceLabel, statusLabel } from "@/components/leads/constants";
import { LeadHeaderActions, LogInteractionForm, SummarizeLeadButton } from "@/components/leads/lead-detail-actions";
import { FollowUpPill, LeadStatusPill } from "@/components/leads/status-pill";
import { TagBadge } from "@/components/leads/tag-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { getGoogleStatus } from "@/services/google-connection";
import { endOfTodayUtc, getLead, listLeadTags } from "@/services/leads";

interface SuggestedAction {
  type: string;
  title: string;
  detail: string;
  timing: string;
  basedOn: string;
}

interface AiDetails {
  relationshipStage?: string;
  suggestedStatus?: string | null;
  suggestedActions?: SuggestedAction[];
  facts?: string[];
  missingInfo?: string[];
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end font-medium break-words" dir="auto">
        {value ?? <span className="font-normal text-muted-foreground">—</span>}
      </dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">{children}</p>;
}

export async function PersonDetailContent({ params }: { params: PageProps<"/engagement/people/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let lead: Awaited<ReturnType<typeof getLead>>;
  try {
    lead = await getLead(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  const [tags, gmail] = await Promise.all([listLeadTags(user.id), getGoogleStatus(user.id)]);
  const details = (lead.aiSuggestedActions ?? null) as AiDetails | null;
  const subtitle = [lead.jobTitle, lead.company].filter(Boolean).join(" · ");
  const followUpDue = Boolean(lead.followUpAt && lead.followUpAt <= endOfTodayUtc());

  return (
    <div className="space-y-6">
      <section aria-label={lead.fullName} className={cn(SURFACE, "p-5 md:p-6")}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <InitialsAvatar name={lead.fullName} size={72} />
            <div className="min-w-0">
              <h2 dir="auto" className="font-heading text-2xl leading-tight font-extrabold tracking-tight md:text-3xl">
                {lead.fullName}
              </h2>
              {subtitle ? (
                <p dir="auto" className="truncate text-muted-foreground">
                  {subtitle}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <LeadStatusPill status={lead.status} />
                <FollowUpPill date={lead.followUpAt} due={followUpDue} />
                {lead.tags.map((t) => (
                  <TagBadge key={t.id} name={t.name} color={t.color} />
                ))}
                {lead.linkedinUrl ? (
                  <a
                    href={lead.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/10"
                  >
                    LinkedIn profile <ExternalLink className="size-3.5" />
                  </a>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild>
              <Link href={connectionNoteHref(lead.id)}>
                <Send className="rtl:-scale-x-100" /> Write connection note
              </Link>
            </Button>
            <ComposeEmailButton
              fromEmail={gmail.canSend ? gmail.email : null}
              leadId={lead.id}
              defaults={{
                body: `Bonjour ${lead.fullName.split(" ")[0]},



${user.name}`,
              }}
            />
            <LeadHeaderActions
              leadId={lead.id}
              name={lead.fullName}
              status={lead.status}
              initial={leadToFormValues(lead)}
              allTags={tags.map((t) => ({ name: t.name, color: t.color }))}
            />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-6">
          <BentoCard
            icon={Sparkles}
            tone="violet"
            title="AI summary & suggested follow-ups"
            subtitle="Built only from this record. Nothing is sent."
            actions={<SummarizeLeadButton leadId={lead.id} hasSummary={Boolean(lead.aiSummary)} />}
          >
            {lead.aiSummary ? (
              <div className="space-y-4">
                <p className="text-[0.95rem] leading-relaxed" dir="auto">
                  {lead.aiSummary}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {details?.relationshipStage ? <Pill tone="violet">Stage: {humanizeEnum(details.relationshipStage)}</Pill> : null}
                  {details?.suggestedStatus && details.suggestedStatus !== lead.status ? (
                    <Pill tone="amber">
                      <span title="Change it yourself if it fits">Suggested status: {statusLabel(details.suggestedStatus)}</span>
                    </Pill>
                  ) : null}
                  <span className="text-xs text-muted-foreground">Updated {formatDateTime(lead.aiUpdatedAt)}</span>
                </div>
                {details?.suggestedActions?.length ? (
                  <ol className="space-y-2.5">
                    {details.suggestedActions.map((a, i) => (
                      <li key={i} className={cn(SUBTLE, "flex gap-3 p-3.5")}>
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold">{a.title}</p>
                            <Pill tone="blue" className="ms-auto">
                              {humanizeEnum(a.type)}
                            </Pill>
                            <Pill tone="orange">{a.timing}</Pill>
                          </div>
                          <p className="text-sm">{a.detail}</p>
                          <p className="text-xs text-muted-foreground">Based on: {a.basedOn}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <Empty>No action suggested from the facts recorded so far.</Empty>
                )}
                {details?.missingInfo?.length ? (
                  <Note tone="blue" icon={Info}>
                    <span className="font-semibold">Add to the record for better suggestions:</span> {details.missingInfo.join("; ")}
                  </Note>
                ) : null}
                {details?.facts?.length ? (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Facts the summary used ({details.facts.length})</summary>
                    <ul className="mt-2 list-disc space-y-1 ps-5">
                      {details.facts.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            ) : (
              <Empty>No summary yet. Add notes or log an interaction first: the AI only uses facts recorded here.</Empty>
            )}
          </BentoCard>

          <BentoCard icon={MessageSquare} tone="blue" title="What you exchanged">
            <Tabs defaultValue="replies" className="gap-4">
              <TabsList className={PILL_TABS_LIST}>
                <TabsTrigger value="replies" className={PILL_TABS_TRIGGER}>
                  Replies ({lead.replyDrafts.length})
                </TabsTrigger>
                <TabsTrigger value="messages" className={PILL_TABS_TRIGGER}>
                  Messages ({lead.messageDrafts.length})
                </TabsTrigger>
                <TabsTrigger value="conversations" className={PILL_TABS_TRIGGER}>
                  Conversations ({lead.conversations.length})
                </TabsTrigger>
              </TabsList>
              <TabsContent value="replies" className="space-y-2.5">
                {lead.replyDrafts.length ? (
                  lead.replyDrafts.map((r) => (
                    <div key={r.id} className={cn(SUBTLE, "space-y-1.5 p-3.5 text-sm")}>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">{formatDay(r.createdAt)}</span>
                        <BucketBadge bucket={r.bucket} />
                        <StatusPill status={r.status} label={r.status === "POSTED_MANUALLY" ? "Replied manually" : undefined} />
                        {r.threadUrl ? (
                          <a href={r.threadUrl} target="_blank" rel="noopener noreferrer" className="ms-auto inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                            Thread <ExternalLink className="size-3" />
                          </a>
                        ) : null}
                      </div>
                      <p className="content-text whitespace-pre-wrap" dir="auto">
                        <span className="font-semibold">{r.commenterName}:</span> {r.commentText}
                      </p>
                      {r.selectedText ? (
                        <p className="content-text border-s-2 border-primary/30 ps-3 whitespace-pre-wrap text-muted-foreground" dir="auto">
                          Your reply: {r.selectedText}
                        </p>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <Empty>No reply linked yet. In Replies, “Save to People” links a commenter to this person.</Empty>
                )}
              </TabsContent>
              <TabsContent value="messages" className="space-y-2.5">
                {lead.messageDrafts.length ? (
                  lead.messageDrafts.map((m) => (
                    <div key={m.id} className={cn(SUBTLE, "space-y-1.5 p-3.5 text-sm")}>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">{formatDay(m.createdAt)}</span>
                        <StatusPill status={m.status} label={m.status === "POSTED_MANUALLY" ? "Sent by you" : undefined} />
                        <Pill tone="slate">{m.purpose}</Pill>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">Reason:</span> {m.reason}
                      </p>
                      <div className="flex items-start justify-between gap-2">
                        <p className="content-text whitespace-pre-wrap" dir="auto">
                          {m.firstMessage}
                        </p>
                        <CopyButton text={m.firstMessage} size="icon" variant="ghost" label="Copy message" />
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty>No message linked yet. “Write connection note” drafts the invite note and messages you send yourself.</Empty>
                )}
              </TabsContent>
              <TabsContent value="conversations" className="space-y-2.5">
                {lead.conversations.length ? (
                  lead.conversations.map((c) => (
                    <div key={c.id} className={cn(SUBTLE, "space-y-1.5 p-3.5 text-sm")}>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">{formatDay(c.createdAt)}</span>
                        {c.bucket ? <BucketBadge bucket={c.bucket} /> : null}
                        <StatusPill status={c.status} />
                      </div>
                      <p className="font-semibold" dir="auto">
                        {c.participantName}
                      </p>
                      {c.summary ? <p dir="auto">{c.summary}</p> : null}
                      <details>
                        <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Imported text</summary>
                        <p className="content-text mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap text-muted-foreground" dir="auto">
                          {c.rawText}
                        </p>
                      </details>
                    </div>
                  ))
                ) : (
                  <Empty>No conversation linked yet. In Messages, “Save to People” links a sorted conversation here.</Empty>
                )}
              </TabsContent>
            </Tabs>
          </BentoCard>
        </div>

        <aside className="space-y-6">
          <BentoCard icon={NotebookPen} tone="green" title="Log an interaction">
            <LogInteractionForm leadId={lead.id} />
          </BentoCard>
          <BentoCard icon={IdCard} tone="slate" title="Details">
            <dl className="divide-y divide-border/70">
              <Detail label="Company" value={lead.company} />
              <Detail label="Job title" value={lead.jobTitle} />
              <Detail label="Industry" value={lead.industry} />
              <Detail label="Location" value={lead.location} />
              <Detail label="Source" value={sourceLabel(lead.source)} />
              <Detail label="Last interaction" value={formatDay(lead.lastInteractionAt)} />
              <Detail label="Follow-up" value={formatDay(lead.followUpAt)} />
              <Detail label="Added" value={formatDay(lead.createdAt)} />
            </dl>
          </BentoCard>
          <BentoCard icon={StickyNote} tone="amber" title="Notes">
            {lead.notes ? (
              <p className="content-text text-sm whitespace-pre-wrap" dir="auto">
                {lead.notes}
              </p>
            ) : (
              <Empty>No notes yet.</Empty>
            )}
          </BentoCard>
        </aside>
      </div>
    </div>
  );
}
