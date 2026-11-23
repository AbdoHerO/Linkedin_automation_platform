"use client";

import { Check, ChevronDown, ChevronRight, CornerDownRight, ExternalLink, Send, ShieldCheck, ThumbsUp, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { CharCount, PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { DetectorDetails, FlagList, NeedsInputList } from "@/components/engagement/detector-details";
import { commentTypeLabel, formatUtc, likeHint, textDir } from "@/lib/engagement/formats";
import type { CommentDraftView, CommentPublishingView } from "@/components/engagement/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import {
  approveCommentAction,
  discardCommentAction,
  draftFollowUpAction,
  editCommentAction,
  markCommentPostedAction,
  publishCommentAction,
  requestCommentApprovalAction,
  selectCommentOptionAction,
} from "./actions";

const MAX_FOLLOW_UP_DEPTH = 2;

export function CommentDraftCard({
  draft,
  publishing,
  defaultOpen = false,
}: {
  draft: CommentDraftView;
  publishing: CommentPublishingView;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const editable = draft.status === "DRAFT" || draft.status === "APPROVED";
  const posted = draft.status === "POSTED_MANUALLY" || draft.status === "PUBLISHED";
  const select = useServerAction(selectCommentOptionAction, { success: "Option selected." });
  const markPosted = useServerAction(markCommentPostedAction, { success: "Marked as posted by you." });
  const discard = useServerAction(discardCommentAction, { success: "Draft discarded." });
  const dir = textDir(draft.language);
  const title = draft.isFollowUp
    ? `Follow-up${draft.replierName ? ` to ${draft.replierName}` : ""}`
    : draft.authorName
      ? `${draft.authorName}${draft.authorRole ? ` · ${draft.authorRole}` : ""}`
      : "Post by an unnamed author";

  return (
    <Card id={`comment-${draft.id}`} className={cn("gap-3 py-4", draft.status === "DISCARDED" && "opacity-70")}>
      <CardHeader className="px-4">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-2 text-start" aria-expanded={open}>
          {open ? <ChevronDown className="mt-0.5 size-4 shrink-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 rtl:rotate-180" />}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-medium">{title}</span>
              <StatusBadge status={draft.status} label={draft.status === "POSTED_MANUALLY" ? "Posted by you" : undefined} />
              {draft.mode === "batch" && draft.postNumber ? <Badge variant="outline">Batch · post {draft.postNumber}</Badge> : null}
              {draft.commentType ? <Badge variant="secondary">{commentTypeLabel(draft.commentType)}</Badge> : null}
              {draft.alreadyThisWeek > 0 || draft.duplicateInBatch ? (
                <Badge variant="secondary" className="bg-amber-500/15 text-amber-700 dark:text-amber-400">
                  <TriangleAlert /> Repeat author
                </Badge>
              ) : null}
            </div>
            <p className="line-clamp-1 text-xs text-muted-foreground" dir="auto">
              {formatUtc(draft.createdAt)} · {(draft.selectedText ?? draft.postText).slice(0, 160)}
            </p>
          </div>
        </button>
      </CardHeader>

      {open ? (
        <CardContent className="space-y-4 px-4">
          {draft.isFollowUp && draft.authorReply ? (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="mb-1 text-xs font-medium text-muted-foreground">{draft.replierName ?? "They"} replied:</p>
              <p dir="auto" className="content-text whitespace-pre-wrap">
                {draft.authorReply}
              </p>
            </div>
          ) : (
            <details className="rounded-lg border bg-muted/30 p-3 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                The post{draft.postUrl ? "" : " (no URL)"} · {draft.postText.length} characters
              </summary>
              <p dir="auto" className="content-text mt-2 whitespace-pre-wrap">
                {draft.postText}
              </p>
              {draft.postUrl ? (
                <a href={draft.postUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-[#0A66C2] hover:underline">
                  Open on LinkedIn <ExternalLink className="size-3" />
                </a>
              ) : null}
            </details>
          )}

          {draft.summary || draft.gap || draft.closingQuestion ? (
            <div className="space-y-1 text-xs text-muted-foreground">
              {draft.summary ? <p>The post says: {draft.summary}</p> : null}
              {draft.closingQuestion ? <p>Closing question: “{draft.closingQuestion}”</p> : null}
              {draft.gap ? <p>What it skipped: {draft.gap}</p> : null}
            </div>
          ) : null}

          <LikeHintNote draft={draft} />
          {draft.alreadyThisWeek > 0 || draft.duplicateInBatch ? (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-xs">
              {draft.duplicateInBatch ? "This author appears more than once in this round. " : ""}
              {draft.alreadyThisWeek > 0
                ? `You already have ${draft.alreadyThisWeek} comment${draft.alreadyThisWeek === 1 ? "" : "s"} on ${draft.authorName ?? "this author"}'s posts in the last 7 days (${draft.postedThisWeek} marked posted). `
                : ""}
              Commenting on the same people every day is visible.
            </p>
          ) : null}
          {draft.isFollowUp && draft.shouldFollowUp === false ? (
            <p className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2 text-xs">
              <strong>A like is enough here.</strong> {draft.followUpSkipReason ?? "Their reply closes the conversation."}
            </p>
          ) : null}

          <div className={cn("grid gap-3", draft.options.length > 1 && "md:grid-cols-2", draft.options.length > 2 && "xl:grid-cols-3")}>
            {draft.options.map((option, index) => {
              const selected = draft.selectedIndex === index;
              return (
                <div key={index} className={cn("flex flex-col gap-2 rounded-xl border p-3", selected && "border-[#0A66C2] ring-1 ring-[#0A66C2]/40")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold tracking-wide">[{commentTypeLabel(option.type)}]</span>
                    {index === draft.recommendedIndex && draft.options.length > 1 ? <Badge className="bg-[#0A66C2] text-white">Recommended</Badge> : null}
                    {selected ? (
                      <Badge variant="secondary">
                        <Check /> Selected
                      </Badge>
                    ) : null}
                  </div>
                  <p dir={dir} className="content-text flex-1 text-sm whitespace-pre-wrap">
                    {option.text}
                  </p>
                  <p className="text-xs text-muted-foreground">{option.reason}</p>
                  <FlagList flags={option.flags} />
                  <DetectorDetails detector={option.detector} />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={option.text} />
                    {editable && !selected ? (
                      <PendingButton size="sm" variant="secondary" pending={select.pending} onClick={() => select.run({ id: draft.id, index })}>
                        Use this
                      </PendingButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          {draft.recommendationReason && draft.options.length > 1 ? (
            <p className="text-xs text-muted-foreground">
              <strong>Why the recommended one:</strong> {draft.recommendationReason}
            </p>
          ) : null}

          <NeedsInputList items={draft.needsInput} />
          {draft.notes.length ? (
            <ul className="list-disc space-y-0.5 ps-5 text-xs text-muted-foreground">
              {draft.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          ) : null}

          {draft.selectedText ? (
            <SelectedComment key={`${draft.selectedText}-${draft.status}`} draft={draft} editable={editable} />
          ) : editable ? (
            <p className="text-xs text-muted-foreground">Choose one (“Use this”), copy it, post it on LinkedIn, then press “I posted it”.</p>
          ) : null}

          {editable ? (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <PendingButton size="sm" pending={markPosted.pending} disabled={!draft.selectedText} onClick={() => markPosted.run({ id: draft.id })}>
                <Check /> I posted it
              </PendingButton>
              <PendingButton size="sm" variant="ghost" pending={discard.pending} onClick={() => discard.run({ id: draft.id })}>
                <Trash2 /> Discard
              </PendingButton>
              {publishing.available && draft.selectedText ? <ApiPublishControls draft={draft} /> : null}
              {!publishing.available ? <span className="text-xs text-muted-foreground">{publishing.message}</span> : null}
            </div>
          ) : null}

          {posted && draft.depth < MAX_FOLLOW_UP_DEPTH ? <FollowUpForm parentId={draft.id} authorName={draft.authorName} /> : null}

          {draft.followUps.length ? (
            <div className="space-y-3 border-s ps-4">
              {draft.followUps.map((f) => (
                <div key={f.id} className="flex gap-2">
                  <CornerDownRight className="mt-5 size-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
                  <div className="min-w-0 flex-1">
                    <CommentDraftCard draft={f} publishing={publishing} defaultOpen />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

/** "Worth a like?": honest advice only. The app cannot like a post; the owner does it on LinkedIn. */
function LikeHintNote({ draft }: { draft: CommentDraftView }) {
  const hint = likeHint(draft);
  if (!hint) return null;
  const likeOnly = hint.kind === "LIKE_ONLY";
  return (
    <div className={cn("flex gap-2 rounded-lg border p-2 text-xs", likeOnly ? "border-amber-500/30 bg-amber-500/5" : "border-sky-500/30 bg-sky-500/5")}>
      <ThumbsUp className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p>
        <span className="text-muted-foreground">Worth a like?</span> <strong>{hint.title}.</strong> {hint.detail} <span className="text-muted-foreground">You like posts on LinkedIn yourself: the app cannot.</span>
      </p>
    </div>
  );
}

function SelectedComment({ draft, editable }: { draft: CommentDraftView; editable: boolean }) {
  const [text, setText] = useState(draft.selectedText ?? "");
  const save = useServerAction(editCommentAction, { success: "Comment updated." });
  const changed = text.trim() !== (draft.selectedText ?? "").trim();
  return (
    <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium">{editable ? "Your comment (edit before posting)" : "The comment you posted"}</p>
        <CharCount value={text} max={1250} warnAt={500} />
      </div>
      {editable ? (
        <ContentTextarea language={draft.language} value={text} onChange={(e) => setText(e.target.value)} rows={4} aria-label="Selected comment" />
      ) : (
        <p dir={textDir(draft.language)} className="content-text text-sm whitespace-pre-wrap">
          {draft.selectedText}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} label="Copy comment" />
        {editable && changed ? (
          <PendingButton size="sm" variant="secondary" pending={save.pending} onClick={() => save.run({ id: draft.id, text })}>
            Save edit
          </PendingButton>
        ) : null}
      </div>
      {draft.publishedCommentUrn ? <p className="text-xs text-muted-foreground">Published as {draft.publishedCommentUrn}</p> : null}
    </div>
  );
}

function ApiPublishControls({ draft }: { draft: CommentDraftView }) {
  const request = useServerAction(requestCommentApprovalAction, { success: "Approval requested. Review the text, then approve it." });
  const approve = useServerAction(approveCommentAction, { success: "Comment approved for publishing." });
  const publish = useServerAction(publishCommentAction, { success: "Comment published on LinkedIn." });
  if (!draft.approval) {
    return (
      <PendingButton size="sm" variant="outline" pending={request.pending} onClick={() => request.run({ id: draft.id })}>
        <ShieldCheck /> Request approval to publish via API
      </PendingButton>
    );
  }
  if (draft.approval.status === "PENDING") {
    return (
      <PendingButton
        size="sm"
        variant="outline"
        pending={approve.pending}
        onClick={() => approve.run({ approvalId: draft.approval!.id, expectedText: draft.selectedText ?? "" })}
      >
        <ShieldCheck /> Approve this exact text
      </PendingButton>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" disabled={publish.pending}>
          <Send /> Publish via LinkedIn API
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Publish this comment on LinkedIn?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>The approved text is posted under {draft.authorName ?? "the post"} as you. This cannot be undone from the app.</p>
              <p dir={textDir(draft.language)} className="content-text rounded-lg border bg-muted/30 p-2 text-sm whitespace-pre-wrap text-foreground">
                {draft.selectedText}
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => publish.run({ id: draft.id, confirmed: true })}>Publish</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function FollowUpForm({ parentId, authorName }: { parentId: string; authorName: string | null }) {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [replier, setReplier] = useState(authorName ?? "");
  const followUp = useServerAction(draftFollowUpAction, {
    success: (d) => (d.shouldFollowUp ? "Follow-up drafted." : "Drafted, but a like may be enough here."),
    onSuccess: () => {
      setReply("");
      setOpen(false);
    },
  });
  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <CornerDownRight className="rtl:-scale-x-100" /> Someone replied? Draft a follow-up
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <p className="text-xs font-medium">Paste the reply to your comment</p>
      <Input value={replier} onChange={(e) => setReplier(e.target.value)} placeholder="Who replied (name)" maxLength={120} aria-label="Who replied" />
      <ContentTextarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} placeholder="Their reply…" aria-label="Their reply" />
      <div className="flex gap-2">
        <PendingButton size="sm" pending={followUp.pending} disabled={reply.trim().length < 2} onClick={() => followUp.run({ parentId, reply, replierName: replier || undefined })}>
          Draft follow-up
        </PendingButton>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
