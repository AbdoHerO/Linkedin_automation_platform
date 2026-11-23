"use client";

import { ArrowLeft, ArrowRight, CircleCheck, Download, FileText, Info, LoaderCircle, Save, Send, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/app/copy-button";
import { DetectorPanel, type DetectorSummaryView } from "@/components/app/detector-panel";
import { CharCount, PendingButton } from "@/components/app/form-controls";
import { CarouselStatusBadge } from "@/components/carousel/carousel-status";
import { ScaledSlide } from "@/components/carousel/scaled-slide";
import { SlideCanvas } from "@/components/carousel/slide-canvas";
import { SlideListEditor, type EditableSlide, type SlideIssue } from "@/components/carousel/slide-list-editor";
import { ThemePanel } from "@/components/carousel/theme-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { downloadBlob, pdfFileName, renderSlidesToPdf } from "@/lib/carousel/pdf-export";
import { MAX_POST_TEXT_CHARS, normalizeSlides, validateCarousel } from "@/lib/carousel/rules";
import { SLIDE_WIDTH, TEMPLATES, type TemplateId, type ThemeSettings } from "@/lib/carousel/themes";

import { approveCarouselCopyAction, prepareCarouselAction, saveCarouselAction } from "../actions";

export interface EditorCarousel {
  id: string;
  title: string;
  topic: string;
  language: string;
  rtl: boolean;
  status: "DRAFT" | "COPY_APPROVED" | "PDF_READY" | "POSTED";
  templateId: TemplateId;
  theme: ThemeSettings;
  handle: string;
  postText: string;
  slides: Array<{ id: string; headline: string; body: string }>;
  updatedAt: string;
  post: { id: string; status: string } | null;
  pdfAssetId: string | null;
  needsInput: Array<{ placeholder: string; question: string }>;
  notes: string[];
  suitability: { verdict: string; reason: string } | null;
  postTextDetector: DetectorSummaryView | null;
}

interface EditorState {
  title: string;
  postText: string;
  handle: string;
  templateId: TemplateId;
  theme: ThemeSettings;
  slides: EditableSlide[];
}

function stateFrom(carousel: EditorCarousel): EditorState {
  return {
    title: carousel.title,
    postText: carousel.postText,
    handle: carousel.handle,
    templateId: carousel.templateId,
    theme: carousel.theme,
    slides: carousel.slides.map((s) => ({ key: s.id, headline: s.headline, body: s.body })),
  };
}

function snapshot(state: EditorState) {
  return JSON.stringify({ ...state, slides: state.slides.map((s) => [s.headline, s.body]) });
}

let keySeed = 0;
const newKey = () => `new-${Date.now().toString(36)}-${(keySeed++).toString(36)}`;

async function uploadPdf(blob: Blob, carouselId: string, title: string): Promise<string> {
  const form = new FormData();
  form.set("file", new File([blob], pdfFileName(title), { type: "application/pdf" }));
  form.set("kind", "DOCUMENT");
  form.set("carouselId", carouselId);
  form.set("title", title.slice(0, 200));
  const res = await fetch("/api/assets", { method: "POST", body: form });
  const body = (await res.json().catch(() => null)) as { asset?: { id: string }; error?: { message?: string } } | null;
  if (!res.ok || !body?.asset?.id) throw new Error(body?.error?.message ?? "Uploading the PDF failed.");
  return body.asset.id;
}

export function CarouselEditor({ carousel }: { carousel: EditorCarousel }) {
  const [state, setState] = useState<EditorState>(() => stateFrom(carousel));
  const [synced, setSynced] = useState(carousel.updatedAt);
  if (carousel.updatedAt !== synced) {
    // Server data changed (after a save): adopt it.
    setSynced(carousel.updatedAt);
    setState(stateFrom(carousel));
  }
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState<null | "download" | "prepare">(null);
  const [progress, setProgress] = useState("");
  const [prepared, setPrepared] = useState<{ postId: string } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const template = TEMPLATES[state.templateId];
  const copy = useMemo(() => normalizeSlides(state.slides), [state.slides]);
  const validation = useMemo(() => validateCarousel({ slides: copy, postText: state.postText, handle: state.handle }), [copy, state.postText, state.handle]);
  const issues: SlideIssue[] = useMemo(
    () => [...validation.errors.map((e) => ({ ...e, severity: "error" as const })), ...validation.warnings.map((w) => ({ ...w, severity: "warning" as const }))],
    [validation],
  );
  const dirty = snapshot(state) !== snapshot(stateFrom(carousel));
  const approved = carousel.status === "COPY_APPROVED" || carousel.status === "PDF_READY";
  const locked = carousel.post ? ["PUBLISHING", "PUBLISHED"].includes(carousel.post.status) : false;
  const current = Math.min(selected, Math.max(0, copy.length - 1));
  const slideProps = { template, theme: state.theme, handle: state.handle.trim() || null, rtl: carousel.rtl, lang: carousel.rtl ? "ar" : undefined, total: copy.length };

  const save = useServerAction(saveCarouselAction, {
    success: (d) => (d.copyChanged && approved ? "Saved. The copy changed, so approve it again before exporting." : "Carousel saved."),
  });
  const approve = useServerAction(approveCarouselCopyAction, { success: "Copy approved. You can now export the PDF." });
  const prepare = useServerAction(prepareCarouselAction, {
    success: "Post created with the PDF attached and sent to the Approval Center.",
    onSuccess: (d) => setPrepared({ postId: d.postId }),
  });

  const update = (patch: Partial<EditorState>) => setState((prev) => ({ ...prev, ...patch }));

  const runSave = () =>
    save.run({
      id: carousel.id,
      title: state.title,
      postText: state.postText,
      handle: state.handle.trim() || null,
      templateId: state.templateId,
      theme: state.theme,
      slides: state.slides.map((s) => ({ headline: s.headline, body: s.body })),
    });

  const renderPdf = async () => {
    const stage = stageRef.current;
    if (!stage) throw new Error("Preview not ready.");
    await document.fonts?.ready;
    await Promise.all(Array.from(stage.querySelectorAll("img")).map((img) => (img.complete ? null : img.decode().catch(() => null))));
    const nodes = Array.from(stage.querySelectorAll<HTMLElement>("[data-slide]"));
    return renderSlidesToPdf(nodes, { backgroundColor: template.background, onProgress: (done, total) => setProgress(`${done}/${total}`) });
  };

  const download = async () => {
    setBusy("download");
    try {
      const blob = await renderPdf();
      downloadBlob(blob, pdfFileName(state.title));
      toast.success(`PDF ready (${(blob.size / 1024 / 1024).toFixed(1)} MB, ${copy.length} pages).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "PDF export failed.");
    } finally {
      setBusy(null);
      setProgress("");
    }
  };

  const prepareForPublishing = async () => {
    setBusy("prepare");
    try {
      const blob = await renderPdf();
      setProgress("uploading");
      const assetId = await uploadPdf(blob, carousel.id, state.title);
      await prepare.run({ id: carousel.id, assetId });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Preparing the carousel failed.");
    } finally {
      setBusy(null);
      setProgress("");
    }
  };

  const exportBlocked = !approved || dirty || !validation.ok || locked;
  const exportHint = locked
    ? "This carousel's post is being published or already published."
    : dirty
      ? "Save your changes first."
      : !validation.ok
        ? "Fix the issues marked in red first."
        : !approved
          ? "Approve the copy first: the PDF is built only from approved copy."
          : null;
  const postId = prepared?.postId ?? carousel.post?.id ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <Link href="/carousels" className="text-xs text-muted-foreground hover:underline">
            ← Carousel Studio
          </Link>
          <Input
            value={state.title}
            maxLength={200}
            onChange={(e) => update({ title: e.target.value })}
            className="h-10 max-w-2xl font-heading text-xl font-semibold"
            aria-label="Carousel title"
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <CarouselStatusBadge status={carousel.status} />
            <Badge variant="outline">{carousel.language}</Badge>
            <span>
              {copy.length} slides · {template.name}
            </span>
            {dirty ? <Badge variant="secondary">Unsaved changes</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PendingButton variant="outline" pending={save.pending} disabled={!dirty || locked} onClick={runSave}>
            <Save /> Save
          </PendingButton>
          <PendingButton
            variant="outline"
            pending={approve.pending}
            disabled={dirty || !validation.ok || carousel.status !== "DRAFT"}
            onClick={() => approve.run(carousel.id)}
            title={carousel.status !== "DRAFT" ? "Copy already approved" : undefined}
          >
            <ShieldCheck /> {carousel.status === "DRAFT" ? "Approve copy" : "Copy approved"}
          </PendingButton>
          <Button variant="outline" disabled={exportBlocked || busy !== null} onClick={download}>
            {busy === "download" ? <LoaderCircle className="animate-spin" /> : <Download />} Download PDF
          </Button>
          <Button disabled={exportBlocked || busy !== null || prepare.pending} onClick={prepareForPublishing}>
            {busy === "prepare" || prepare.pending ? <LoaderCircle className="animate-spin" /> : <Send />} Prepare for publishing
          </Button>
        </div>
      </div>

      {busy ? (
        <p className="text-sm text-muted-foreground" role="status">
          {progress === "uploading" ? "Uploading the PDF…" : `Rendering slides ${progress}…`}
        </p>
      ) : exportHint ? (
        <p className="text-xs text-muted-foreground">{exportHint}</p>
      ) : null}

      {postId ? (
        <Alert>
          <CircleCheck />
          <AlertTitle>{prepared ? "Sent to the Approval Center" : "This carousel has a post"}</AlertTitle>
          <AlertDescription>
            <span>
              The document post (post text + PDF) goes through the normal approval flow. Nothing is published until you approve it.{" "}
              <Link className="underline" href="/content?filter=review">
                Open the Approval Center
              </Link>{" "}
              or{" "}
              <Link className="underline" href={`/studio/posts/${postId}`}>
                view the post
              </Link>
              . Preparing again replaces the PDF and the post text with this carousel&apos;s and asks for a new approval.
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {carousel.suitability?.verdict === "SINGLE_CLAIM" ? (
        <Alert>
          <Info />
          <AlertTitle>Built on request, but this may be one claim</AlertTitle>
          <AlertDescription>{carousel.suitability.reason} A single claim usually works better as a text post.</AlertDescription>
        </Alert>
      ) : null}

      {carousel.needsInput.length ? (
        <Alert>
          <TriangleAlert />
          <AlertTitle>Needs your facts</AlertTitle>
          <AlertDescription>
            <ul className="list-disc ps-4">
              {carousel.needsInput.map((n) => (
                <li key={n.placeholder}>
                  <code>{n.placeholder}</code>: {n.question}
                </li>
              ))}
            </ul>
            Replace each placeholder with a true figure or remove it. Slides never ship invented statistics.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Tabs defaultValue="slides">
            <TabsList>
              <TabsTrigger value="slides">Slides ({copy.length})</TabsTrigger>
              <TabsTrigger value="post">Post text</TabsTrigger>
              <TabsTrigger value="design">Design</TabsTrigger>
            </TabsList>

            <TabsContent value="slides" className="space-y-3 pt-2">
              <details className="rounded-lg border p-3 text-sm">
                <summary className="cursor-pointer font-medium">Read the whole deck in ten seconds</summary>
                <ol dir={carousel.rtl ? "rtl" : "ltr"} className="content-text space-y-1 pt-2">
                  {copy.map((slide, index) => (
                    <li key={index} className="flex gap-2">
                      <span className="w-8 shrink-0 tabular-nums text-muted-foreground">{index + 1}.</span>
                      <span>
                        <span className="font-medium">{slide.headline || "(no headline)"}</span>
                        {slide.body ? <span className="text-muted-foreground"> · {slide.body.replace(/\n/g, " / ")}</span> : null}
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="pt-2">
                  <CopyButton
                    label="Copy slide copy"
                    text={`${copy.map((s, i) => `${i + 1}. ${s.headline}${s.body ? `\n${s.body}` : ""}`).join("\n\n")}\n\n---\n${state.postText}`}
                  />
                </div>
              </details>
              <ValidationSummary errors={validation.errors.length} warnings={validation.warnings.length} />
              {issues.filter((i) => i.slide === null && i.field !== "postText").map((issue, i) => (
                <p key={i} className={issue.severity === "error" ? "text-sm text-destructive" : "text-sm text-amber-700 dark:text-amber-400"}>
                  {issue.message}
                </p>
              ))}
              <SlideListEditor
                slides={state.slides}
                onChange={(slides) => update({ slides })}
                issues={issues}
                rtl={carousel.rtl}
                selected={current}
                onSelect={setSelected}
                newKey={newKey}
              />
            </TabsContent>

            <TabsContent value="post" className="space-y-3 pt-2">
              <Card>
                <CardHeader>
                  <CardTitle>Post text above the carousel</CardTitle>
                  <CardDescription>2-3 lines. This is the actual hook in the feed; the slides carry the rest.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Textarea
                    value={state.postText}
                    dir={carousel.rtl ? "rtl" : "ltr"}
                    className="content-text min-h-32"
                    maxLength={MAX_POST_TEXT_CHARS}
                    onChange={(e) => update({ postText: e.target.value })}
                    aria-label="Post text"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <CopyButton text={state.postText} label="Copy post text" />
                    <CharCount value={state.postText} max={MAX_POST_TEXT_CHARS} warnAt={700} />
                  </div>
                  {issues
                    .filter((i) => i.field === "postText")
                    .map((issue, i) => (
                      <p key={i} className={issue.severity === "error" ? "text-sm text-destructive" : "text-sm text-amber-700 dark:text-amber-400"}>
                        {issue.message}
                      </p>
                    ))}
                  {carousel.postTextDetector ? <DetectorPanel summary={carousel.postTextDetector} title="Five-check panel (as generated)" compact /> : null}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="design" className="pt-2">
              <Card>
                <CardHeader>
                  <CardTitle>Design</CardTitle>
                  <CardDescription>1080x1350 pages, one accent colour, type no smaller than 28px. Design changes keep the copy approval.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ThemePanel
                    carouselId={carousel.id}
                    templateId={state.templateId}
                    theme={state.theme}
                    handle={state.handle}
                    onTemplateChange={(id) => update({ templateId: id, theme: { ...state.theme, accent: TEMPLATES[id].defaultAccent } })}
                    onThemeChange={(theme) => update({ theme })}
                    onHandleChange={(handle) => update({ handle })}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="space-y-3 lg:sticky lg:top-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Live preview</p>
              <div className="flex items-center gap-1">
                <Button size="icon-sm" variant="ghost" disabled={current <= 0} onClick={() => setSelected(current - 1)} aria-label="Previous slide">
                  <ArrowLeft />
                </Button>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {copy.length ? current + 1 : 0}/{copy.length}
                </span>
                <Button size="icon-sm" variant="ghost" disabled={current >= copy.length - 1} onClick={() => setSelected(current + 1)} aria-label="Next slide">
                  <ArrowRight />
                </Button>
              </div>
            </div>
            {copy[current] ? <ScaledSlide {...slideProps} slide={copy[current]} index={current} /> : null}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {copy.map((slide, index) => (
                <button
                  key={state.slides[index]?.key ?? index}
                  type="button"
                  onClick={() => setSelected(index)}
                  className={index === current ? "rounded-md ring-2 ring-ring" : "rounded-md opacity-80 hover:opacity-100"}
                  aria-label={`Show slide ${index + 1}`}
                >
                  <ScaledSlide {...slideProps} slide={slide} index={index} />
                </button>
              ))}
            </div>
            <p className="flex gap-1.5 text-[11px] leading-snug text-muted-foreground">
              <FileText className="mt-0.5 size-3 shrink-0" />
              The PDF is rendered in your browser: one 1080x1350 page per slide, JPEG at ~0.9 quality. Nothing is uploaded to LinkedIn from here.
            </p>
          </div>
        </div>
      </div>

      {/* Full-size render target for the PDF export (off-screen). */}
      <div ref={stageRef} aria-hidden inert style={{ position: "fixed", left: -100_000, top: 0, width: SLIDE_WIDTH, pointerEvents: "none" }}>
        {copy.map((slide, index) => (
          <SlideCanvas key={state.slides[index]?.key ?? index} {...slideProps} slide={slide} index={index} />
        ))}
      </div>
    </div>
  );
}

function ValidationSummary({ errors, warnings }: { errors: number; warnings: number }) {
  if (!errors && !warnings) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="size-4" /> Every slide follows the li-carousel rules.
      </p>
    );
  }
  return (
    <p className="text-sm text-muted-foreground">
      {errors ? <span className="font-medium text-destructive">{errors} issue(s) to fix</span> : null}
      {errors && warnings ? " · " : null}
      {warnings ? <span className="text-amber-700 dark:text-amber-400">{warnings} suggestion(s)</span> : null}
    </p>
  );
}
