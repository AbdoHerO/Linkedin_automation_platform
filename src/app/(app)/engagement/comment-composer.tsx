"use client";

import { BriefcaseBusiness, Layers, Lightbulb, Link2, MessageSquareText, SlidersHorizontal, Sparkles, TriangleAlert, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { PendingButton } from "@/components/app/form-controls";
import { HeroCard } from "@/components/app/kit";
import { HeroHeading, Note } from "@/components/engagement/bento";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { HERO_CHIP, HeroLanguageSelect, HeroTextarea, PillInput, Segmented } from "@/components/engagement/hero-controls";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { MAX_POSTS_PER_COMMENT_BATCH, parseBatchPosts } from "@/lib/engagement/formats";
import { cn } from "@/lib/utils";

import { draftCommentAction, draftCommentBatchAction } from "./actions";

const BATCH_PLACEHOLDER = `Author: Sarah Chen — Engineering Manager at Acme
URL: https://www.linkedin.com/posts/…-activity-7448…
The post text…
---
Author: Marcus Webb
The next post…`;

/** The Comments hero: paste a post, get comment suggestions. "Several posts at once" stays one click away. */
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
  const [more, setMore] = useState(false);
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
    <HeroCard>
      <div className="space-y-4">
        <HeroHeading
          icon={MessageSquareText}
          title="Comment on a post"
          subtitle={mode === "single" ? "Paste a post and get comment ideas in your voice." : "One comment per post, with a warning for people you already commented on this week."}
          actions={
            <Segmented
              label="How many posts"
              value={mode}
              onValueChange={setMode}
              items={[
                { value: "single", label: "One post" },
                { value: "batch", label: "Several posts at once", icon: Layers },
              ]}
            />
          }
        />
        {!aiConfigured ? (
          <Note tone="amber" icon={TriangleAlert}>
            <strong>Claude is not set up yet.</strong> Add a Claude API key in Settings → API keys to draft comments.
          </Note>
        ) : null}

        {mode === "single" ? (
          <>
            <HeroTextarea
              id="comment-post"
              rows={4}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder="Paste the post you want to comment on"
              aria-label="The post"
              maxLength={6000}
            />
            <div className="flex flex-wrap items-center gap-2">
              <PillInput
                icon={UserRound}
                id="comment-author"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                maxLength={120}
                placeholder="Author name (optional)"
                aria-label="Author name"
                dir="auto"
                className="w-full sm:w-52"
              />
              <PillInput
                icon={BriefcaseBusiness}
                id="comment-role"
                value={authorRole}
                onChange={(e) => setAuthorRole(e.target.value)}
                maxLength={200}
                placeholder="Role (optional)"
                aria-label="Author role"
                dir="auto"
                className="w-full sm:w-56"
              />
              <span aria-hidden className="mx-1 hidden h-7 w-px bg-foreground/10 sm:block" />
              <HeroLanguageSelect value={language} onValueChange={setLanguage} className="w-40" />
              <Button variant="ghost" size="sm" aria-expanded={more} aria-controls="comment-more" onClick={() => setMore((v) => !v)}>
                <SlidersHorizontal /> More options
              </Button>
              <PendingButton
                size="lg"
                className="ms-auto"
                pending={single.pending}
                disabled={!aiConfigured || postText.trim().length < 20}
                title={aiConfigured ? undefined : "Add a Claude API key in Settings → API keys first."}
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
                {single.pending ? null : <Sparkles data-icon="inline-end" />}
              </PendingButton>
            </div>
            {more || angle || postUrl || optionCount === "3" ? (
              <div id="comment-more" className="grid grid-cols-1 gap-2 rounded-2xl bg-card/50 p-3 ring-1 ring-white/70 sm:grid-cols-[minmax(0,1fr)_auto] dark:bg-white/5 dark:ring-white/10">
                <ContentTextarea
                  id="comment-angle"
                  language={language}
                  rows={2}
                  value={angle}
                  onChange={(e) => setAngle(e.target.value)}
                  maxLength={2000}
                  aria-label="Your angle (optional)"
                  placeholder="Your angle (optional): a real number, something you tried, where you disagree… Claude never invents your experience."
                  className="min-h-14 rounded-2xl sm:col-span-2"
                />
                <PillInput
                  icon={Link2}
                  id="comment-url"
                  value={postUrl}
                  onChange={(e) => setPostUrl(e.target.value)}
                  maxLength={2000}
                  inputMode="url"
                  placeholder="Post URL (optional, kept to reopen it, never fetched)"
                  aria-label="Post URL (optional)"
                />
                <Select value={optionCount} onValueChange={(v) => setOptionCount(v as "2" | "3")}>
                  <SelectTrigger aria-label="Options" className={cn(HERO_CHIP, "w-full sm:w-36")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">2 options</SelectItem>
                    <SelectItem value="3">3 options</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <HeroTextarea
              id="comment-batch"
              rows={8}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={BATCH_PLACEHOLDER}
              aria-label="Posts for this round"
              maxLength={80_000}
            />
            <p className="text-xs text-muted-foreground">
              Separate posts with a <code>---</code> line. Optional first lines: <code>Author: Name — Role</code> and <code>URL: …</code>
            </p>
            {raw.trim() ? (
              <div className="rounded-2xl bg-card/80 p-3 text-xs ring-1 ring-white/70 dark:bg-white/5 dark:ring-white/10">
                <p className="font-semibold">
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
            <div className="flex flex-wrap items-center gap-2">
              <PillInput
                icon={Lightbulb}
                id="batch-angle"
                value={angle}
                onChange={(e) => setAngle(e.target.value)}
                maxLength={2000}
                placeholder="Your angle for this round (optional)"
                aria-label="Your angle for this round (optional)"
                className="w-full sm:w-auto sm:flex-1"
              />
              <HeroLanguageSelect value={language} onValueChange={setLanguage} className="w-40" />
              <PendingButton
                size="lg"
                className="ms-auto"
                pending={batch.pending}
                disabled={!aiConfigured || preview.posts.length < 2 || preview.posts.length > MAX_POSTS_PER_COMMENT_BATCH}
                onClick={() => batch.run({ raw, angle: angle || undefined, language: language as "EN" })}
              >
                Draft one comment per post
                {batch.pending ? null : <Sparkles data-icon="inline-end" />}
              </PendingButton>
            </div>
          </>
        )}
      </div>
    </HeroCard>
  );
}
