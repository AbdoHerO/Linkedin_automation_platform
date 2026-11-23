"use client";

import { Clock } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { LanguageSelect, PendingButton, isRtlLanguage } from "@/components/app/form-controls";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import type { ThreadCheckAnalysis, ThreadStage } from "@/services/engagement-monitor";

import { checkThreadAction } from "./monitor-actions";
import { StageBadge } from "./stage-badge";

const TIMING_NOTE =
  "Timing windows are heuristics from linkedin-skills/linkedin-thread-monitor (the skill author's observations), not LinkedIn data.";

export function ThreadResult({ stage, draft, language }: { stage: ThreadStage; draft: ThreadCheckAnalysis | null; language?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StageBadge stage={stage.stage} />
        <span className="text-sm text-muted-foreground">Priority: {stage.priority.toLowerCase()}</span>
        {stage.respondWithin ? (
          <span className="inline-flex items-center gap-1 text-sm">
            <Clock className="size-3.5" /> Respond within {stage.respondWithin}
          </span>
        ) : null}
        {stage.checkBackAt ? <span className="text-sm text-muted-foreground">Check back after {stage.checkBackAt.slice(11, 16)} UTC</span> : null}
      </div>
      <p className="text-sm">{stage.guidance}</p>
      {draft ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{draft.read}</p>
          {draft.options.map((o, i) => (
            <div key={i} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Option {i + 1} · {o.approach}
                  {typeof o.humanScore === "number" ? ` · human score ${o.humanScore}/100` : ""}
                </span>
                <CopyButton text={o.text} size="sm" variant="ghost" />
              </div>
              <p className="content-text text-sm whitespace-pre-wrap" dir={isRtlLanguage(language) ? "rtl" : "auto"}>
                {o.text}
              </p>
            </div>
          ))}
          {draft.needsInput.length ? (
            <Alert>
              <AlertTitle>Fill these in before posting</AlertTitle>
              <AlertDescription>
                <ul className="list-disc ps-4">
                  {draft.needsInput.map((n) => (
                    <li key={n.placeholder}>
                      <code>{n.placeholder}</code>: {n.question}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}
          {draft.avoid.length ? <p className="text-xs text-muted-foreground">Avoid: {draft.avoid.join(" · ")}</p> : null}
          <p className="text-xs text-muted-foreground">Copy a reply and post it yourself on LinkedIn. The app does not post comments.</p>
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">{TIMING_NOTE}</p>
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
    <div className="grid gap-6 lg:grid-cols-2">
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
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="thr-author">Post author</FieldLabel>
            <Input id="thr-author" value={postAuthor} onChange={(e) => setPostAuthor(e.target.value)} required maxLength={120} dir="auto" />
          </Field>
          <Field>
            <FieldLabel htmlFor="thr-headline">Author headline (optional)</FieldLabel>
            <Input id="thr-headline" value={postAuthorHeadline} onChange={(e) => setPostAuthorHeadline(e.target.value)} maxLength={300} dir="auto" />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="thr-url">Post URL (optional)</FieldLabel>
            <Input id="thr-url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} inputMode="url" placeholder="https://www.linkedin.com/posts/…" />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="thr-post">Post text (optional context)</FieldLabel>
            <Textarea id="thr-post" value={postText} onChange={(e) => setPostText(e.target.value)} rows={3} maxLength={10_000} dir="auto" className="content-text" />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="thr-mine">My comment</FieldLabel>
            <Textarea id="thr-mine" value={myComment} onChange={(e) => setMyComment(e.target.value)} rows={3} maxLength={3000} required dir="auto" className="content-text" />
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
            <Textarea id="thr-reply" value={authorReply} onChange={(e) => setAuthorReply(e.target.value)} rows={3} maxLength={3000} dir="auto" className="content-text" />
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
        </FieldGroup>
        <FieldDescription>
          Times use your browser&apos;s time zone. The stage (watch / hot / warm / cool / cold / dormant) is computed by the app; Claude only drafts a reply when
          replying in the thread still makes sense.
        </FieldDescription>
        <PendingButton type="submit" pending={check.pending} disabled={!postAuthor.trim() || !myComment.trim() || !commentedAt}>
          Check thread
        </PendingButton>
      </form>
      <div className="rounded-xl border p-4">
        {result ? (
          <ThreadResult stage={result.stage} draft={result.draft} language={language} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Paste your comment and the author&apos;s reply. You get the thread stage, how soon to respond, and — while the thread is still warm — reply options you
            can copy and post yourself.
          </p>
        )}
      </div>
    </div>
  );
}
