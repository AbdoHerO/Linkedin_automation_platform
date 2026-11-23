"use client";

import { Clock, Gauge, Reply } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { LanguageSelect, PendingButton, isRtlLanguage } from "@/components/app/form-controls";
import { Pill } from "@/components/app/kit";
import { HumanBadge, SUBTLE } from "@/components/engagement/bento";
import { NeedsInputList } from "@/components/engagement/detector-details";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import type { ThreadCheckAnalysis, ThreadStage } from "@/services/engagement-monitor";

import { checkThreadAction } from "./monitor-actions";
import { StageBadge } from "./stage-badge";

const TIMING_NOTE = "Timing windows are heuristics from linkedin-thread-monitor (the skill author's observations), not LinkedIn data.";

export function ThreadResult({ stage, draft, language }: { stage: ThreadStage; draft: ThreadCheckAnalysis | null; language?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <StageBadge stage={stage.stage} />
        <Pill tone="slate" icon={Gauge}>
          Priority: {stage.priority.toLowerCase()}
        </Pill>
        {stage.respondWithin ? (
          <Pill tone="orange" icon={Clock}>
            Respond within {stage.respondWithin}
          </Pill>
        ) : null}
        {stage.checkBackAt ? <Pill tone="slate">Check back after {stage.checkBackAt.slice(11, 16)} UTC</Pill> : null}
      </div>
      <p className="text-sm">{stage.guidance}</p>
      {draft ? (
        <div className="space-y-2.5">
          <p className="text-sm text-muted-foreground">{draft.read}</p>
          {draft.options.map((o, i) => (
            <div key={i} className="space-y-2 rounded-2xl bg-card p-3.5 ring-1 ring-black/[0.04] dark:ring-white/[0.07]">
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone="blue">
                  Option {i + 1} · {o.approach}
                </Pill>
                <HumanBadge score={typeof o.humanScore === "number" ? o.humanScore : null} className="ms-auto" />
                <CopyButton text={o.text} size="icon" variant="ghost" />
              </div>
              <p className="content-text text-sm whitespace-pre-wrap" dir={isRtlLanguage(language) ? "rtl" : "auto"}>
                {o.text}
              </p>
            </div>
          ))}
          <NeedsInputList items={draft.needsInput} />
          {draft.avoid.length ? <p className="text-xs text-muted-foreground">Avoid: {draft.avoid.join(" · ")}</p> : null}
        </div>
      ) : null}
      <p className="text-[11px] text-muted-foreground">{TIMING_NOTE}</p>
    </div>
  );
}

const toIso = (local: string) => (local ? new Date(local).toISOString() : "");

export function ThreadCheckForm() {
  const [postAuthor, setPostAuthor] = useState("");
  const [postAuthorHeadline, setPostAuthorHeadline] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [postText, setPostText] = useState("");
  const [myComment, setMyComment] = useState("");
  const [commentedAt, setCommentedAt] = useState("");
  const [authorReply, setAuthorReply] = useState("");
  const [authorRepliedAt, setAuthorRepliedAt] = useState("");
  const [myReplies, setMyReplies] = useState("0");
  const [deleted, setDeleted] = useState(false);
  const [language, setLanguage] = useState("EN");
  const [result, setResult] = useState<{ stage: ThreadStage; draft: ThreadCheckAnalysis | null } | null>(null);
  const check = useServerAction(checkThreadAction, { onSuccess: (r) => setResult({ stage: r.stage, draft: r.draft }) });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setResult(null);
          void check.run({
            postAuthor,
            postAuthorHeadline,
            postUrl,
            postText,
            myComment,
            commentedAt: toIso(commentedAt),
            authorReply,
            authorRepliedAt: toIso(authorRepliedAt),
            myRepliesInThread: Number(myReplies) || 0,
            authorDeletedReply: deleted,
            language,
          });
        }}
      >
        <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="thr-author">Post author</FieldLabel>
            <Input id="thr-author" value={postAuthor} onChange={(e) => setPostAuthor(e.target.value)} required maxLength={120} dir="auto" />
          </Field>
          <Field>
            <FieldLabel htmlFor="thr-headline">Author headline (optional)</FieldLabel>
            <Input id="thr-headline" value={postAuthorHeadline} onChange={(e) => setPostAuthorHeadline(e.target.value)} maxLength={300} dir="auto" />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="thr-mine">My comment</FieldLabel>
            <Textarea id="thr-mine" value={myComment} onChange={(e) => setMyComment(e.target.value)} rows={2} maxLength={3000} required dir="auto" className="content-text" />
          </Field>
          <Field>
            <FieldLabel htmlFor="thr-when">When I commented</FieldLabel>
            <Input id="thr-when" type="datetime-local" value={commentedAt} onChange={(e) => setCommentedAt(e.target.value)} required />
          </Field>
          <Field>
            <FieldLabel htmlFor="thr-count">My replies already under my comment</FieldLabel>
            <Input id="thr-count" type="number" min={0} max={20} value={myReplies} onChange={(e) => setMyReplies(e.target.value)} />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="thr-reply">The author&apos;s reply (leave empty if none yet)</FieldLabel>
            <Textarea id="thr-reply" value={authorReply} onChange={(e) => setAuthorReply(e.target.value)} rows={2} maxLength={3000} dir="auto" className="content-text" />
          </Field>
          <Field>
            <FieldLabel htmlFor="thr-reply-when">When they replied</FieldLabel>
            <Input
              id="thr-reply-when"
              type="datetime-local"
              value={authorRepliedAt}
              onChange={(e) => setAuthorRepliedAt(e.target.value)}
              required={Boolean(authorReply.trim())}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="thr-lang">Draft language</FieldLabel>
            <LanguageSelect id="thr-lang" value={language} onValueChange={setLanguage} />
          </Field>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Checkbox id="thr-deleted" checked={deleted} onCheckedChange={(v) => setDeleted(v === true)} />
            <Label htmlFor="thr-deleted" className="font-normal">
              The author deleted their reply
            </Label>
          </div>
          <details className="group sm:col-span-2">
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground select-none hover:text-foreground">Post URL and text (optional context)</summary>
            <div className="mt-3 grid gap-4">
              <Field>
                <FieldLabel htmlFor="thr-url">Post URL (optional)</FieldLabel>
                <Input id="thr-url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} inputMode="url" placeholder="https://www.linkedin.com/posts/…" />
              </Field>
              <Field>
                <FieldLabel htmlFor="thr-post">Post text (optional context)</FieldLabel>
                <Textarea id="thr-post" value={postText} onChange={(e) => setPostText(e.target.value)} rows={3} maxLength={10_000} dir="auto" className="content-text" />
              </Field>
            </div>
          </details>
        </FieldGroup>
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">Times use your browser&apos;s time zone.</p>
          <PendingButton type="submit" pending={check.pending} disabled={!postAuthor.trim() || !myComment.trim() || !commentedAt}>
            Check thread
          </PendingButton>
        </div>
      </form>
      <div className={cn(SUBTLE, "p-4")}>
        {result ? (
          <ThreadResult stage={result.stage} draft={result.draft} language={language} />
        ) : (
          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <Reply className="size-6 text-muted-foreground/60 rtl:-scale-x-100" aria-hidden />
            <p className="max-w-xs">The thread stage, how soon to respond, and reply options while it is still warm.</p>
          </div>
        )}
      </div>
    </div>
  );
}
