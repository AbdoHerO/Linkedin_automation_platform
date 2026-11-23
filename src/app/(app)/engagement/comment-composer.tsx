"use client";

import { Layers, MessageSquarePlus, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { MAX_POSTS_PER_COMMENT_BATCH, parseBatchPosts } from "@/lib/engagement/formats";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";

import { draftCommentAction, draftCommentBatchAction } from "./actions";

const BATCH_PLACEHOLDER = `Author: Sarah Chen — Engineering Manager at Acme
URL: https://www.linkedin.com/posts/…-activity-7448…
The post text…
---
Author: Marcus Webb
The next post…`;

export function CommentComposer({ defaultLanguage, aiConfigured }: { defaultLanguage: string; aiConfigured: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [language, setLanguage] = useState(defaultLanguage);
  const [postText, setPostText] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [authorRole, setAuthorRole] = useState("");
  const [angle, setAngle] = useState("");
  const [optionCount, setOptionCount] = useState<"2" | "3">("2");
  const [raw, setRaw] = useState("");
  const preview = useMemo(() => parseBatchPosts(raw), [raw]);

  const single = useServerAction(draftCommentAction, {
    success: (d) => `${d.options} comment suggestions ready. Copy one, post it on LinkedIn, then press “I posted it”.`,
    onSuccess: (d) => {
      setPostText("");
      setPostUrl("");
      setAuthorName("");
      setAuthorRole("");
      setAngle("");
      router.replace(`/engagement?focus=${d.id}`, { scroll: false });
    },
  });
  const batch = useServerAction(draftCommentBatchAction, {
    success: (d) => `${d.ids.length} comments drafted${d.missing.length ? ` (${d.missing.length} post(s) skipped by Claude)` : ""}.`,
    onSuccess: (d) => {
      if (d.warnings.length) toast.warning(`${d.warnings.length} author(s) you already commented on this week. Check the warnings.`);
      setRaw("");
      router.replace(`/engagement?round=${d.batchId}`, { scroll: false });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquarePlus className="size-5 text-[#0A66C2]" /> Suggest comments on a post
        </CardTitle>
        <CardDescription>
          Paste someone else&apos;s post. You get two or three different comments in your voice, each checked for AI tells, and the one worth posting.
          LinkedIn does not let apps comment for you: you post it yourself.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!aiConfigured ? (
          <Alert>
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add ANTHROPIC_API_KEY to .env.local to draft comments.</AlertDescription>
          </Alert>
        ) : null}
        <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as "single" | "batch")}>
          <ToggleGroupItem value="single" className="px-3">
            One post
          </ToggleGroupItem>
          <ToggleGroupItem value="batch" className="px-3">
            <Layers /> Several posts at once
          </ToggleGroupItem>
        </ToggleGroup>

        {mode === "single" ? (
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="comment-post">The post</FieldLabel>
              <ContentTextarea
                id="comment-post"
                rows={7}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder="Paste the full text of the post you want to comment on…"
                maxLength={6000}
              />
              <FieldDescription>Paste the text itself: the app cannot open a LinkedIn link or read your feed.</FieldDescription>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="comment-author">Author name</FieldLabel>
                <Input id="comment-author" value={authorName} onChange={(e) => setAuthorName(e.target.value)} maxLength={120} placeholder="Sarah Chen" />
              </Field>
              <Field>
                <FieldLabel htmlFor="comment-role">Author role</FieldLabel>
                <Input id="comment-role" value={authorRole} onChange={(e) => setAuthorRole(e.target.value)} maxLength={200} placeholder="Engineering Manager at Acme" />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="comment-url">Post URL (optional)</FieldLabel>
              <Input id="comment-url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} maxLength={2000} placeholder="https://www.linkedin.com/posts/…" />
              <FieldDescription>Kept with the suggestion so you can open the post again. Never fetched.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="comment-angle">Your angle (optional)</FieldLabel>
              <ContentTextarea
                id="comment-angle"
                language={language}
                rows={2}
                value={angle}
                onChange={(e) => setAngle(e.target.value)}
                maxLength={2000}
                placeholder="A real number, something you tried, where you disagree… Without it, Claude will not invent your experience."
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>Language</FieldLabel>
                <LanguageSelect value={language} onValueChange={setLanguage} />
              </Field>
              <Field>
                <FieldLabel>Options</FieldLabel>
                <Select value={optionCount} onValueChange={(v) => setOptionCount(v as "2" | "3")}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">2 options (li-comment default)</SelectItem>
                    <SelectItem value="3">3 options</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <PendingButton
              pending={single.pending}
              disabled={!aiConfigured || postText.trim().length < 20}
              onClick={() =>
                single.run({
                  postText,
                  postUrl: postUrl || undefined,
                  authorName: authorName || undefined,
                  authorRole: authorRole || undefined,
                  angle: angle || undefined,
                  language: language as "EN",
                  optionCount: optionCount === "3" ? 3 : 2,
                })
              }
            >
              Suggest comments
            </PendingButton>
          </FieldGroup>
        ) : (
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="comment-batch">Posts for this round</FieldLabel>
              <ContentTextarea id="comment-batch" rows={12} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={BATCH_PLACEHOLDER} maxLength={80_000} />
              <FieldDescription>
                Separate posts with a line containing <code>---</code>. Optional first lines: <code>Author: Name — Role</code> and <code>URL: …</code>. You get
                one comment per post, plus a warning for people you already commented on this week.
              </FieldDescription>
            </Field>
            {raw.trim() ? (
              <div className="rounded-lg border p-3 text-xs">
                <p className="font-medium">
                  {preview.posts.length} post{preview.posts.length === 1 ? "" : "s"} detected
                  {preview.posts.length > MAX_POSTS_PER_COMMENT_BATCH ? ` — the limit is ${MAX_POSTS_PER_COMMENT_BATCH}` : ""}
                </p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {preview.posts.map((p, i) => (
                    <li key={i} className="truncate" dir="auto">
                      {i + 1}. {p.authorName ?? "Unknown author"} — {p.postText.slice(0, 80)}
                    </li>
                  ))}
                  {preview.warnings.map((w, i) => (
                    <li key={`w${i}`} className="text-amber-700 dark:text-amber-400">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Field>
              <FieldLabel htmlFor="batch-angle">Your angle for this round (optional)</FieldLabel>
              <Input id="batch-angle" value={angle} onChange={(e) => setAngle(e.target.value)} maxLength={2000} placeholder="Facts you are happy to use in these comments" />
            </Field>
            <Field>
              <FieldLabel>Language</FieldLabel>
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </Field>
            <PendingButton
              pending={batch.pending}
              disabled={!aiConfigured || preview.posts.length < 2 || preview.posts.length > MAX_POSTS_PER_COMMENT_BATCH}
              onClick={() => batch.run({ raw, angle: angle || undefined, language: language as "EN" })}
            >
              Draft one comment per post
            </PendingButton>
          </FieldGroup>
        )}
      </CardContent>
    </Card>
  );
}
