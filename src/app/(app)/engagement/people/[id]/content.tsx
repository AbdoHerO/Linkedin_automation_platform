import { ExternalLink, Info, MessageSquare, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CopyButton } from "@/components/app/copy-button";
import { PageHeader } from "@/components/app/states";
import { ComposeEmailButton } from "@/components/email/compose-email";
import { StatusBadge, humanizeEnum } from "@/components/app/status-badge";
import { connectionNoteHref, formatDateTime, formatDay, leadToFormValues, sourceLabel, statusLabel } from "@/components/leads/constants";
import { LeadHeaderActions, LogInteractionForm, SummarizeLeadButton } from "@/components/leads/lead-detail-actions";
import { TagBadge } from "@/components/leads/tag-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { getGoogleStatus } from "@/services/google-connection";
import { getLead, listLeadTags } from "@/services/leads";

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
    <div className="grid grid-cols-[8rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words" dir="auto">
        {value ?? <span className="text-muted-foreground">—</span>}
      </dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{children}</p>;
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={lead.fullName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={lead.status} label={statusLabel(lead.status)} />
            {subtitle ? <span dir="auto">{subtitle}</span> : null}
            {lead.linkedinUrl ? (
              <a href={lead.linkedinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
                LinkedIn profile <ExternalLink className="size-3.5" />
              </a>
            ) : null}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild>
              <Link href={connectionNoteHref(lead.id)}>
                <Send /> Write connection note
              </Link>
            </Button>
            <ComposeEmailButton fromEmail={gmail.canSend ? gmail.email : null} leadId={lead.id} defaults={{ body: `Bonjour ${lead.fullName.split(" ")[0]},



${user.name}` }} />
            <LeadHeaderActions
              leadId={lead.id}
              name={lead.fullName}
              status={lead.status}
              initial={leadToFormValues(lead)}
              allTags={tags.map((t) => ({ name: t.name, color: t.color }))}
            />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-4" /> AI summary & suggested follow-ups
              </CardTitle>
              <CardDescription>
                Built only from this record: your notes, logged interactions and linked replies, messages and conversations. Suggestions are things you do
                yourself: nothing is sent.
              </CardDescription>
              <CardAction>
                <SummarizeLeadButton leadId={lead.id} hasSummary={Boolean(lead.aiSummary)} />
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-4">
              {lead.aiSummary ? (
                <>
                  <p className="text-sm leading-relaxed" dir="auto">
                    {lead.aiSummary}
                  </p>
                  <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                    {details?.relationshipStage ? <span>Stage: {humanizeEnum(details.relationshipStage)}</span> : null}
                    {details?.suggestedStatus && details.suggestedStatus !== lead.status ? (
                      <span>· Suggested status: {statusLabel(details.suggestedStatus)} (change it yourself if it fits)</span>
                    ) : null}
                    <span>· Updated {formatDateTime(lead.aiUpdatedAt)}</span>
                  </div>
                  {details?.suggestedActions?.length ? (
                    <ol className="space-y-3">
                      {details.suggestedActions.map((a, i) => (
                        <li key={i} className="rounded-lg border p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-medium">{a.title}</p>
                            <span className="text-xs text-muted-foreground">
                              {humanizeEnum(a.type)} · {a.timing}
                            </span>
                          </div>
                          <p className="mt-1 text-sm">{a.detail}</p>
                          <p className="mt-1 text-xs text-muted-foreground">Based on: {a.basedOn}</p>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">No action suggested from the facts recorded so far.</p>
                  )}
                  {details?.missingInfo?.length ? (
                    <Alert>
                      <Info />
                      <AlertDescription>
                        <span className="font-medium">Add to the record for better suggestions:</span> {details.missingInfo.join("; ")}
                      </AlertDescription>
                    </Alert>
                  ) : null}
                  {details?.facts?.length ? (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-muted-foreground">Facts the summary used ({details.facts.length})</summary>
                      <ul className="mt-2 list-disc space-y-1 ps-5">
                        {details.facts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </>
              ) : (
                <Empty>No summary yet. Add notes or log an interaction first: the AI only uses facts recorded here and never invents details.</Empty>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="size-4" /> What you exchanged
              </CardTitle>
              <CardDescription>Replies, messages and conversations linked to this person from Replies and Messages.</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="replies">
                <TabsList>
                  <TabsTrigger value="replies">Replies ({lead.replyDrafts.length})</TabsTrigger>
                  <TabsTrigger value="messages">Messages ({lead.messageDrafts.length})</TabsTrigger>
                  <TabsTrigger value="conversations">Conversations ({lead.conversations.length})</TabsTrigger>
                </TabsList>
                <TabsContent value="replies" className="space-y-3 pt-2">
                  {lead.replyDrafts.length ? (
                    lead.replyDrafts.map((r) => (
                      <div key={r.id} className="space-y-1 rounded-lg border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>{formatDay(r.createdAt)}</span>
                          <StatusBadge status={r.bucket} />
                          <StatusBadge status={r.status} />
                          {r.threadUrl ? (
                            <a href={r.threadUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                              Thread
                            </a>
                          ) : null}
                        </div>
                        <p className="content-text whitespace-pre-wrap" dir="auto">
                          <span className="font-medium">{r.commenterName}:</span> {r.commentText}
                        </p>
                        {r.selectedText ? (
                          <p className="content-text whitespace-pre-wrap text-muted-foreground" dir="auto">
                            Your reply: {r.selectedText}
                          </p>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <Empty>No reply linked yet. In Replies, “Save to People” links a commenter to this person.</Empty>
                  )}
                </TabsContent>
                <TabsContent value="messages" className="space-y-3 pt-2">
                  {lead.messageDrafts.length ? (
                    lead.messageDrafts.map((m) => (
                      <div key={m.id} className="space-y-2 rounded-lg border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>{formatDay(m.createdAt)}</span>
                          <StatusBadge status={m.status} />
                          <span>Purpose: {m.purpose}</span>
                        </div>
                        <p>
                          <span className="text-muted-foreground">Reason:</span> {m.reason}
                        </p>
                        <div className="flex items-start justify-between gap-2">
                          <p className="content-text whitespace-pre-wrap" dir="auto">
                            {m.firstMessage}
                          </p>
                          <CopyButton text={m.firstMessage} size="icon" variant="ghost" label="Copy message" />
                        </div>
                        <p className="text-xs text-muted-foreground">Drafts only: you send messages yourself on LinkedIn.</p>
                      </div>
                    ))
                  ) : (
                    <Empty>No message linked yet. “Write connection note” drafts the invite note and messages you send yourself.</Empty>
                  )}
                </TabsContent>
                <TabsContent value="conversations" className="space-y-3 pt-2">
                  {lead.conversations.length ? (
                    lead.conversations.map((c) => (
                      <div key={c.id} className="space-y-1 rounded-lg border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>{formatDay(c.createdAt)}</span>
                          {c.bucket ? <StatusBadge status={c.bucket} /> : null}
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="font-medium" dir="auto">
                          {c.participantName}
                        </p>
                        {c.summary ? <p dir="auto">{c.summary}</p> : null}
                        <details>
                          <summary className="cursor-pointer text-xs text-muted-foreground">Imported text</summary>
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
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Detail label="Company" value={lead.company} />
                <Detail label="Job title" value={lead.jobTitle} />
                <Detail label="Industry" value={lead.industry} />
                <Detail label="Location" value={lead.location} />
                <Detail label="Source" value={sourceLabel(lead.source)} />
                <Detail
                  label="Tags"
                  value={
                    lead.tags.length ? (
                      <span className="flex flex-wrap gap-1">
                        {lead.tags.map((t) => (
                          <TagBadge key={t.id} name={t.name} color={t.color} />
                        ))}
                      </span>
                    ) : null
                  }
                />
                <Detail label="Last interaction" value={formatDay(lead.lastInteractionAt)} />
                <Detail label="Follow-up" value={formatDay(lead.followUpAt)} />
                <Detail label="Added" value={formatDay(lead.createdAt)} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              {lead.notes ? (
                <p className="content-text text-sm whitespace-pre-wrap" dir="auto">
                  {lead.notes}
                </p>
              ) : (
                <Empty>No notes yet.</Empty>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Log an interaction</CardTitle>
              <CardDescription>Adds a dated line to the notes and updates “last interaction”.</CardDescription>
            </CardHeader>
            <CardContent>
              <LogInteractionForm leadId={lead.id} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
