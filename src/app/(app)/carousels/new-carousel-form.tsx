"use client";

import { GalleryHorizontalEnd, PenLine, Repeat2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { isRtlLanguage, LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { DEFAULT_SLIDES, MAX_SLIDES, MIN_SLIDES } from "@/lib/carousel/rules";
import { TEMPLATE_IDS, TEMPLATES, type TemplateId } from "@/lib/carousel/themes";

import { createCarouselAction } from "./actions";

export interface CarouselPrefill {
  topic: string;
  language?: string;
  audience?: string | null;
  slideTarget?: number;
  sourceMaterial?: string;
  origin: "repurpose" | "link";
}

const SLIDE_OPTIONS = Array.from({ length: MAX_SLIDES - MIN_SLIDES + 1 }, (_, i) => MIN_SLIDES + i);

export function NewCarouselForm({
  aiConfigured,
  defaultLanguage,
  defaultHandle,
  prefill,
}: {
  aiConfigured: boolean;
  defaultLanguage: string;
  defaultHandle: string;
  prefill: CarouselPrefill | null;
}) {
  const router = useRouter();
  const [topic, setTopic] = useState(prefill?.topic ?? "");
  const [audience, setAudience] = useState(prefill?.audience ?? "");
  const [language, setLanguage] = useState(prefill?.language ?? defaultLanguage);
  const [slides, setSlides] = useState(String(prefill?.slideTarget ?? DEFAULT_SLIDES));
  const [handle, setHandle] = useState(defaultHandle);
  const [templateId, setTemplateId] = useState<TemplateId>("minimal-light");
  const [sourceMaterial, setSourceMaterial] = useState(prefill?.sourceMaterial ?? "");
  const [singleClaim, setSingleClaim] = useState<{ reason: string; topic: string } | null>(null);

  const create = useServerAction(createCarouselAction, {
    success: (d) => (d.status === "CREATED" ? (d.needsInput ? `Carousel drafted. It needs ${d.needsInput} fact(s) from you.` : "Carousel drafted.") : null),
    onSuccess: (d) => {
      if (d.status === "CREATED") router.push(`/carousels/${d.carouselId}`);
      else setSingleClaim({ reason: d.reason, topic: d.topic });
    },
  });

  const submit = (force: boolean) => {
    setSingleClaim(null);
    create.run({
      topic,
      audience: audience.trim() || undefined,
      language: language as "EN",
      slideTarget: Number(slides),
      handle: handle.trim() || undefined,
      templateId,
      sourceMaterial: sourceMaterial.trim() || undefined,
      force,
    });
  };
  const dir = isRtlLanguage(language) ? "rtl" : "ltr";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GalleryHorizontalEnd className="size-5 text-[#0A66C2]" /> New carousel
        </CardTitle>
        <CardDescription>
          Document posts reward one idea broken into steps and punish a text post cut into pieces. Claude checks that first, then writes the outline, every slide and the post text.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!aiConfigured ? (
          <Alert>
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add a Claude API key in Settings → API keys to generate carousels.</AlertDescription>
          </Alert>
        ) : null}
        {prefill?.origin === "repurpose" ? (
          <Alert>
            <Repeat2 />
            <AlertTitle>Outline from the Repurposer</AlertTitle>
            <AlertDescription>The topic and source outline below come from your repurposing session. Review them, then generate.</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="carousel-topic">Topic</FieldLabel>
            <Textarea
              id="carousel-topic"
              dir={dir}
              className="content-text min-h-24"
              maxLength={2000}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="An idea with sequence, e.g. 'The 5 steps we use to turn a client call into a proposal in 20 minutes'."
            />
            <FieldDescription>Steps, a countdown, a before/after progression or a framework with parts. Real numbers only; missing ones come back as {"{{placeholders}}"}.</FieldDescription>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field>
              <FieldLabel>Language</FieldLabel>
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </Field>
            <Field>
              <FieldLabel>Slides</FieldLabel>
              <Select value={slides} onValueChange={setSlides}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SLIDE_OPTIONS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} slides
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>Template</FieldLabel>
              <Select value={templateId} onValueChange={(v) => setTemplateId(v as TemplateId)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATE_IDS.map((id) => (
                    <SelectItem key={id} value={id}>
                      {TEMPLATES[id].name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="carousel-handle">Handle</FieldLabel>
              <Input id="carousel-handle" value={handle} maxLength={80} placeholder="@yourname" onChange={(e) => setHandle(e.target.value)} />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="carousel-audience">Target audience (optional)</FieldLabel>
            <Input id="carousel-audience" value={audience} maxLength={300} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. agency owners with 5-20 people" />
          </Field>
          <Field>
            <FieldLabel htmlFor="carousel-source">Source notes or outline (optional)</FieldLabel>
            <Textarea
              id="carousel-source"
              dir={dir}
              className="content-text min-h-20 text-sm"
              maxLength={20_000}
              value={sourceMaterial}
              onChange={(e) => setSourceMaterial(e.target.value)}
              placeholder="Facts, steps or an outline to build on. Slides use only the numbers you give here."
            />
          </Field>
        </FieldGroup>

        {singleClaim ? (
          <Alert>
            <PenLine />
            <AlertTitle>This reads as one claim, not a sequence</AlertTitle>
            <AlertDescription>
              <span>{singleClaim.reason} Splitting one claim across eight slides is the most common way carousels fail: write it as a text post instead.</span>
              <span className="mt-2 flex flex-wrap gap-2">
                <Button asChild size="sm">
                  <Link href={`/studio?idea=${encodeURIComponent(singleClaim.topic)}`}>Write it in AI Content Studio</Link>
                </Button>
                <Button size="sm" variant="outline" disabled={create.pending} onClick={() => submit(true)}>
                  Build a carousel anyway
                </Button>
              </span>
            </AlertDescription>
          </Alert>
        ) : null}

        <PendingButton pending={create.pending} disabled={!aiConfigured || topic.trim().length < 3} onClick={() => submit(false)}>
          Check the idea and draft the slides
        </PendingButton>
      </CardContent>
    </Card>
  );
}
