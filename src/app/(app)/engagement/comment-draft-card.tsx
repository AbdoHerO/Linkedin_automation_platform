"use client";

import { Check, ChevronDown, CornerDownRight, ExternalLink, Send, ShieldCheck, Sparkles, ThumbsUp, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { PendingButton } from "@/components/app/form-controls";
import { IconBadge, InitialsAvatar, Pill } from "@/components/app/kit";
import { HumanBadge, Note, StatusPill, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { DetectorDetails, FlagList, NeedsInputList } from "@/components/engagement/detector-details";
import { EditableText } from "@/components/engagement/editable-text";
import type { CommentDraftView, CommentOptionView, CommentPublishingView } from "@/components/engagement/types";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";
import { formatUtc, likeHint, textDir } from "@/lib/engagement/formats";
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
import { commentTypeMeta } from "./comment-types";

const MAX_FOLLOW_UP_DEPTH = 2;

/** Where the draft renders: "top" on the page canvas (suggestion cards are white cards), "card" inside a white card, "nested" one level deeper. */
type Level = "top" | "card" | "nested";

const OPTION_SURFACE: Record<Level, string> = {
  top: cn(SURFACE, "p-4 md:p-5"),
  card: cn(SUBTLE, "p-4"),
  nested: "rounded-2xl bg-card p-4 ring-1 ring-black/[0.04] dark:ring-white/[0.07]",
};

function draftTitle(draft: CommentDraftView): string {
  if (draft.isFollowUp) return `Follow-up${draft.replierName ? ` to ${draft.replierName}` : ""}`;
  return draft.authorName ?? "Post by an unnamed author";
}

/**
 * A comment draft. On the page canvas (`standalone`), the suggestions are cards of their own (the mockup's
 * "Suggestions"); in a list, the draft is a white card that opens in place.
 */
export function CommentDraftCard({
  draft,
  publishing,
  defaultOpen = false,
  standalone = false,
  nested = false,
}: {
  draft: CommentDraftView;
  publishing: CommentPublishingView;
  defaultOpen?: boolean;
  standalone?: boolean;
  nested?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  if (standalone) {
    return (
      <div id={`comment-${draft.id}`} className="scroll-mt-24 space-y-3">
        <div className={cn(SURFACE, "space-y-3 p-4")}>
          <DraftHeader draft={draft} showExcerpt={false} />
          <DraftContext draft={draft} />
        </div>
        <DraftBody draft={draft} publishing={publishing} level="top" />
      </div>
    );
  }

  return (
    <article
      id={`comment-${draft.id}`}
      className={cn(
        "scroll-mt-24 p-4",
        nested ? "rounded-2xl bg-muted/50 ring-1 ring-black/[0.03] dark:bg-white/[0.03] dark:ring-white/[0.06]" : SURFACE,
        draft.status === "DISCARDED" && "opacity-70",
      )}
    >
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl text-start outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={open}>
        <DraftHeader draft={draft} showExcerpt={!open} />
        <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <div className="mt-4 space-y-4">
          <DraftContext draft={draft} />
          <DraftBody draft={draft} publishing={publishing} level={nested ? "nested" : "card"} />
        </div>
      ) : null}
    </article>
  );
}

function DraftHeader({ draft, showExcerpt }: { draft: CommentDraftView; showExcerpt: boolean }) {
  const type = draft.commentType ? commentTypeMeta(draft.commentType) : null;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      {draft.isFollowUp ? <IconBadge icon={CornerDownRight} tone="violet" className="rtl:-scale-x-100" /> : <InitialsAvatar name={draft.authorName ?? "?"} size={40} />}
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span dir="auto" className="truncate font-semibold">
            {draftTitle(draft)}
          </span>
          {!draft.isFollowUp && draft.authorRole ? (
            <span dir="auto" className="hidden truncate text-sm text-muted-foreground sm:inline">
              {draft.authorRole}
            </span>
          ) : null}
          <StatusPill status={draft.status} label={draft.status === "POSTED_MANUALLY" ? "Posted by you" : undefined} />
          {draft.mode === "batch" && draft.postNumber ? <Pill tone="slate">Post {draft.postNumber}</Pill> : null}
          {type && showExcerpt ? (
            <Pill tone={type.tone} icon={type.icon}>
              {type.label}
            </Pill>
          ) : null}
          {draft.alreadyThisWeek > 0 || draft.duplicateInBatch ? (
            <Pill tone="amber" icon={TriangleAlert}>
              Repeat author
            </Pill>
          ) : null}
        </div>
        <p className="line-clamp-1 text-xs text-muted-foreground" dir="auto">
          {formatUtc(draft.createdAt)}
          {showExcerpt ? ` · ${(draft.selectedText ?? draft.postText).slice(0, 160)}` : null}
        </p>
      </div>
    </div>
  );
}

/** The post (or the reply being answered), what Claude read in it, and the "worth a like?" advice. */
function DraftContext({ draft }: { draft: CommentDraftView }) {
  const hint = likeHint(draft);
  return (
    <div className="space-y-2.5">
      {draft.isFollowUp && draft.authorReply ? (
        <div className={cn(SUBTLE, "p-3 text-sm")}>
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{draft.replierName ?? "They"} replied:</p>
          <p dir="auto" className="content-text whitespace-pre-wrap">
            {draft.authorReply}
          </p>
        </div>
      ) : (
        <details className={cn(SUBTLE, "group px-3 py-2 text-sm")}>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted-foreground select-none">
            <ChevronDown className="size-3.5 transition group-open:rotate-180" aria-hidden />
            The post · {draft.postText.length} characters
            {draft.postUrl ? (
              <a href={draft.postUrl} target="_blank" rel="noopener noreferrer" className="ms-auto inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                Open on LinkedIn <ExternalLink className="size-3" />
              </a>
            ) : null}
          </summary>
          <div className="mt-2 space-y-2">
            {draft.closingQuestion ? <p className="text-xs text-muted-foreground">Closing question: “{draft.closingQuestion}”</p> : null}
            {draft.gap ? <p className="text-xs text-muted-foreground">What it skipped: {draft.gap}</p> : null}
            <p dir="auto" className="content-text whitespace-pre-wrap">
              {draft.postText}
            </p>
          </div>
        </details>
      )}

      {draft.summary || hint?.kind === "COMMENT" ? (
        <p className="text-sm text-muted-foreground">
          {hint?.kind === "COMMENT" ? (
            <Pill tone="blue" icon={ThumbsUp} className="me-2 align-middle">
              <span title={hint.detail}>{hint.title}</span>
            </Pill>
          ) : null}
          {draft.summary ? (
            <>
              <span className="font-semibold text-foreground">The post says:</span> {draft.summary}
            </>
          ) : null}
        </p>
      ) : null}
      {hint?.kind === "LIKE_ONLY" ? (
        <Note tone="amber" icon={ThumbsUp}>
          <strong>{hint.title}.</strong> {hint.detail}
        </Note>
      ) : null}
      {draft.alreadyThisWeek > 0 || draft.duplicateInBatch ? (
        <Note tone="amber" icon={TriangleAlert}>
          {draft.duplicateInBatch ? "This author appears more than once in this round. " : ""}
          {draft.alreadyThisWeek > 0
            ? `${draft.alreadyThisWeek} comment${draft.alreadyThisWeek === 1 ? "" : "s"} on ${draft.authorName ?? "this author"}'s posts in the last 7 days (${draft.postedThisWeek} posted).`
            : ""}
        </Note>
      ) : null}
      {draft.isFollowUp && draft.shouldFollowUp === false ? (
        <Note tone="blue" icon={ThumbsUp}>
          <strong>A like is enough here.</strong> {draft.followUpSkipReason ?? "Their reply closes the conversation."}
        </Note>
      ) : null}
    </div>
  );
}

function DraftBody({ draft, publishing, level }: { draft: CommentDraftView; publishing: CommentPublishingView; level: Level }) {
  const editable = draft.status === "DRAFT" || draft.status === "APPROVED";
  const posted = draft.status === "POSTED_MANUALLY" || draft.status === "PUBLISHED";
  const select = useServerAction(selectCommentOptionAction, { success: "Option selected." });
  const selectQuietly = useServerAction(selectCommentOptionAction, { success: null });
  const markPosted = useServerAction(markCommentPostedAction, { success: "Marked as posted by you." });
  const discard = useServerAction(discardCommentAction, { success: "Draft discarded." });
  const busy = select.pending || selectQuietly.pending || markPosted.pending;

  /** "I posted it" on a suggestion: select it first when it is not the chosen one, then mark the draft posted. */
  const postOption = async (index: number) => {
    if (draft.selectedIndex !== index || !draft.selectedText) {
      const res = await selectQuietly.run({ id: draft.id, index });
      if (!res.ok) return;
    }
    await markPosted.run({ id: draft.id });
  };

  const recommended = (index: number) => index === draft.recommendedIndex && draft.options.length > 1;
  const finalIndex = draft.selectedIndex !== null && draft.options[draft.selectedIndex] ? draft.selectedIndex : null;

  return (
    <div className="space-y-3">
      {editable ? (
        draft.options.map((option, index) => {
          const selected = draft.selectedIndex === index;
          return (
            <SuggestionCard
              key={index}
              draft={draft}
              option={option}
              level={level}
              selected={selected}
              recommended={recommended(index)}
              actions={
                <>
                  {!selected ? (
                    <PendingButton size="sm" variant="soft" pending={select.pending} disabled={busy} onClick={() => select.run({ id: draft.id, index })}>
                      Use this
                    </PendingButton>
                  ) : null}
                  <PendingButton size="sm" pending={markPosted.pending || selectQuietly.pending} disabled={busy} onClick={() => void postOption(index)}>
                    <Send className="rtl:-scale-x-100" /> I posted it
                  </PendingButton>
                </>
              }
            />
          );
        })
      ) : draft.selectedText ? (
        <SuggestionCard
          draft={draft}
          option={finalIndex !== null ? draft.options[finalIndex] : null}
          level={level}
          selected
          recommended={false}
          final
        />
      ) : null}

      {!editable && draft.options.length ? (
        <details className="group text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-muted-foreground select-none hover:text-foreground">
            <ChevronDown className="size-3.5 transition group-open:rotate-180" aria-hidden /> All suggestions ({draft.options.length})
          </summary>
          <div className="mt-2 space-y-2">
            {draft.options.map((option, index) => (
              <SuggestionCard key={index} draft={draft} option={option} level={level === "top" ? "card" : "nested"} selected={false} recommended={recommended(index)} compact />
            ))}
          </div>
        </details>
      ) : null}

      {editable && draft.recommendationReason && draft.options.length > 1 ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Why the recommended one:</span> {draft.recommendationReason}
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

      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <PendingButton size="sm" variant="ghost" pending={discard.pending} onClick={() => discard.run({ id: draft.id })}>
            <Trash2 /> Discard
          </PendingButton>
          {publishing.available && draft.selectedText ? <ApiPublishControls draft={draft} /> : null}
        </div>
      ) : null}

      {posted && draft.depth < MAX_FOLLOW_UP_DEPTH ? <FollowUpForm parentId={draft.id} authorName={draft.authorName} /> : null}

      {draft.followUps.length ? (
        <div className="space-y-3 border-s-2 border-dashed border-border ps-4">
          {draft.followUps.map((f) => (
            <CommentDraftCard key={f.id} draft={f} publishing={publishing} defaultOpen nested={level !== "top"} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * One suggestion: type, text, human score, Copy and "I posted it". The chosen one can be edited in place; a
 * posted draft shows the comment you posted (`final`).
 */
function SuggestionCard({
  draft,
  option,
  level,
  selected,
  recommended,
  actions,
  final = false,
  compact = false,
}: {
  draft: CommentDraftView;
  option: CommentOptionView | null;
  level: Level;
  selected: boolean;
  recommended: boolean;
  actions?: React.ReactNode;
  final?: boolean;
  compact?: boolean;
}) {
  const editable = draft.status === "DRAFT" || draft.status === "APPROVED";
  const save = useServerAction(editCommentAction, { success: "Comment updated." });
  const type = commentTypeMeta(option?.type ?? draft.commentType);
  const text = (selected ? draft.selectedText : null) ?? option?.text ?? "";
  const score = selected ? (draft.humanScore ?? option?.humanScore) : option?.humanScore;

  return (
    <div className={cn(OPTION_SURFACE[level], "flex gap-3.5", selected && !final && "ring-2 ring-primary/40 dark:ring-primary/50", compact && "p-3")}>
      {compact ? null : <IconBadge icon={type.icon} tone={type.tone} size="lg" className="hidden sm:inline-flex" />}
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={type.tone} icon={compact ? type.icon : undefined}>
            <span title={type.hint ?? undefined}>{type.label}</span>
          </Pill>
          {recommended ? (
            <Pill tone="blue" icon={Sparkles}>
              Recommended
            </Pill>
          ) : null}
          {selected && !final ? (
            <Pill tone="green" icon={Check}>
              Selected
            </Pill>
          ) : null}
          <HumanBadge score={score} className="ms-auto" />
        </div>
        {compact ? (
          <div className="flex items-start gap-2">
            <p dir={textDir(draft.language)} className="content-text flex-1 text-sm whitespace-pre-wrap">
              {text}
            </p>
            <CopyButton text={text} size="icon" variant="ghost" />
          </div>
        ) : (
          <EditableText
            key={`${text}-${draft.status}`}
            value={text}
            language={draft.language}
            editable={editable && selected}
            onSave={(t) => save.run({ id: draft.id, text: t })}
            saving={save.pending}
            max={1250}
            warnAt={500}
            label="Selected comment"
            actions={actions}
          />
        )}
        {!compact && option?.reason && !final ? <p className="text-xs text-muted-foreground">{option.reason}</p> : null}
        {!compact && option && !final ? (
          <>
            <FlagList flags={option.flags} />
            <DetectorDetails detector={option.detector} />
          </>
        ) : null}
        {final && draft.publishedCommentUrn ? <p className="text-xs text-muted-foreground">Published as {draft.publishedCommentUrn}</p> : null}
      </div>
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
              <p dir={textDir(draft.language)} className={cn(SUBTLE, "content-text p-2 text-sm whitespace-pre-wrap text-foreground")}>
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
    <div className={cn(SUBTLE, "space-y-2 p-3")}>
      <p className="text-xs font-semibold">Paste the reply to your comment</p>
      <Input value={replier} onChange={(e) => setReplier(e.target.value)} placeholder="Who replied (name)" maxLength={120} aria-label="Who replied" dir="auto" />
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
