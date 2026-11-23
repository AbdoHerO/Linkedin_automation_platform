"use client";

import { Archive, CalendarClock, Check, ChevronDown, RotateCcw, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";

import { PendingButton } from "@/components/app/form-controls";
import { InitialsAvatar, Pill } from "@/components/app/kit";
import { StatusPill, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { BucketBadge } from "@/components/engagement/bucket-badge";
import { DetectorDetails } from "@/components/engagement/detector-details";
import { EditableText } from "@/components/engagement/editable-text";
import type { ConversationView } from "@/components/engagement/types";
import { useServerAction } from "@/hooks/use-server-action";
import { formatUtc } from "@/lib/engagement/formats";
import { cn } from "@/lib/utils";

import {
  archiveSpamAction,
  createLeadFromConversationAction,
  deleteConversationAction,
  retryInboxTriageAction,
  saveSuggestedReplyAction,
  setConversationStatusAction,
} from "./actions";

const REPLY_KIND_LABELS: Record<string, string> = {
  FULL_ANSWER: "Full answer",
  ASK_QUESTIONS: "Ask the missing questions",
  ONE_LINE_DECLINE: "One-line decline",
  WARM_DECLINE: "Warm decline + the one answer",
  HUMAN_REPLY: "Human reply",
};

/** One sorted conversation: who, what it is about, the suggested reply, and what to do with it. */
export function ConversationCard({ conversation }: { conversation: ConversationView }) {
  const c = conversation;
  const status = useServerAction(setConversationStatusAction, {
    success: (d) => (d.status === "REPLIED" ? "Marked as replied by you." : d.status === "ARCHIVED" ? "Archived." : "Reopened."),
  });
  const save = useServerAction(saveSuggestedReplyAction, { success: "Reply saved." });
  const lead = useServerAction(createLeadFromConversationAction, { success: (d) => `${d.fullName} saved to People.` });
  const remove = useServerAction(deleteConversationAction, { success: "Conversation removed." });
  const open = c.status === "NEW" || c.status === "TRIAGED";
  const spam = c.bucket === "SPAM";

  return (
    <article className={cn(SURFACE, "space-y-3 p-4 md:p-5", !open && "opacity-80")}>
      <div className="flex items-start gap-3">
        <InitialsAvatar name={c.participantName} size={40} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span dir="auto" className="font-semibold">
              {c.participantName}
            </span>
            {c.participantRole ? (
              <span dir="auto" className="truncate text-sm text-muted-foreground">
                {c.participantRole}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {c.bucket ? <BucketBadge bucket={c.bucket} /> : <Pill tone="orange">Not triaged</Pill>}
            {c.status !== "TRIAGED" && c.status !== "NEW" ? <StatusPill status={c.status} /> : null}
            {c.followUpAt && !spam ? (
              <Pill tone="orange" icon={CalendarClock}>
                Follow up {formatUtc(c.followUpAt, false)}
              </Pill>
            ) : null}
            {c.injectionSuspected ? (
              <Pill tone="red" icon={ShieldAlert}>
                Tries to instruct an AI
              </Pill>
            ) : null}
          </div>
        </div>
        {c.bucket ? (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums" title="Answer in this order">
            #{c.priority}
          </span>
        ) : null}
      </div>

      {c.summary ? <p className="text-sm">{c.summary}</p> : null}
      {c.leadSignal ? (
        <p className="text-xs">
          <span className="font-semibold">Problem described:</span> <span className="text-muted-foreground">{c.leadSignal}</span>
        </p>
      ) : null}
      {c.why ? <p className="text-xs text-muted-foreground">{c.why}</p> : null}
      {c.sequenceTells.length ? (
        <div className="flex flex-wrap items-center gap-1">
          <span className="me-1 text-xs font-semibold">Sequence tells</span>
          {c.sequenceTells.map((t) => (
            <Pill key={t} tone="red">
              {t}
            </Pill>
          ))}
        </div>
      ) : null}

      <details className={cn(SUBTLE, "group px-3 py-2 text-sm")}>
        <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted-foreground select-none">
          <ChevronDown className="size-3.5 transition group-open:rotate-180" aria-hidden /> Conversation ({c.rawText.length} characters)
        </summary>
        <pre dir="auto" className="content-text mt-2 max-h-72 overflow-auto font-sans text-sm whitespace-pre-wrap">
          {c.rawText}
        </pre>
      </details>

      {!spam && c.suggestedReply ? (
        <div className={cn(SUBTLE, "space-y-2 p-3.5")}>
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-xs font-semibold text-muted-foreground">Suggested reply</p>
            {c.replyKind && REPLY_KIND_LABELS[c.replyKind] ? <Pill tone="blue">{REPLY_KIND_LABELS[c.replyKind]}</Pill> : null}
          </div>
          <EditableText
            key={c.suggestedReply}
            value={c.suggestedReply}
            language={c.language}
            editable
            onSave={(text) => save.run({ id: c.id, text })}
            saving={save.pending}
            rows={4}
            label={`Reply to ${c.participantName}`}
            copyLabel="Copy reply"
            textClassName="text-sm"
          />
          <DetectorDetails detector={c.replyDetector} />
        </div>
      ) : spam ? (
        <p className="text-xs text-muted-foreground">No reply: you do not owe a reply to a script. Archive it.</p>
      ) : c.bucket ? (
        <p className="text-xs text-muted-foreground">No reply drafted for this one.</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
        {open && !spam && c.bucket ? (
          <PendingButton size="sm" pending={status.pending} onClick={() => status.run({ id: c.id, status: "REPLIED" })}>
            <Check /> Mark replied
          </PendingButton>
        ) : null}
        {open ? (
          <PendingButton size="sm" variant="outline" pending={status.pending} onClick={() => status.run({ id: c.id, status: "ARCHIVED" })}>
            <Archive /> Archive
          </PendingButton>
        ) : (
          <PendingButton size="sm" variant="ghost" pending={status.pending} onClick={() => status.run({ id: c.id, status: "TRIAGED" })}>
            <RotateCcw /> Reopen
          </PendingButton>
        )}
        {c.lead ? (
          <Link href={`/engagement/people/${c.lead.id}`} className="text-xs font-semibold text-primary hover:underline">
            In People: {c.lead.fullName}
          </Link>
        ) : !spam && c.bucket ? (
          <PendingButton size="sm" variant={c.bucket === "LEAD" ? "soft" : "ghost"} pending={lead.pending} onClick={() => lead.run({ id: c.id })}>
            <UserPlus /> Save to People
          </PendingButton>
        ) : null}
        <PendingButton size="sm" variant="ghost" className="ms-auto" pending={remove.pending} onClick={() => remove.run({ id: c.id })} aria-label="Remove conversation">
          <Trash2 />
        </PendingButton>
      </div>
    </article>
  );
}

export function BatchActions({ batchId, spamOpen, untriaged, language }: { batchId: string; spamOpen: number; untriaged: number; language: string }) {
  const archive = useServerAction(archiveSpamAction, { success: (d) => `${d.archived} spam conversation(s) archived.` });
  const retry = useServerAction(retryInboxTriageAction, { success: (d) => `${d.triaged} conversation(s) triaged.` });
  if (!untriaged && !spamOpen) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {untriaged ? (
        <PendingButton size="sm" pending={retry.pending} onClick={() => retry.run({ batchId, language })}>
          <RotateCcw /> Retry triage ({untriaged} not triaged)
        </PendingButton>
      ) : null}
      {spamOpen ? (
        <PendingButton size="sm" variant="outline" pending={archive.pending} onClick={() => archive.run({ batchId })}>
          <Archive /> Archive all spam ({spamOpen})
        </PendingButton>
      ) : null}
    </div>
  );
}
