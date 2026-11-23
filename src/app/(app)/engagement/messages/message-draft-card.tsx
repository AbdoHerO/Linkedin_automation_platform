"use client";

import { Check, ChevronDown, ChevronRight, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { CharCount, PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { DetectorDetails, NeedsInputList } from "@/components/engagement/detector-details";
import { INVITE_NOTE_LIMIT, formatUtc } from "@/lib/engagement/formats";
import type { MessageDraftView } from "@/components/engagement/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { discardMessageAction, editMessageAction, markMessageSentAction } from "./actions";

type Field = "inviteNote" | "firstMessage" | "followUp1" | "followUp2";

const FIELDS: Array<{ field: Field; label: string; when: string; max: number }> = [
  { field: "inviteNote", label: "Invite note", when: "With the connection request. No ask.", max: INVITE_NOTE_LIMIT },
  { field: "firstMessage", label: "First message", when: "A day after they accept. 2-4 sentences, no calendar link.", max: 8000 },
  { field: "followUp1", label: "Follow-up 1", when: "+4 days, only if there is something new to add.", max: 8000 },
  { field: "followUp2", label: "Follow-up 2", when: "+10 days: close the loop, then stop.", max: 8000 },
];

export function MessageDraftCard({ draft, defaultOpen = false }: { draft: MessageDraftView; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const editable = draft.status === "DRAFT" || draft.status === "APPROVED";
  const sent = useServerAction(markMessageSentAction, { success: "Marked as sent by you." });
  const discard = useServerAction(discardMessageAction, { success: "Draft discarded." });
  const who = [draft.recipientRole, draft.recipientCompany].filter(Boolean).join(" · ");

  return (
    <Card className={cn("gap-3 py-4", draft.status === "DISCARDED" && "opacity-70")}>
      <CardHeader className="px-4">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-2 text-start" aria-expanded={open}>
          {open ? <ChevronDown className="mt-0.5 size-4 shrink-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 rtl:rotate-180" />}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{draft.recipientName}</span>
              {who ? <span className="text-sm text-muted-foreground">· {who}</span> : null}
              <StatusBadge status={draft.status} label={draft.status === "POSTED_MANUALLY" ? "Sent by you" : undefined} />
              <Badge variant="outline">{draft.purpose}</Badge>
              {draft.reasonWarning ? (
                <Badge variant="secondary" className="bg-amber-500/15 text-amber-700 dark:text-amber-400">
                  <TriangleAlert /> No specific reason
                </Badge>
              ) : null}
            </div>
            <p className="line-clamp-1 text-xs text-muted-foreground" dir="auto">
              {formatUtc(draft.createdAt)} · {draft.inviteNote}
            </p>
          </div>
        </button>
      </CardHeader>
      {open ? (
        <CardContent className="space-y-4 px-4">
          {draft.reasonWarning ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs">
              <strong>Warning:</strong> {draft.reasonWarning}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              <strong>Reason:</strong> {draft.reason}
              {draft.goal ? (
                <>
                  {" "}
                  · <strong>Goal:</strong> {draft.goal}
                </>
              ) : null}
            </p>
          )}
          {draft.lead ? (
            <Link href={`/engagement/people/${draft.lead.id}`} className="text-xs text-[#0A66C2] hover:underline">
              In People: {draft.lead.fullName}
            </Link>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-2">
            {FIELDS.map((f) => (
              <MessageField key={`${f.field}-${draft[f.field]}`} draft={draft} editable={editable} {...f} />
            ))}
          </div>
          <NeedsInputList items={draft.needsInput} />
          {draft.notes.length ? (
            <ul className="list-disc space-y-0.5 ps-5 text-xs text-muted-foreground">
              {draft.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          ) : null}
          {editable ? (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <PendingButton size="sm" pending={sent.pending} onClick={() => sent.run({ id: draft.id })}>
                <Check /> I sent these myself
              </PendingButton>
              <PendingButton size="sm" variant="ghost" pending={discard.pending} onClick={() => discard.run({ id: draft.id })}>
                <Trash2 /> Discard
              </PendingButton>
              <span className="text-xs text-muted-foreground">Sending is manual: nothing is sent from this app.</span>
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

function MessageField({ draft, editable, field, label, when, max }: { draft: MessageDraftView; editable: boolean; field: Field; label: string; when: string; max: number }) {
  const original = draft[field];
  const [text, setText] = useState(original);
  const save = useServerAction(editMessageAction, { success: `${label} updated.` });
  const changed = text.trim() !== original.trim();
  const over = field === "inviteNote" && text.length > INVITE_NOTE_LIMIT;
  return (
    <div className={cn("space-y-2 rounded-xl border p-3", field === "inviteNote" && "lg:col-span-2")}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{when}</p>
        </div>
        {field === "inviteNote" ? <CharCount value={text} max={max} warnAt={190} /> : null}
      </div>
      {editable ? (
        <ContentTextarea language={draft.language} rows={field === "inviteNote" ? 3 : 4} value={text} onChange={(e) => setText(e.target.value)} aria-label={label} />
      ) : (
        <p dir="auto" className="content-text text-sm whitespace-pre-wrap">
          {original}
        </p>
      )}
      {field === "inviteNote" && draft.inviteMeta?.trimmed ? <p className="text-xs text-amber-700 dark:text-amber-400">Trimmed to fit 200 characters: read it once more.</p> : null}
      {field === "inviteNote" && draft.inviteMeta?.regenerated && !draft.inviteMeta.trimmed ? (
        <p className="text-xs text-muted-foreground">Regenerated once to fit 200 characters.</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={text} />
        {editable && changed ? (
          <PendingButton size="sm" variant="secondary" pending={save.pending} disabled={over} onClick={() => save.run({ id: draft.id, field, text })}>
            Save edit
          </PendingButton>
        ) : null}
        <DetectorDetails detector={draft.detectors[field]} />
      </div>
    </div>
  );
}
