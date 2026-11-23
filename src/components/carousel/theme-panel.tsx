"use client";

/* eslint-disable @next/next/no-img-element -- previews of the owner's own uploaded assets */
import { ImagePlus, LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { contrastRatio, isHexColor, TEMPLATE_IDS, TEMPLATES, type TemplateId, type ThemeSettings } from "@/lib/carousel/themes";
import { cn } from "@/lib/utils";

const IMAGE_TYPES = "image/png,image/jpeg";
const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/** Uploads an image through POST /api/assets (kind IMAGE, linked to the carousel) and returns its id. */
async function uploadCarouselImage(file: File, carouselId: string, title: string): Promise<string> {
  if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error("Use a PNG or JPG image.");
  if (file.size > IMAGE_MAX_BYTES) throw new Error("Images up to 8 MB.");
  const form = new FormData();
  form.set("file", file);
  form.set("kind", "IMAGE");
  form.set("carouselId", carouselId);
  form.set("title", title);
  const res = await fetch("/api/assets", { method: "POST", body: form });
  const body = (await res.json().catch(() => null)) as { asset?: { id: string }; error?: { message?: string } } | null;
  if (!res.ok || !body?.asset?.id) throw new Error(body?.error?.message ?? "Upload failed.");
  return body.asset.id;
}

function ImageSlot({
  label,
  description,
  assetId,
  carouselId,
  onChange,
}: {
  label: string;
  description: string;
  assetId: string | null;
  carouselId: string;
  onChange: (id: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-3">
        <div className="flex size-16 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
          {assetId ? <img src={`/api/assets/${assetId}`} alt="" className="max-h-full max-w-full object-contain" /> : <ImagePlus className="size-5 text-muted-foreground" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={IMAGE_TYPES}
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                onChange(await uploadCarouselImage(file, carouselId, label));
                toast.success(`${label} uploaded. Save to keep it.`);
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Upload failed.");
              } finally {
                setUploading(false);
                if (input.current) input.current.value = "";
              }
            }}
          />
          <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => input.current?.click()}>
            {uploading ? <LoaderCircle className="animate-spin" /> : <ImagePlus />} {assetId ? "Replace" : "Upload"}
          </Button>
          {assetId ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
              <Trash2 /> Remove
            </Button>
          ) : null}
        </div>
      </div>
      <FieldDescription>{description}</FieldDescription>
    </Field>
  );
}

/** Template, single accent colour, handle, logo and background image. */
export function ThemePanel({
  carouselId,
  templateId,
  theme,
  handle,
  onTemplateChange,
  onThemeChange,
  onHandleChange,
}: {
  carouselId: string;
  templateId: TemplateId;
  theme: ThemeSettings;
  handle: string;
  onTemplateChange: (id: TemplateId) => void;
  onThemeChange: (theme: ThemeSettings) => void;
  onHandleChange: (handle: string) => void;
}) {
  const template = TEMPLATES[templateId];
  const [accentText, setAccentText] = useState(theme.accent);
  const [syncedAccent, setSyncedAccent] = useState(theme.accent);
  if (theme.accent !== syncedAccent) {
    setSyncedAccent(theme.accent);
    setAccentText(theme.accent);
  }
  const contrast = contrastRatio(theme.accent, template.background);

  return (
    <div className="space-y-5">
      <Field>
        <FieldLabel>Template</FieldLabel>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TEMPLATE_IDS.map((id) => {
            const t = TEMPLATES[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTemplateChange(id)}
                aria-pressed={id === templateId}
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-2.5 text-start text-sm transition-colors hover:bg-muted/60",
                  id === templateId && "border-primary ring-2 ring-ring/40",
                )}
              >
                <span className="mt-0.5 flex h-10 w-8 shrink-0 flex-col justify-between overflow-hidden rounded border p-1" style={{ background: t.background }}>
                  <span className="h-1 w-4 rounded" style={{ background: t.defaultAccent }} />
                  <span className="h-1.5 w-5 rounded" style={{ background: t.text }} />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">{t.name}</span>
                  <span className="block text-xs text-muted-foreground">{t.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Field>

      <Field>
        <FieldLabel htmlFor="accent">Accent colour (one only)</FieldLabel>
        <div className="flex items-center gap-2">
          <input
            id="accent"
            type="color"
            value={theme.accent}
            onChange={(e) => onThemeChange({ ...theme, accent: e.target.value.toUpperCase() })}
            className="h-8 w-12 cursor-pointer rounded border bg-transparent p-0.5"
            aria-label="Pick the accent colour"
          />
          <Input
            value={accentText}
            maxLength={7}
            className="w-28 font-mono"
            aria-label="Accent colour hex value"
            onChange={(e) => {
              setAccentText(e.target.value);
              if (isHexColor(e.target.value)) onThemeChange({ ...theme, accent: e.target.value.toUpperCase() });
            }}
          />
          <Button type="button" size="sm" variant="ghost" onClick={() => onThemeChange({ ...theme, accent: template.defaultAccent })}>
            Reset
          </Button>
        </div>
        {contrast < 3 ? (
          <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <TriangleAlert className="size-3.5" /> Low contrast with the page ({contrast}:1). Numbers and highlights may be hard to read on a phone.
          </p>
        ) : null}
      </Field>

      <Field>
        <FieldLabel htmlFor="handle">Handle on every slide</FieldLabel>
        <Input id="handle" value={handle} maxLength={80} placeholder="@yourname or linkedin.com/in/yourname" onChange={(e) => onHandleChange(e.target.value)} />
        <FieldDescription>Screenshots travel without you: the handle sits small in the bottom corner of each slide.</FieldDescription>
      </Field>

      <ImageSlot
        label="Logo"
        description="Optional, PNG or JPG. Shown small in the top corner."
        assetId={theme.logoAssetId}
        carouselId={carouselId}
        onChange={(id) => onThemeChange({ ...theme, logoAssetId: id })}
      />
      <ImageSlot
        label="Background image"
        description="Optional. A veil keeps the type readable; plain backgrounds read best on mobile."
        assetId={theme.backgroundAssetId}
        carouselId={carouselId}
        onChange={(id) => onThemeChange({ ...theme, backgroundAssetId: id })}
      />
      {theme.backgroundAssetId ? (
        <Field>
          <FieldLabel htmlFor="veil">Background veil ({Math.round(theme.backgroundVeil * 100)}%)</FieldLabel>
          <input
            id="veil"
            type="range"
            min={0}
            max={0.85}
            step={0.05}
            value={theme.backgroundVeil}
            onChange={(e) => onThemeChange({ ...theme, backgroundVeil: Number(e.target.value) })}
            className="w-full accent-primary"
          />
        </Field>
      ) : null}
    </div>
  );
}
