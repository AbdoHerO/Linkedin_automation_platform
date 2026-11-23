"use client";

import { Check, ChevronDown, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CharCount, PendingButton } from "@/components/app/form-controls";
import { InitialsAvatar, Pill } from "@/components/app/kit";
import { Note, StatusPill, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { DetectorDetails, NeedsInputList } from "@/components/engagement/detector-details";
import { EditableText } from "@/components/engagement/editable-text";
import type { MessageDraftView } from "@/components/engagement/types";
import { useServerAction } from "@/hooks/use-server-action";
import { INVITE_NOTE_LIMIT, formatUtc } from "@/lib/engagement/formats";
import { cn } from "@/lib/utils";

import { discardMessageAction, editMessageAction, markMessageSentAction } from "./actions";

type Field = "inviteNote" | "firstMessage" | "followUp1" | "followUp2";

const FIELDS: Array<{ field: Field; label: string; when: string; max: number }> = [
  { field: "inviteNote", label: "Invite note", when: "With the connection request. No ask.", max: INVITE_NOTE_LIMIT },
  { field: "firstMessage", label: "First message", when: "A day after they accept. 2-4 sentences, no calendar link.", max: 8000 },
  { field: "followUp1", label: "Follow-up 1", when: "+4 days, only if there is something new to add.", max: 8000 },
  { field: "followUp2", label: "Follow-up 2", when: "+10 days: close the loop, then stop.", max: 8000 },
];

/** A connection note with its first message and two follow-ups; opens in place. */
export function MessageDraftCard({ draft, defaultOpen = false }: { draft: MessageDraftView; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const editable = draft.status === "DRAFT" || draft.status === "APPROVED";
  const sent = useServerAction(markMessageSentAction, { success: "Marked as sent by you." });
  const discard = useServerAction(discardMessageAction, { success: "Draft discarded." });
  const who = [draft.recipientRole, draft.recipientCompany].filter(Boolean).join(" · ");

  return (
    <article className={cn(SURFACE, "p-4", draft.status === "DISCARDED" && "opacity-70")}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl text-start outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={open}>
        <InitialsAvatar name={draft.recipientName} size={40} />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span dir="auto" className="font-semibold">
              {draft.recipientName}
            </span>
            {who ? (
              <span dir="auto" className="hidden truncate text-sm text-muted-foreground sm:inline">
                {who}
              </span>
            ) : null}
            <StatusPill status={draft.status} label={draft.status === "POSTED_MANUALLY" ? "Sent by you" : undefined} />
            <Pill tone="slate" className="capitalize">
              {draft.purpose}
            </Pill>
            {draft.reasonWarning ? (
              <Pill tone="amber" icon={TriangleAlert}>
                No specific reason
              </Pill>
            ) : null}
          </div>
          <p className="line-clamp-1 text-xs text-muted-foreground" dir="auto">
            {formatUtc(draft.createdAt)}
            {open ? null : ` · ${draft.inviteNote}`}
          </p>
        </div>
        <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <div className="mt-4 space-y-4">
          {draft.reasonWarning ? (
            <Note tone="amber" icon={TriangleAlert}>
              <strong>Warning:</strong> {draft.reasonWarning}
            </Note>
          ) : (
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Reason:</span> {draft.reason}
              {draft.goal ? (
                <>
                  {" "}
                  · <span className="font-semibold text-foreground">Goal:</span> {draft.goal}
                </>
              ) : null}
            </p>
          )}
          {draft.lead ? (
            <Link href={`/engagement/people/${draft.lead.id}`} className="inline-block text-xs font-semibold text-primary hover:underline">
              In People: {draft.lead.fullName}
            </Link>
          ) : null}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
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
            <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
              <PendingButton size="sm" pending={sent.pending} onClick={() => sent.run({ id: draft.id })}>
                <Check /> I sent these myself
              </PendingButton>
              <PendingButton size="sm" variant="ghost" pending={discard.pending} onClick={() => discard.run({ id: draft.id })}>
                <Trash2 /> Discard
              </PendingButton>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function MessageField({ draft, editable, field, label, when, max }: { draft: MessageDraftView; editable: boolean; field: Field; label: string; when: string; max: number }) {
  const original = draft[field];
  const save = useServerAction(editMessageAction, { success: `${label} updated.` });
  const invite = field === "inviteNote";
  return (
    <div className={cn(SUBTLE, "space-y-2 p-3.5", invite && "lg:col-span-3")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{label}</p>
          <p className="text-xs text-muted-foreground">{when}</p>
        </div>
        {invite ? <CharCount value={original} max={max} warnAt={190} /> : null}
      </div>
      <EditableText
        value={original}
        language={draft.language}
        editable={editable}
        onSave={(text) => save.run({ id: draft.id, field, text })}
        saving={save.pending}
        max={invite ? max : undefined}
        warnAt={invite ? 190 : undefined}
        rows={invite ? 3 : 4}
        label={label}
        canSave={invite ? (text) => text.length <= INVITE_NOTE_LIMIT : undefined}
        textClassName="text-sm"
      />
      {invite && draft.inviteMeta?.trimmed ? <p className="text-xs text-amber-700 dark:text-amber-400">Trimmed to fit 200 characters: read it once more.</p> : null}
      {invite && draft.inviteMeta?.regenerated && !draft.inviteMeta.trimmed ? <p className="text-xs text-muted-foreground">Regenerated once to fit 200 characters.</p> : null}
      <DetectorDetails detector={draft.detectors[field]} />
    </div>
  );
}
