"use client";

import { Archive, CalendarClock, Check, RotateCcw, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
import { BucketBadge } from "@/components/engagement/bucket-badge";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { DetectorDetails } from "@/components/engagement/detector-details";
import { formatUtc } from "@/lib/engagement/formats";
import type { ConversationView } from "@/components/engagement/types";
import { Badge } from "@/components/ui/badge";
import { useServerAction } from "@/hooks/use-server-action";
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

export function ConversationCard({ conversation }: { conversation: ConversationView }) {
  const c = conversation;
  const [reply, setReply] = useState(c.suggestedReply ?? "");
  const status = useServerAction(setConversationStatusAction, {
    success: (d) => (d.status === "REPLIED" ? "Marked as replied by you." : d.status === "ARCHIVED" ? "Archived." : "Reopened."),
  });
  const save = useServerAction(saveSuggestedReplyAction, { success: "Reply saved." });
  const lead = useServerAction(createLeadFromConversationAction, { success: (d) => `${d.fullName} saved to People.` });
  const remove = useServerAction(deleteConversationAction, { success: "Conversation removed." });
  const open = c.status === "NEW" || c.status === "TRIAGED";
  const spam = c.bucket === "SPAM";

  return (
    <div className={cn("space-y-3 rounded-xl border p-4", !open && "bg-muted/20")}>
      <div className="flex flex-wrap items-center gap-2">
        {c.bucket ? <span className="text-xs tabular-nums text-muted-foreground">#{c.priority}</span> : null}
        <span className="font-medium">{c.participantName}</span>
        {c.participantRole ? <span className="text-sm text-muted-foreground">· {c.participantRole}</span> : null}
        {c.bucket ? <BucketBadge bucket={c.bucket} /> : <Badge variant="outline">Not triaged</Badge>}
        {c.status !== "TRIAGED" && c.status !== "NEW" ? <StatusBadge status={c.status} /> : null}
        {c.followUpAt && !spam ? (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5" /> Follow up {formatUtc(c.followUpAt, false)}
          </span>
        ) : null}
        {c.injectionSuspected ? (
          <Badge variant="destructive">
            <ShieldAlert /> Tries to instruct an AI
          </Badge>
        ) : null}
      </div>

      {c.summary ? <p className="text-sm">{c.summary}</p> : null}
      {c.leadSignal ? (
        <p className="text-xs">
          <strong>Problem described:</strong> {c.leadSignal}
        </p>
      ) : null}
      {c.why ? <p className="text-xs text-muted-foreground">{c.why}</p> : null}
      {c.sequenceTells.length ? (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs font-medium">Sequence tells:</span>
          {c.sequenceTells.map((t) => (
            <Badge key={t} variant="secondary" className="bg-destructive/10 text-destructive">
              {t}
            </Badge>
          ))}
        </div>
      ) : null}

      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground">Conversation ({c.rawText.length} characters)</summary>
        <pre dir="auto" className="content-text mt-2 max-h-72 overflow-auto rounded-lg border bg-muted/30 p-3 font-sans text-sm whitespace-pre-wrap">
          {c.rawText}
        </pre>
      </details>

      {!spam && c.suggestedReply ? (
        <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
          <p className="text-xs font-medium">
            Suggested reply{c.replyKind && REPLY_KIND_LABELS[c.replyKind] ? ` · ${REPLY_KIND_LABELS[c.replyKind]}` : ""}
          </p>
          <ContentTextarea language={c.language} rows={4} value={reply} onChange={(e) => setReply(e.target.value)} aria-label={`Reply to ${c.participantName}`} />
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={reply} label="Copy reply" />
            {reply.trim() && reply.trim() !== (c.suggestedReply ?? "").trim() ? (
              <PendingButton size="sm" variant="secondary" pending={save.pending} onClick={() => save.run({ id: c.id, text: reply })}>
                Save edit
              </PendingButton>
            ) : null}
            <DetectorDetails detector={c.replyDetector} />
          </div>
        </div>
      ) : spam ? (
        <p className="text-xs text-muted-foreground">No reply: you do not owe a reply to a script. Archive it.</p>
      ) : c.bucket ? (
        <p className="text-xs text-muted-foreground">No reply drafted for this one.</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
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
          <Link href={`/engagement/people/${c.lead.id}`} className="text-xs text-[#0A66C2] hover:underline">
            In People: {c.lead.fullName}
          </Link>
        ) : !spam && c.bucket ? (
          <PendingButton size="sm" variant={c.bucket === "LEAD" ? "secondary" : "ghost"} pending={lead.pending} onClick={() => lead.run({ id: c.id })}>
            <UserPlus /> Save to People
          </PendingButton>
        ) : null}
        <PendingButton size="sm" variant="ghost" pending={remove.pending} onClick={() => remove.run({ id: c.id })} aria-label="Remove conversation">
          <Trash2 />
        </PendingButton>
      </div>
    </div>
  );
}

export function BatchActions({ batchId, spamOpen, untriaged, language }: { batchId: string; spamOpen: number; untriaged: number; language: string }) {
  const archive = useServerAction(archiveSpamAction, { success: (d) => `${d.archived} spam conversation(s) archived.` });
  const retry = useServerAction(retryInboxTriageAction, { success: (d) => `${d.triaged} conversation(s) triaged.` });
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
