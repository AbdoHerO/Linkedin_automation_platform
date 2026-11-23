"use client";

import { ListPlus, MessagesSquare, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { MAX_COMMENTS_PER_BATCH, parsePastedComments } from "@/lib/engagement/formats";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";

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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessagesSquare className="size-5 text-[#0A66C2]" /> Handle the replies under your post
        </CardTitle>
        <CardDescription>
          Paste the comments. They are sorted into OPPORTUNITY, SUBSTANCE, PEER, SUPPORT and NOISE, with two replies in your voice for each one worth
          answering, in the order to answer them. LinkedIn does not let apps reply for you: you paste each reply yourself.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!aiConfigured ? (
          <Alert className="mb-4">
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add ANTHROPIC_API_KEY to .env.local to triage replies.</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>Your post</FieldLabel>
              <Select value={postId} onValueChange={setPostId}>
                <SelectTrigger className="w-full">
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
              <FieldDescription>Linking uses the post&apos;s current text as context.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>Language of the replies</FieldLabel>
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="reply-post">{postId === NO_POST ? "Your post text" : "Your post text (optional override)"}</FieldLabel>
            <ContentTextarea
              id="reply-post"
              language={language}
              rows={4}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              maxLength={6000}
              placeholder="Paste the post the comments are under…"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="reply-thread">Thread URL (optional)</FieldLabel>
            <Input id="reply-thread" value={threadUrl} onChange={(e) => setThreadUrl(e.target.value)} maxLength={2000} placeholder="https://www.linkedin.com/feed/update/urn:li:activity:…" />
          </Field>

          <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as "paste" | "rows")}>
            <ToggleGroupItem value="paste" className="px-3">
              Paste comments
            </ToggleGroupItem>
            <ToggleGroupItem value="rows" className="px-3">
              <ListPlus /> Add one by one
            </ToggleGroupItem>
          </ToggleGroup>

          {mode === "paste" ? (
            <Field>
              <FieldLabel htmlFor="reply-paste">Comments</FieldLabel>
              <ContentTextarea id="reply-paste" rows={12} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={PASTE_PLACEHOLDER} maxLength={200_000} />
              <FieldDescription>
                One block per comment, separated by a blank line (or a <code>---</code> line when comments have paragraphs). First line:{" "}
                <code>Name — Role</code>; the comment follows.
              </FieldDescription>
              {pasted.trim() ? (
                <div className="space-y-1 text-xs">
                  <p className="font-medium">
                    {preview.comments.length} comment{preview.comments.length === 1 ? "" : "s"} detected
                    {preview.comments.length > MAX_COMMENTS_PER_BATCH ? ` — the limit is ${MAX_COMMENTS_PER_BATCH} per run` : ""}
                  </p>
                  {preview.warnings.map((w, i) => (
                    <p key={i} className="text-amber-700 dark:text-amber-400">
                      {w}
                    </p>
                  ))}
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
                </div>
              ) : null}
            </Field>
          ) : (
            <div className="space-y-3">
              {rows.map((row, i) => (
                <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_auto]">
                  <Input value={row.name} onChange={(e) => updateRow(i, { name: e.target.value })} placeholder="Name" maxLength={120} aria-label={`Comment ${i + 1} name`} />
                  <Input value={row.role} onChange={(e) => updateRow(i, { role: e.target.value })} placeholder="Role (optional)" maxLength={200} aria-label={`Comment ${i + 1} role`} />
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
                disabled={rows.length >= MAX_COMMENTS_PER_BATCH}
                onClick={() => setRows((prev) => [...prev, { name: "", role: "", text: "" }])}
              >
                <Plus /> Add comment
              </Button>
            </div>
          )}

          <PendingButton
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
          </PendingButton>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
