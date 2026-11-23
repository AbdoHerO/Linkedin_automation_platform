"use client";

import { Check, Heart, ShieldAlert, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { CharCount, PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { DetectorDetails } from "@/components/engagement/detector-details";
import { textDir } from "@/lib/engagement/formats";
import type { ReplyDraftView } from "@/components/engagement/types";
import { Badge } from "@/components/ui/badge";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { createLeadFromReplyAction, discardReplyAction, editReplyAction, markReplyPostedAction, selectReplyAction } from "../actions";

export function ReplyCard({ reply }: { reply: ReplyDraftView }) {
  const editable = reply.status === "DRAFT" || reply.status === "APPROVED";
  const select = useServerAction(selectReplyAction, { success: null });
  const markPosted = useServerAction(markReplyPostedAction, { success: "Marked as replied." });
  const discard = useServerAction(discardReplyAction, { success: "Skipped." });
  const lead = useServerAction(createLeadFromReplyAction, { success: (d) => `${d.fullName} saved to People.` });
  const dir = textDir(reply.language);
  const noise = reply.bucket === "NOISE";

  return (
    <div className={cn("space-y-3 rounded-xl border p-4", !editable && "bg-muted/20", reply.status === "DISCARDED" && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">#{reply.priority}</span>
        <span className="font-medium">{reply.commenterName}</span>
        {reply.commenterRole ? <span className="text-sm text-muted-foreground">· {reply.commenterRole}</span> : null}
        {reply.status !== "DRAFT" ? <StatusBadge status={reply.status} label={reply.status === "POSTED_MANUALLY" ? "Replied manually" : undefined} /> : null}
        {reply.returning ? (
          <Badge variant="secondary">
            <Users /> Commented before
          </Badge>
        ) : null}
        {reply.injectionSuspected ? (
          <Badge variant="destructive">
            <ShieldAlert /> Addresses an AI — ignored
          </Badge>
        ) : null}
        {reply.untriaged ? <Badge variant="outline">Not classified — review it</Badge> : null}
      </div>

      <blockquote dir="auto" className="content-text border-s-2 ps-3 text-sm whitespace-pre-wrap text-muted-foreground">
        {reply.commentText}
      </blockquote>
      {reply.why ? <p className="text-xs text-muted-foreground">{reply.why}</p> : null}
      {reply.duplicateOf ? <p className="text-xs text-muted-foreground">Near-duplicate of comment {reply.duplicateOf}.</p> : null}

      {noise ? (
        <p className="text-sm">
          <strong>Skipped:</strong> {reply.skipReason ?? "Replying gives it reach."}
        </p>
      ) : (
        <>
          {reply.likeOnly ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Heart className="size-3.5" /> Like it on LinkedIn. Reply to the first three SUPPORT comments only.
            </p>
          ) : null}
          <div className="grid gap-2 md:grid-cols-2">
            {reply.suggestions.map((s, i) => {
              const selected = reply.selectedText === s.text;
              return (
                <div key={i} className={cn("flex flex-col gap-2 rounded-lg border p-3", selected && "border-[#0A66C2] ring-1 ring-[#0A66C2]/40")}>
                  <p className="text-xs font-medium text-muted-foreground">{s.angle}</p>
                  <p dir={dir} className="content-text flex-1 text-sm whitespace-pre-wrap">
                    {s.text}
                  </p>
                  <DetectorDetails detector={s.detector} />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={s.text} />
                    {editable && !selected ? (
                      <PendingButton size="sm" variant="secondary" pending={select.pending} onClick={() => select.run({ id: reply.id, index: i })}>
                        Use this
                      </PendingButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          {reply.selectedText ? <SelectedReply key={reply.selectedText} reply={reply} editable={editable} /> : null}
        </>
      )}

      {reply.followUpSuggestion ? (
        <p className="text-xs">
          <strong>Next step:</strong> {reply.followUpSuggestion}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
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
            <Link href={`/engagement/people/${reply.lead.id}`} className="text-xs text-[#0A66C2] hover:underline">
              In People: {reply.lead.fullName}
            </Link>
          ) : (
            <PendingButton size="sm" variant="outline" pending={lead.pending} onClick={() => lead.run({ id: reply.id })}>
              <UserPlus /> Save to People
            </PendingButton>
          )
        ) : null}
      </div>
    </div>
  );
}

function SelectedReply({ reply, editable }: { reply: ReplyDraftView; editable: boolean }) {
  const [text, setText] = useState(reply.selectedText ?? "");
  const save = useServerAction(editReplyAction, { success: "Reply updated." });
  const changed = text.trim() !== (reply.selectedText ?? "").trim();
  return (
    <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">{editable ? "Your reply (edit before pasting)" : "Your reply"}</p>
        <CharCount value={text} max={1250} warnAt={300} />
      </div>
      {editable ? (
        <ContentTextarea language={reply.language} rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Reply to ${reply.commenterName}`} />
      ) : (
        <p dir={textDir(reply.language)} className="content-text text-sm whitespace-pre-wrap">
          {reply.selectedText}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} label="Copy reply" />
        {editable && changed ? (
          <PendingButton size="sm" variant="secondary" pending={save.pending} onClick={() => save.run({ id: reply.id, text })}>
            Save edit
          </PendingButton>
        ) : null}
      </div>
    </div>
  );
}
