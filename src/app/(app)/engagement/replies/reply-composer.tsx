"use client";

import { FileText, Link2, ListPlus, MessagesSquare, Plus, SlidersHorizontal, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { HeroCard } from "@/components/app/kit";
import { HeroHeading, Note } from "@/components/engagement/bento";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { HERO_CHIP, HeroLanguageSelect, HeroTextarea, PillInput, Segmented } from "@/components/engagement/hero-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { MAX_COMMENTS_PER_BATCH, parsePastedComments } from "@/lib/engagement/formats";
import { cn } from "@/lib/utils";

import { triageRepliesAction } from "../actions";

const PASTE_PLACEHOLDER = `Sarah Chen — VP Sales at Acme
We have the same problem with proposals. How did you fix the pricing part?

Marcus Webb — Founder, Webb & Co
Fair point, but 4x a week only works with a backlog.

Dan Lee
Great post!`;

interface Row {
  name: string;
  role: string;
  text: string;
}

const NO_POST = "none";

/** The Replies hero: paste the comments under one of your posts, get them sorted with replies. */
export function ReplyComposer({
  posts,
  defaultLanguage,
  aiConfigured,
}: {
  posts: Array<{ id: string; title: string; status: string }>;
  defaultLanguage: string;
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const [postId, setPostId] = useState(NO_POST);
  const [postText, setPostText] = useState("");
  const [threadUrl, setThreadUrl] = useState("");
  const [language, setLanguage] = useState(defaultLanguage);
  const [mode, setMode] = useState<"paste" | "rows">("paste");
  const [more, setMore] = useState(false);
  const [pasted, setPasted] = useState("");
  const [rows, setRows] = useState<Row[]>([{ name: "", role: "", text: "" }]);
  const preview = useMemo(() => parsePastedComments(pasted), [pasted]);
  const validRows = rows.filter((r) => r.name.trim() && r.text.trim());
  const count = mode === "paste" ? preview.comments.length : validRows.length;

  const triage = useServerAction(triageRepliesAction, {
    success: (d) => `${d.total} comments sorted: ${d.counts.LEAD} opportunity, ${d.counts.SUBSTANCE} substance, ${d.counts.PEER} peer, ${d.counts.SUPPORT} support, ${d.counts.NOISE} noise.`,
    onSuccess: (d) => {
      setPasted("");
      setRows([{ name: "", role: "", text: "" }]);
      router.replace(`/engagement/replies?batch=${d.batchId}`, { scroll: false });
    },
  });

  const updateRow = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <HeroCard>
      <div className="space-y-4">
        <HeroHeading
          icon={MessagesSquare}
          title="Handle the replies under your post"
          subtitle="Sorted by who to answer first, with replies in your voice."
          actions={
            <Segmented
              label="How to add the comments"
              value={mode}
              onValueChange={setMode}
              items={[
                { value: "paste", label: "Paste comments" },
                { value: "rows", label: "Add one by one", icon: ListPlus },
              ]}
            />
          }
        />
        {!aiConfigured ? (
          <Note tone="amber" icon={TriangleAlert}>
            <strong>Claude is not set up yet.</strong> Add a Claude API key in Settings → API keys to triage replies.
          </Note>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Select value={postId} onValueChange={setPostId}>
            <SelectTrigger aria-label="Your post" className={cn(HERO_CHIP, "w-full gap-2 ps-3.5 sm:w-80")}>
              <FileText className="size-4 text-muted-foreground" aria-hidden />
              <SelectValue placeholder="Link one of your posts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_POST}>Not linked — I&apos;ll paste it</SelectItem>
              {posts.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.title.slice(0, 60)} ({p.status.toLowerCase().replace("_", " ")})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <HeroLanguageSelect value={language} onValueChange={setLanguage} className="w-40" />
          <Button variant="ghost" size="sm" aria-expanded={more} onClick={() => setMore((v) => !v)}>
            <SlidersHorizontal /> More options
          </Button>
        </div>

        {postId === NO_POST || more || postText ? (
          <ContentTextarea
            id="reply-post"
            language={language}
            rows={2}
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            maxLength={6000}
            aria-label={postId === NO_POST ? "Your post text" : "Your post text (optional override)"}
            placeholder={postId === NO_POST ? "Paste your post (the comments are under it)…" : "Your post text (optional override)…"}
            className="min-h-14 rounded-2xl border-white/80 bg-card shadow-xs dark:border-white/10"
          />
        ) : null}
        {more || threadUrl ? (
          <PillInput
            icon={Link2}
            id="reply-thread"
            value={threadUrl}
            onChange={(e) => setThreadUrl(e.target.value)}
            maxLength={2000}
            inputMode="url"
            placeholder="Thread URL (optional): https://www.linkedin.com/feed/update/urn:li:activity:…"
            aria-label="Thread URL (optional)"
          />
        ) : null}

        {mode === "paste" ? (
          <div className="space-y-2">
            <HeroTextarea id="reply-paste" rows={7} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={PASTE_PLACEHOLDER} aria-label="Comments" maxLength={200_000} />
            <p className="text-xs text-muted-foreground">
              One block per comment, separated by a blank line (or a <code>---</code> line). First line: <code>Name — Role</code>.
            </p>
            {pasted.trim() ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold">
                  {preview.comments.length} comment{preview.comments.length === 1 ? "" : "s"} detected
                  {preview.comments.length > MAX_COMMENTS_PER_BATCH ? ` — the limit is ${MAX_COMMENTS_PER_BATCH} per run` : ""}
                </span>
                {preview.comments.length ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setRows(preview.comments.map((c) => ({ name: c.name, role: c.role ?? "", text: c.text })));
                      setMode("rows");
                    }}
                  >
                    Review as rows
                  </Button>
                ) : null}
                {preview.warnings.map((w, i) => (
                  <p key={i} className="basis-full text-amber-700 dark:text-amber-400">
                    {w}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            {rows.map((row, i) => (
              <div key={i} className="grid grid-cols-1 gap-2 rounded-2xl bg-card/80 p-3 shadow-xs ring-1 ring-white/70 sm:grid-cols-[1fr_1fr_auto] dark:bg-white/5 dark:ring-white/10">
                <Input value={row.name} onChange={(e) => updateRow(i, { name: e.target.value })} placeholder="Name" maxLength={120} aria-label={`Comment ${i + 1} name`} dir="auto" />
                <Input value={row.role} onChange={(e) => updateRow(i, { role: e.target.value })} placeholder="Role (optional)" maxLength={200} aria-label={`Comment ${i + 1} role`} dir="auto" />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove comment ${i + 1}`}
                  onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : [{ name: "", role: "", text: "" }]))}
                >
                  <Trash2 />
                </Button>
                <ContentTextarea
                  className="sm:col-span-3"
                  rows={2}
                  value={row.text}
                  onChange={(e) => updateRow(i, { text: e.target.value })}
                  placeholder="The comment"
                  maxLength={3000}
                  aria-label={`Comment ${i + 1} text`}
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={rows.length >= MAX_COMMENTS_PER_BATCH}
              onClick={() => setRows((prev) => [...prev, { name: "", role: "", text: "" }])}
            >
              <Plus /> Add comment
            </Button>
          </div>
        )}

        <div className="flex justify-end">
          <PendingButton
            size="lg"
            pending={triage.pending}
            disabled={!aiConfigured || count === 0 || count > MAX_COMMENTS_PER_BATCH || (postId === NO_POST && postText.trim().length < 10)}
            onClick={() =>
              triage.run({
                postId: postId === NO_POST ? undefined : postId,
                postText: postText || undefined,
                threadUrl: threadUrl || undefined,
                mode,
                pasted: mode === "paste" ? pasted : undefined,
                rows: mode === "rows" ? validRows.map((r) => ({ name: r.name, role: r.role || undefined, text: r.text })) : undefined,
                language: language as "EN",
              })
            }
          >
            Sort {count || ""} comment{count === 1 ? "" : "s"} and suggest replies
            {triage.pending ? null : <Sparkles data-icon="inline-end" />}
          </PendingButton>
        </div>
      </div>
    </HeroCard>
  );
}
