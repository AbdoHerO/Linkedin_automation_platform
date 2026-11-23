"use client";

import { Check, Heart, ShieldAlert, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";

import { PendingButton } from "@/components/app/form-controls";
import { InitialsAvatar, Pill } from "@/components/app/kit";
import { HumanBadge, StatusPill, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { DetectorDetails } from "@/components/engagement/detector-details";
import { EditableText } from "@/components/engagement/editable-text";
import type { ReplyDraftView } from "@/components/engagement/types";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { createLeadFromReplyAction, discardReplyAction, editReplyAction, markReplyPostedAction, selectReplyAction } from "../actions";

/** One comment under your post: who, what they said, two replies to pick from, and what to do next. */
export function ReplyCard({ reply }: { reply: ReplyDraftView }) {
  const editable = reply.status === "DRAFT" || reply.status === "APPROVED";
  const select = useServerAction(selectReplyAction, { success: null });
  const save = useServerAction(editReplyAction, { success: "Reply updated." });
  const markPosted = useServerAction(markReplyPostedAction, { success: "Marked as replied." });
  const discard = useServerAction(discardReplyAction, { success: "Skipped." });
  const lead = useServerAction(createLeadFromReplyAction, { success: (d) => `${d.fullName} saved to People.` });
  const noise = reply.bucket === "NOISE";

  return (
    <article className={cn(SURFACE, "space-y-3 p-4 md:p-5", reply.status === "DISCARDED" && "opacity-70")}>
      <div className="flex items-start gap-3">
        <InitialsAvatar name={reply.commenterName} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span dir="auto" className="font-semibold">
              {reply.commenterName}
            </span>
            {reply.commenterRole ? (
              <span dir="auto" className="truncate text-sm text-muted-foreground">
                {reply.commenterRole}
              </span>
            ) : null}
            {reply.status !== "DRAFT" ? <StatusPill status={reply.status} label={reply.status === "POSTED_MANUALLY" ? "Replied manually" : undefined} /> : null}
            {reply.returning ? (
              <Pill tone="teal" icon={Users}>
                Commented before
              </Pill>
            ) : null}
            {reply.injectionSuspected ? (
              <Pill tone="red" icon={ShieldAlert}>
                Addresses an AI — ignored
              </Pill>
            ) : null}
            {reply.untriaged ? <Pill tone="orange">Not classified — review it</Pill> : null}
          </div>
          <blockquote dir="auto" className="content-text mt-1.5 border-s-2 border-primary/30 ps-3 text-sm whitespace-pre-wrap text-muted-foreground">
            {reply.commentText}
          </blockquote>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums" title="Answer in this order">
          #{reply.priority}
        </span>
      </div>
      {reply.why || reply.duplicateOf ? (
        <p className="text-xs text-muted-foreground">
          {reply.why}
          {reply.duplicateOf ? `${reply.why ? " " : ""}Near-duplicate of comment ${reply.duplicateOf}.` : ""}
        </p>
      ) : null}

      {noise ? (
        <p className={cn(SUBTLE, "px-3 py-2 text-sm")}>
          <strong>Skipped:</strong> {reply.skipReason ?? "Replying gives it reach."}
        </p>
      ) : (
        <>
          {reply.likeOnly ? (
            <Pill tone="pink" icon={Heart}>
              Like it on LinkedIn: reply to the first three support comments only
            </Pill>
          ) : null}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {reply.suggestions.map((s, i) => {
              const selected = reply.selectedText === s.text;
              return (
                <div key={i} className={cn(SUBTLE, "flex flex-col gap-2.5 p-3.5", selected && "ring-2 ring-primary/40 dark:ring-primary/50")}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill tone="blue">{s.angle}</Pill>
                    {selected ? (
                      <Pill tone="green" icon={Check}>
                        Selected
                      </Pill>
                    ) : null}
                    <HumanBadge score={s.humanScore} className="ms-auto" />
                  </div>
                  <EditableText
                    key={selected ? (reply.selectedText ?? s.text) : s.text}
                    value={selected ? (reply.selectedText ?? s.text) : s.text}
                    language={reply.language}
                    editable={editable && selected}
                    onSave={(text) => save.run({ id: reply.id, text })}
                    saving={save.pending}
                    max={1250}
                    warnAt={300}
                    rows={3}
                    label={`Reply to ${reply.commenterName}`}
                    textClassName="text-sm"
                    actions={
                      editable && !selected ? (
                        <PendingButton size="sm" variant="soft" pending={select.pending} onClick={() => select.run({ id: reply.id, index: i })}>
                          Use this
                        </PendingButton>
                      ) : null
                    }
                  />
                  <DetectorDetails detector={s.detector} />
                </div>
              );
            })}
          </div>
          {reply.selectedText && !reply.suggestions.some((s) => s.text === reply.selectedText) ? (
            <div className={cn(SUBTLE, "p-3.5 ring-2 ring-primary/40")}>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">{editable ? "Your reply (edited)" : "Your reply"}</p>
              <EditableText
                key={reply.selectedText}
                value={reply.selectedText}
                language={reply.language}
                editable={editable}
                onSave={(text) => save.run({ id: reply.id, text })}
                saving={save.pending}
                max={1250}
                warnAt={300}
                rows={3}
                label={`Reply to ${reply.commenterName}`}
                copyLabel="Copy reply"
                textClassName="text-sm"
              />
            </div>
          ) : null}
        </>
      )}

      {reply.followUpSuggestion ? (
        <p className="text-xs">
          <span className="font-semibold">Next step:</span> <span className="text-muted-foreground">{reply.followUpSuggestion}</span>
        </p>
      ) : null}

      {editable || reply.bucket === "LEAD" ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
          {editable && !noise ? (
            <PendingButton size="sm" pending={markPosted.pending} onClick={() => markPosted.run({ id: reply.id })}>
              <Check /> Mark as replied manually
            </PendingButton>
          ) : null}
          {editable ? (
            <PendingButton size="sm" variant="ghost" pending={discard.pending} onClick={() => discard.run({ id: reply.id })}>
              <Trash2 /> {noise ? "Dismiss" : "Skip"}
            </PendingButton>
          ) : null}
          {reply.bucket === "LEAD" ? (
            reply.lead ? (
              <Link href={`/engagement/people/${reply.lead.id}`} className="ms-auto text-xs font-semibold text-primary hover:underline">
                In People: {reply.lead.fullName}
              </Link>
            ) : (
              <PendingButton size="sm" variant="outline" className="ms-auto" pending={lead.pending} onClick={() => lead.run({ id: reply.id })}>
                <UserPlus /> Save to People
              </PendingButton>
            )
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
