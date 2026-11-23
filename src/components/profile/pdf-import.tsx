"use client";

import { CircleCheck, FileUp, LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { readProfilePdfAction } from "@/app/(app)/profile/actions";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";
import type { ProfileField } from "@/services/profile";

const PDF_MAX_BYTES = 24 * 1024 * 1024;

export const PDF_FIELD_LABELS: Partial<Record<ProfileField, string>> = {
  headline: "Headline",
  about: "About",
  currentRole: "Current role",
  experience: "Previous experience",
  skills: "Skills",
  contactInfo: "Contact info",
  linkedinProfileUrl: "Profile URL",
};

const STEPS = [
  <>Open your own LinkedIn profile</>,
  <>
    <strong>Resources</strong> (or <strong>More</strong>) → <strong>Save to PDF</strong>
  </>,
  <>Upload that file here</>,
];

/**
 * "Upload LinkedIn's PDF": the file goes through /api/assets (as in the Repurposer), Claude copies the
 * sections out of it, and the caller fills the form for review. The server deletes the file afterwards.
 */
export function PdfImport({
  pdfTitle,
  disabled,
  onSections,
  size = "default",
}: {
  /** Upload title the server recognises as the profile export (services/profile PROFILE_PDF_TITLE). */
  pdfTitle: string;
  disabled?: boolean;
  onSections: (sections: Partial<Record<ProfileField, string>>) => void;
  /** "lg" for the hero (first visit), "default" inside the profile-text panel. */
  size?: "default" | "lg";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [lastRead, setLastRead] = useState<{ name: string; fields: string[]; notes: string[] } | null>(null);
  const read = useServerAction(readProfilePdfAction, {
    success: (d) => `Read ${d.fields.length} section${d.fields.length === 1 ? "" : "s"} from your PDF. Check them, then analyze.`,
  });
  const busy = uploading || read.pending;

  const onFile = async (file: File) => {
    try {
      if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") throw new Error("Upload the PDF that LinkedIn's Save to PDF gives you.");
      if (file.size > PDF_MAX_BYTES) throw new Error("PDFs up to 24 MB can be read.");
      setUploading(true);
      const form = new FormData();
      form.set("file", file);
      form.set("kind", "DOCUMENT");
      form.set("title", pdfTitle);
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as { asset?: { id: string }; error?: { message?: string } } | null;
      if (!res.ok || !body?.asset?.id) throw new Error(body?.error?.message ?? "Upload failed.");
      setUploading(false);
      const result = await read.run({ assetId: body.asset.id });
      if (result.ok) {
        onSections(result.data.sections);
        setLastRead({ name: file.name.slice(0, 120), fields: result.data.fields, notes: [...result.data.notes, ...result.data.truncated.map((f) => `${PDF_FIELD_LABELS[f] ?? f} was cut to the length the app stores.`)] });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that file.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
      <ol className="flex flex-wrap gap-2 text-sm">
        {STEPS.map((step, i) => (
          <li key={i} className="inline-flex items-center gap-2 rounded-full bg-card/80 py-1 ps-1 pe-3 shadow-xs ring-1 ring-black/[0.04] dark:bg-white/5 dark:ring-white/10">
            <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) void onFile(picked);
          }}
        />
        <Button type="button" size={size} variant={size === "lg" ? "default" : "outline"} disabled={disabled || busy} onClick={() => input.current?.click()}>
          {busy ? <LoaderCircle className="animate-spin" /> : <FileUp />} {uploading ? "Uploading…" : read.pending ? "Reading your PDF…" : "Upload LinkedIn PDF"}
        </Button>
        <span className="text-xs text-muted-foreground">Deleted as soon as it has been read.</span>
      </div>
      {lastRead ? (
        <div className="space-y-1 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-500/20">
          <p className="flex items-start gap-2">
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
            <span>
              From <span className="font-semibold">{lastRead.name}</span>: {lastRead.fields.map((f) => PDF_FIELD_LABELS[f as ProfileField] ?? f).join(", ")}.
            </span>
          </p>
          <p className="ps-6 text-xs opacity-80">The PDF has no banner, photo, Featured or recommendations: describe them in your profile text for a complete score.</p>
          {lastRead.notes.length ? (
            <ul className="list-disc ps-10 text-xs opacity-80">
              {lastRead.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
