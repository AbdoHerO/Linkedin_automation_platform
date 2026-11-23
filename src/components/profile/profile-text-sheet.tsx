"use client";

import { ClipboardPaste, FileText, Gauge, LoaderCircle, Save } from "lucide-react";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Pill } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { useDirection } from "@/components/ui/direction";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ProfileField } from "@/services/profile";

import { PdfImport } from "./pdf-import";
import { ProfileForm } from "./profile-form";

type Source = "pdf" | "paste";

/** "Update my profile text": LinkedIn's PDF or the sections pasted by hand, in a side panel. Kept in this app only. */
export function ProfileTextSheet({
  open,
  onOpenChange,
  values,
  onChange,
  onSections,
  pdfTitle,
  aiConfigured,
  dirty,
  saving,
  analyzing,
  canAnalyze,
  onSave,
  onAnalyze,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  values: Record<ProfileField, string>;
  onChange: (field: ProfileField, value: string) => void;
  onSections: (sections: Partial<Record<ProfileField, string>>) => void;
  pdfTitle: string;
  aiConfigured: boolean;
  dirty: boolean;
  saving: boolean;
  analyzing: boolean;
  canAnalyze: boolean;
  onSave: () => void;
  onAnalyze: () => void;
}) {
  const direction = useDirection();
  const fields = Object.keys(values) as ProfileField[];
  const filled = fields.filter((field) => values[field].trim()).length;
  const hasBasics = Boolean(values.headline.trim() || values.about.trim());
  const [source, setSource] = useState<Source>(hasBasics ? "paste" : "pdf");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    // Each time the panel opens: show the text if there is some (e.g. just read from the PDF), the PDF upload otherwise.
    setWasOpen(open);
    if (open) setSource(hasBasics ? "paste" : "pdf");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={direction === "rtl" ? "left" : "right"} className="w-full gap-0 overflow-y-auto bg-background p-0 sm:max-w-2xl">
        <SheetHeader className="space-y-2 px-5 pt-5 pb-3">
          <SheetTitle className="font-heading text-lg font-bold">Your profile text</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2">
            <span>Kept in this app only.</span>
            <Pill tone={filled ? "blue" : "slate"}>
              {filled} of {fields.length} sections filled
            </Pill>
            {dirty ? <Pill tone="amber">Unsaved changes</Pill> : null}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-5 pb-5">
          <ToggleGroup type="single" variant="outline" value={source} onValueChange={(v) => v && setSource(v as Source)}>
            <ToggleGroupItem value="pdf" className="px-3">
              <FileText /> LinkedIn PDF
            </ToggleGroupItem>
            <ToggleGroupItem value="paste" className="px-3">
              <ClipboardPaste /> Paste sections
            </ToggleGroupItem>
          </ToggleGroup>
          {source === "pdf" ? (
            <div className="space-y-3">
              <PdfImport pdfTitle={pdfTitle} disabled={!aiConfigured} onSections={onSections} />
              {hasBasics ? (
                <Button variant="link" className="h-auto p-0" onClick={() => setSource("paste")}>
                  Review or edit the text ({filled} sections filled)
                </Button>
              ) : null}
            </div>
          ) : (
            <ProfileForm values={values} dir="auto" onChange={onChange} />
          )}
        </div>
        <SheetFooter className="sticky bottom-0 flex-row flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-5 py-3 backdrop-blur">
          <PendingButton variant="ghost" pending={saving} disabled={!dirty} onClick={onSave}>
            <Save /> Save without analyzing
          </PendingButton>
          <Button disabled={!canAnalyze} onClick={onAnalyze}>
            {analyzing ? <LoaderCircle className="animate-spin" /> : <Gauge />} Save and analyze
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
