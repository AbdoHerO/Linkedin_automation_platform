"use client";

import { CirclePlay, FileUp, Globe, Info, LoaderCircle, Sparkles, TriangleAlert, Type } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { CharCount, isRtlLanguage, LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import type { FetchedArticle, SourceType } from "@/services/repurpose";

import { fetchArticleAction } from "./actions";
import { formatCount } from "@/lib/format";

export interface AnalyzeRequest {
  sourceType: SourceType;
  text?: string;
  title?: string;
  sourceRef?: string;
  fileName?: string;
  assetId?: string;
  ownership: "OWN" | "THIRD_PARTY";
  author?: string;
  language: "EN" | "FR" | "AR" | "DARIJA";
  audience?: string;
  postsTarget: number;
}

const PASTE_KINDS: Array<{ value: SourceType; label: string }> = [
  { value: "TEXT", label: "Text" },
  { value: "TRANSCRIPT", label: "Transcript" },
  { value: "NEWSLETTER", label: "Newsletter" },
  { value: "ARTICLE", label: "Article or blog post" },
];

const SOURCE_MAX = 60_000;
const SOURCE_MIN = 200;
const PDF_MAX_BYTES = 24 * 1024 * 1024;
const TEXT_FILE_MAX_BYTES = 2 * 1024 * 1024;

function isYouTube(url: string): boolean {
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    return ["youtube.com", "youtu.be", "youtube-nocookie.com"].some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function formatBytes(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

type FileState = { kind: "text"; name: string; text: string; subtitles: boolean } | { kind: "pdf"; name: string; size: number; assetId: string } | null;

export function SourceInput({
  aiConfigured,
  analyzing,
  defaultLanguage,
  defaultAudience,
  youtubeExplanation,
  onAnalyze,
}: {
  aiConfigured: boolean;
  analyzing: boolean;
  defaultLanguage: string;
  defaultAudience: string;
  youtubeExplanation: string;
  onAnalyze: (request: AnalyzeRequest) => void;
}) {
  const [tab, setTab] = useState("paste");
  const [kind, setKind] = useState<SourceType>("TRANSCRIPT");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [fetched, setFetched] = useState<FetchedArticle | null>(null);
  const [fetchedTitle, setFetchedTitle] = useState("");
  const [fetchedText, setFetchedText] = useState("");
  const [ytUrl, setYtUrl] = useState("");
  const [ytTitle, setYtTitle] = useState("");
  const [ytText, setYtText] = useState("");
  const [file, setFile] = useState<FileState>(null);
  const [fileTitle, setFileTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ytFileInput = useRef<HTMLInputElement>(null);

  const [language, setLanguage] = useState(defaultLanguage);
  const [ownership, setOwnership] = useState<"OWN" | "THIRD_PARTY">("OWN");
  const [author, setAuthor] = useState("");
  const [audience, setAudience] = useState(defaultAudience);
  const [postsTarget, setPostsTarget] = useState("5");

  const fetchArticle = useServerAction(fetchArticleAction, {
    success: (a) => `Fetched ${formatCount(a.words)} words. Check the text, then analyse.`,
    onSuccess: (a) => {
      setFetched(a);
      setFetchedTitle(a.title ?? "");
      setFetchedText(a.text);
    },
  });

  const dir = isRtlLanguage(language) ? "rtl" : "auto";
  const urlIsYouTube = isYouTube(url);

  const common = () => ({
    ownership,
    author: ownership === "THIRD_PARTY" ? author.trim() || undefined : undefined,
    language: language as AnalyzeRequest["language"],
    audience: audience.trim() || undefined,
    postsTarget: Number(postsTarget),
  });

  const request = (): AnalyzeRequest | null => {
    if (tab === "paste") return text.trim().length >= SOURCE_MIN ? { sourceType: kind, title: title.trim() || undefined, text, ...common() } : null;
    if (tab === "url") {
      return fetched && fetchedText.trim().length >= SOURCE_MIN
        ? { sourceType: "ARTICLE_URL", sourceRef: fetched.finalUrl, title: fetchedTitle.trim() || undefined, text: fetchedText, ...common() }
        : null;
    }
    if (tab === "youtube") {
      return ytText.trim().length >= SOURCE_MIN
        ? { sourceType: "YOUTUBE_TRANSCRIPT", sourceRef: ytUrl.trim() || undefined, title: ytTitle.trim() || undefined, text: ytText, ...common() }
        : null;
    }
    if (!file) return null;
    if (file.kind === "pdf") return { sourceType: "PDF", assetId: file.assetId, fileName: file.name, title: fileTitle.trim() || undefined, ...common() };
    return file.text.trim().length >= SOURCE_MIN
      ? { sourceType: file.subtitles ? "SUBTITLES" : "FILE", fileName: file.name, title: fileTitle.trim() || undefined, text: file.text, ...common() }
      : null;
  };

  const readTextFile = async (picked: File, onText: (text: string, subtitles: boolean) => void) => {
    if (picked.size > TEXT_FILE_MAX_BYTES) throw new Error("Text files up to 2 MB.");
    const content = await picked.text();
    onText(content, /\.(srt|vtt)$/i.test(picked.name));
  };

  const onFile = async (picked: File) => {
    setFile(null);
    const name = picked.name.slice(0, 200);
    try {
      if (/\.pdf$/i.test(name) || picked.type === "application/pdf") {
        if (picked.size > PDF_MAX_BYTES) throw new Error("PDFs up to 24 MB can be analysed.");
        setUploading(true);
        const form = new FormData();
        form.set("file", picked);
        form.set("kind", "DOCUMENT");
        form.set("title", name.replace(/\.pdf$/i, ""));
        const res = await fetch("/api/assets", { method: "POST", body: form });
        const body = (await res.json().catch(() => null)) as { asset?: { id: string; sizeBytes: number }; error?: { message?: string } } | null;
        if (!res.ok || !body?.asset?.id) throw new Error(body?.error?.message ?? "Upload failed.");
        setFile({ kind: "pdf", name, size: body.asset.sizeBytes, assetId: body.asset.id });
        setFileTitle(name.replace(/\.pdf$/i, ""));
      } else if (/\.(txt|md|markdown|srt|vtt)$/i.test(name)) {
        await readTextFile(picked, (content, subtitles) => setFile({ kind: "text", name, text: content, subtitles }));
        setFileTitle(name.replace(/\.[^.]+$/, ""));
      } else {
        throw new Error("Use a .txt, .md, .srt, .vtt or .pdf file.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that file.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const ready = request();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-[#0A66C2]" /> Source
        </CardTitle>
        <CardDescription>Only material you supply or a public article you point to. Imported text is treated as data, never as instructions.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!aiConfigured ? (
          <Alert>
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add a Claude API key in Settings → API keys to analyse sources.</AlertDescription>
          </Alert>
        ) : null}
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="paste">
              <Type /> Paste text
            </TabsTrigger>
            <TabsTrigger value="url">
              <Globe /> Article URL
            </TabsTrigger>
            <TabsTrigger value="youtube">
              <CirclePlay /> YouTube
            </TabsTrigger>
            <TabsTrigger value="file">
              <FileUp /> Upload file
            </TabsTrigger>
          </TabsList>

          <TabsContent value="paste" className="space-y-4 pt-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel>What is it?</FieldLabel>
                <Select value={kind} onValueChange={(v) => setKind(v as SourceType)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PASTE_KINDS.map((k) => (
                      <SelectItem key={k.value} value={k.value}>
                        {k.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="source-title">Title (optional)</FieldLabel>
                <Input id="source-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Why we killed discovery calls" />
              </Field>
            </div>
            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="source-text">Content</FieldLabel>
                <CharCount value={text} max={SOURCE_MAX} />
              </div>
              <Textarea
                id="source-text"
                dir={dir}
                className="content-text min-h-56 text-sm"
                value={text}
                maxLength={SOURCE_MAX + 1000}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the whole transcript, newsletter, article or script. Claude reads all of it before extracting anything."
              />
            </Field>
          </TabsContent>

          <TabsContent value="url" className="space-y-4 pt-2">
            <Field>
              <FieldLabel htmlFor="source-url">Article link</FieldLabel>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="source-url"
                  type="url"
                  value={url}
                  maxLength={2000}
                  placeholder="https://example.com/your-article"
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setFetched(null);
                  }}
                />
                <PendingButton variant="outline" pending={fetchArticle.pending} disabled={!url.trim() || urlIsYouTube} onClick={() => fetchArticle.run(url)}>
                  <Globe /> Fetch
                </PendingButton>
              </div>
              <FieldDescription>Fetched once on the server: public http(s) pages only, 15 seconds and 2 MB at most, no cookies or logins. Pages behind a paywall won&apos;t work; paste them instead.</FieldDescription>
            </Field>
            {urlIsYouTube ? (
              <Alert>
                <CirclePlay />
                <AlertTitle>That is a YouTube link</AlertTitle>
                <AlertDescription>
                  <span>{youtubeExplanation}</span>
                  <Button size="sm" variant="outline" className="mt-2 w-fit" onClick={() => { setYtUrl(url); setTab("youtube"); }}>
                    Paste the transcript instead
                  </Button>
                </AlertDescription>
              </Alert>
            ) : null}
            {fetched ? (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="secondary">Fetched</Badge>
                  <a href={fetched.finalUrl} target="_blank" rel="noreferrer noopener" className="max-w-full truncate underline">
                    {fetched.finalUrl}
                  </a>
                  <span>
                    · {formatCount(fetched.words)} words · {formatBytes(fetched.bytes)} {fetched.contentType}
                  </span>
                  {fetched.truncated ? <Badge variant="destructive">Cut at {formatCount(SOURCE_MAX)} characters</Badge> : null}
                </div>
                <Field>
                  <FieldLabel htmlFor="fetched-title">Title</FieldLabel>
                  <Input id="fetched-title" value={fetchedTitle} maxLength={200} onChange={(e) => setFetchedTitle(e.target.value)} />
                </Field>
                <Field>
                  <div className="flex items-center justify-between">
                    <FieldLabel htmlFor="fetched-text">What will be analysed (trim menus or comments if any slipped in)</FieldLabel>
                    <CharCount value={fetchedText} max={SOURCE_MAX} />
                  </div>
                  <Textarea id="fetched-text" dir="auto" className="content-text min-h-56 text-sm" value={fetchedText} onChange={(e) => setFetchedText(e.target.value)} />
                </Field>
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="youtube" className="space-y-4 pt-2">
            <Alert>
              <Info />
              <AlertTitle>Transcripts come from you, not from YouTube</AlertTitle>
              <AlertDescription>{youtubeExplanation}</AlertDescription>
            </Alert>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="yt-url">Video link (for attribution)</FieldLabel>
                <Input id="yt-url" type="url" value={ytUrl} maxLength={2000} onChange={(e) => setYtUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
                {ytUrl.trim() && !isYouTube(ytUrl) ? <FieldDescription className="text-destructive">That is not a YouTube link.</FieldDescription> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="yt-title">Video title</FieldLabel>
                <Input id="yt-title" value={ytTitle} maxLength={200} onChange={(e) => setYtTitle(e.target.value)} />
              </Field>
            </div>
            <Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <FieldLabel htmlFor="yt-text">Transcript</FieldLabel>
                <div className="flex items-center gap-2">
                  <input
                    ref={ytFileInput}
                    type="file"
                    accept=".srt,.vtt,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      const picked = e.target.files?.[0];
                      if (!picked) return;
                      try {
                        await readTextFile(picked, (content) => setYtText(content));
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Could not read that file.");
                      } finally {
                        if (ytFileInput.current) ytFileInput.current.value = "";
                      }
                    }}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => ytFileInput.current?.click()}>
                    <FileUp /> Load .srt / .vtt
                  </Button>
                  <CharCount value={ytText} max={SOURCE_MAX} />
                </div>
              </div>
              <Textarea
                id="yt-text"
                dir={dir}
                className="content-text min-h-56 text-sm"
                value={ytText}
                onChange={(e) => setYtText(e.target.value)}
                placeholder="Paste the transcript. Timestamps and cue numbers from caption files are removed automatically."
              />
            </Field>
          </TabsContent>

          <TabsContent value="file" className="space-y-4 pt-2">
            <Field>
              <FieldLabel>File</FieldLabel>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInput}
                  type="file"
                  accept=".txt,.md,.markdown,.srt,.vtt,.pdf,application/pdf,text/plain,text/markdown"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) void onFile(picked);
                  }}
                />
                <Button type="button" variant="outline" disabled={uploading} onClick={() => fileInput.current?.click()}>
                  {uploading ? <LoaderCircle className="animate-spin" /> : <FileUp />} Choose a file
                </Button>
                {file ? (
                  <span className="text-sm">
                    {file.name}{" "}
                    <span className="text-muted-foreground">
                      {file.kind === "pdf" ? `(PDF, ${formatBytes(file.size)}, read by Claude directly)` : `(${formatCount(file.text.length)} characters${file.subtitles ? ", captions" : ""})`}
                    </span>
                  </span>
                ) : null}
              </div>
              <FieldDescription>.txt, .md, .srt and .vtt are read in your browser; a PDF (up to 24 MB) is uploaded privately and sent to Claude as a document.</FieldDescription>
            </Field>
            {file ? (
              <Field>
                <FieldLabel htmlFor="file-title">Title</FieldLabel>
                <Input id="file-title" value={fileTitle} maxLength={200} onChange={(e) => setFileTitle(e.target.value)} />
              </Field>
            ) : null}
            {file?.kind === "text" ? (
              <div dir="auto" className="post-preview content-text max-h-48 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-xs">
                {file.text.slice(0, 2000)}
                {file.text.length > 2000 ? "…" : ""}
              </div>
            ) : null}
            {file?.kind === "text" && file.text.length > SOURCE_MAX && !file.subtitles ? (
              <p className="text-sm text-destructive">This file is longer than {formatCount(SOURCE_MAX)} characters. Split it or paste the relevant part.</p>
            ) : null}
          </TabsContent>
        </Tabs>

        <FieldGroup className="rounded-lg border p-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field>
              <FieldLabel>Language of the plan</FieldLabel>
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </Field>
            <Field>
              <FieldLabel>Posts this week</FieldLabel>
              <Select value={postsTarget} onValueChange={setPostsTarget}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["4", "5", "6"].map((n) => (
                    <SelectItem key={n} value={n}>
                      {n} posts
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="audience">Target audience (optional)</FieldLabel>
              <Input id="audience" value={audience} maxLength={300} onChange={(e) => setAudience(e.target.value)} />
            </Field>
          </div>
          <Field>
            <FieldLabel>Whose content is this?</FieldLabel>
            <RadioGroup value={ownership} onValueChange={(v) => setOwnership(v as "OWN" | "THIRD_PARTY")} className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="OWN" /> Mine (my video, newsletter, talk or call)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="THIRD_PARTY" /> Someone else&apos;s (posts will credit them)
              </label>
            </RadioGroup>
          </Field>
          {ownership === "THIRD_PARTY" ? (
            <Field>
              <FieldLabel htmlFor="author">Author or publication</FieldLabel>
              <Input id="author" value={author} maxLength={200} onChange={(e) => setAuthor(e.target.value)} placeholder="Credited by name in every post" />
            </Field>
          ) : null}
        </FieldGroup>

        <div className="flex flex-wrap items-center gap-3">
          <PendingButton pending={analyzing} disabled={!aiConfigured || !ready || uploading} onClick={() => ready && onAnalyze(ready)}>
            <Sparkles /> Extract and plan the week
          </PendingButton>
          <span className="text-xs text-muted-foreground">
            {ready ? "Claude lists what it found with counts before planning anything." : `Add at least ${SOURCE_MIN} characters of source (or a PDF).`}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
