"use client";

import { FileText, GalleryHorizontalEnd, Lightbulb, PenLine, Repeat2, Sparkles, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { isRtlLanguage, LanguageSelect } from "@/components/app/form-controls";
import { HeroCard } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { createManualPostAction } from "../studio/actions";
import { CATEGORY_OPTIONS } from "../studio/generate-form";
import { generateContentAction, generateImageAction } from "./actions";

type ImageMode = "auto" | "template" | "ai";

/**
 * "Generate post": one primary action. Leave the idea empty and the AI picks from your plan, idea bank or topics.
 * Two requests (text, then image) so each stays well under the proxy's time limit.
 */
export function GenerateBox({ defaultLanguage, defaultImageMode, aiImages, aiReady }: { defaultLanguage: string; defaultImageMode: string; aiImages: boolean; aiReady: boolean }) {
  const router = useRouter();
  const [idea, setIdea] = useState("");
  const [language, setLanguage] = useState(defaultLanguage);
  const [withImage, setWithImage] = useState(defaultImageMode !== "none");
  const [imageMode, setImageMode] = useState<ImageMode>(defaultImageMode === "ai" && aiImages ? "ai" : defaultImageMode === "template" ? "template" : "auto");
  const [length, setLength] = useState<"SHORT" | "MEDIUM" | "LONG">("MEDIUM");
  const [category, setCategory] = useState("AUTO");
  const [step, setStep] = useState<"idle" | "text" | "image">("idle");

  const image = useServerAction(generateImageAction, {
    success: (r) => r.note ?? (r.kind === "ai" ? "AI image added." : "Image added."),
    onSuccess: () => setStep("idle"),
    onError: () => setStep("idle"),
  });
  const text = useServerAction(generateContentAction, {
    success: (r) => (r.needsInput ? `Draft ready — ${r.needsInput} fact(s) to fill in before approving.` : `Draft ready (idea from ${r.source}).`),
    onSuccess: (r) => {
      setIdea("");
      router.push(`/content?filter=review#post-${r.postId}`);
      if (withImage) {
        setStep("image");
        image.run({ postId: r.postId, mode: imageMode });
      } else setStep("idle");
    },
    onError: () => setStep("idle"),
  });

  const busy = step !== "idle";
  const chip = "h-10 rounded-full border-white/80 bg-card/90 px-4 shadow-xs dark:border-white/10";
  return (
    <HeroCard>
      <div className="flex gap-6">
        <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
            <Sparkles className="size-8" />
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-heading text-lg font-bold">New post</h2>
            <p className="text-sm text-muted-foreground">Leave it empty and the AI picks from your plan, ideas or topics.</p>
            <div className="ms-auto">
              <WriteMyselfButton defaultLanguage={language} />
            </div>
          </div>
          {!aiReady ? (
            <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              Claude is not set up yet (add a key in Settings → API keys), so AI generation is off. You can still write posts yourself.
            </p>
          ) : null}
          <Textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            dir={isRtlLanguage(language) ? "rtl" : "ltr"}
            rows={2}
            maxLength={4000}
            disabled={busy}
            aria-label="What do you want to post about?"
            placeholder="What do you want to post about? A result, a lesson, an opinion…"
            className="min-h-16 rounded-2xl border-white/80 bg-card px-4 py-3.5 text-base shadow-card dark:border-white/10"
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </div>
            <label htmlFor="with-image" className={`inline-flex cursor-pointer items-center gap-2 border text-sm font-medium ${chip}`}>
              <Switch id="with-image" checked={withImage} onCheckedChange={setWithImage} disabled={busy} />
              With an image
            </label>
            {withImage ? (
              <Select value={imageMode} onValueChange={(v) => setImageMode(v as ImageMode)} disabled={busy}>
                <SelectTrigger className="w-52 rounded-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">AI picks the best style</SelectItem>
                  <SelectItem value="template">Template (text card)</SelectItem>
                  <SelectItem value="ai" disabled={!aiImages}>
                    AI illustration{aiImages ? "" : " (needs OpenAI key)"}
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : null}
            <Select value={length} onValueChange={(v) => setLength(v as typeof length)}>
              <SelectTrigger className="w-32 rounded-full" aria-label="Length">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SHORT">Short</SelectItem>
                <SelectItem value="MEDIUM">Medium</SelectItem>
                <SelectItem value="LONG">Long</SelectItem>
              </SelectContent>
            </Select>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-48 rounded-full" aria-label="Type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AUTO">Any type (AI chooses)</SelectItem>
                {CATEGORY_OPTIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="lg"
              className="ms-auto"
              disabled={busy || !aiReady}
              title={aiReady ? undefined : "Add a Claude API key in Settings → API keys first."}
              onClick={() => {
                setStep("text");
                text.run({ idea, language: language as "EN" | "FR" | "AR" | "DARIJA", length, category: category === "AUTO" ? undefined : category });
              }}
            >
              <WandSparkles />
              {step === "text" ? "Writing your post… (about a minute)" : step === "image" ? "Making the image…" : "Generate post"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs font-medium text-muted-foreground">
            <Link href="/repurpose" className="inline-flex items-center gap-1 hover:text-primary">
              <Repeat2 className="size-3.5" /> From an article or video
            </Link>
            <Link href="/carousels" className="inline-flex items-center gap-1 hover:text-primary">
              <GalleryHorizontalEnd className="size-3.5" /> Carousel (PDF)
            </Link>
            <Link href="/studio/hooks" className="inline-flex items-center gap-1 hover:text-primary">
              <Lightbulb className="size-3.5" /> Learn from a post I like
            </Link>
            <Link href="/planner" className="inline-flex items-center gap-1 hover:text-primary">
              <FileText className="size-3.5" /> Plan my week
            </Link>
          </div>
        </div>
      </div>
    </HeroCard>
  );
}

/** Write a post yourself (no AI): saved as a draft, then opened in the editor. */
function WriteMyselfButton({ defaultLanguage }: { defaultLanguage: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [language, setLanguage] = useState(defaultLanguage);
  const save = useServerAction(createManualPostAction, {
    success: "Draft saved.",
    onSuccess: (r) => {
      setOpen(false);
      router.push(`/studio/posts/${r.postId}`);
    },
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <PenLine /> Write it myself
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Write a post yourself</DialogTitle>
          <DialogDescription>Saved as a draft in Content. You can add an image, check it and approve it like any other post.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="manual-title">Working title</Label>
            <Input id="manual-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Only for you, not published" />
          </div>
          <div className="space-y-2">
            <Label>Language</Label>
            <LanguageSelect value={language} onValueChange={setLanguage} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="manual-text">Post</Label>
            <Textarea id="manual-text" rows={9} maxLength={3000} dir={isRtlLanguage(language) ? "rtl" : "ltr"} value={content} onChange={(e) => setContent(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={save.pending || !content.trim()}
            onClick={() =>
              save.run({
                title: title.trim() || content.trim().split(/\r?\n/)[0]!.slice(0, 80),
                content,
                language: language as "EN" | "FR" | "AR" | "DARIJA",
                category: "OTHER",
              })
            }
          >
            Save draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
