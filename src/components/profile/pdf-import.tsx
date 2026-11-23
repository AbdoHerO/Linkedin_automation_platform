"use client";

import { FileUp, LoaderCircle } from "lucide-react";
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

/**
 * "Upload LinkedIn's PDF": the file goes through /api/assets (as in the Repurposer), Claude copies the
 * sections out of it, and the caller fills the form for review. The server deletes the file afterwards.
 */
export function PdfImport({
  pdfTitle,
  disabled,
  onSections,
}: {
  /** Upload title the server recognises as the profile export (services/profile PROFILE_PDF_TITLE). */
  pdfTitle: string;
  disabled?: boolean;
  onSections: (sections: Partial<Record<ProfileField, string>>) => void;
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
      <ol className="list-decimal space-y-1 ps-5 text-sm text-muted-foreground">
        <li>On LinkedIn, open your own profile.</li>
        <li>
          Click <strong>Resources</strong> (or <strong>More</strong>), then <strong>Save to PDF</strong>.
        </li>
        <li>Upload that file here. Claude copies your headline, About, experience and skills into the form below; nothing is rewritten yet.</li>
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
        <Button type="button" variant="outline" disabled={disabled || busy} onClick={() => input.current?.click()}>
          {busy ? <LoaderCircle className="animate-spin" /> : <FileUp />} {uploading ? "Uploading…" : read.pending ? "Reading your PDF…" : "Upload LinkedIn PDF"}
        </Button>
        <span className="text-xs text-muted-foreground">The file is deleted as soon as it has been read.</span>
      </div>
      {lastRead ? (
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <p>
            From <span className="font-medium">{lastRead.name}</span>: {lastRead.fields.map((f) => PDF_FIELD_LABELS[f as ProfileField] ?? f).join(", ")}.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            LinkedIn&apos;s PDF has no banner, photo, Featured, recommendations or activity. Describe them in the sections below for a complete score (optional).
          </p>
          {lastRead.notes.length ? (
            <ul className="mt-1 list-disc ps-5 text-xs text-muted-foreground">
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
