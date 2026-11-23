"use client";

import { PenLine } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { CharCount, PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { textDir } from "@/lib/engagement/formats";
import { cn } from "@/lib/utils";

import { ContentTextarea } from "./content-textarea";

/**
 * A draft you can read, copy, and edit in place: the text shows as text, "Edit" turns it into a textarea with
 * "Save edit". Remount it (React `key`) when the saved value changes on the server.
 */
export function EditableText({
  value,
  language,
  editable,
  onSave,
  saving = false,
  max,
  warnAt,
  label,
  copyLabel = "Copy",
  rows = 4,
  canSave,
  actions,
  textClassName,
}: {
  value: string;
  language?: string | null;
  editable: boolean;
  onSave?: (text: string) => void;
  saving?: boolean;
  max?: number;
  warnAt?: number;
  /** Accessible name of the textarea. */
  label: string;
  copyLabel?: string;
  rows?: number;
  /** Extra condition for "Save edit" (e.g. the 200-character invite limit). */
  canSave?: (text: string) => boolean;
  /** Buttons shown after Copy / Edit ("I posted it"…). */
  actions?: React.ReactNode;
  textClassName?: string;
}) {
  const [text, setText] = useState(value);
  const [editing, setEditing] = useState(false);
  const changed = text.trim() !== value.trim();
  const dir = language ? textDir(language) : "auto";

  return (
    <div className="space-y-3">
      {editing ? (
        <div className="space-y-1.5">
          <ContentTextarea language={language} rows={rows} value={text} onChange={(e) => setText(e.target.value)} aria-label={label} />
          {max ? (
            <div className="flex justify-end">
              <CharCount value={text} max={max} warnAt={warnAt} />
            </div>
          ) : null}
        </div>
      ) : (
        <p dir={dir} className={cn("content-text text-[0.95rem] leading-relaxed whitespace-pre-wrap", textClassName)}>
          {text}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <PendingButton
              size="sm"
              variant="soft"
              pending={saving}
              disabled={!changed || !text.trim() || (canSave ? !canSave(text) : false)}
              onClick={() => onSave?.(text)}
            >
              Save edit
            </PendingButton>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setText(value);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </>
        ) : null}
        <CopyButton text={text} label={copyLabel} />
        {editable && !editing ? (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            <PenLine /> Edit
          </Button>
        ) : null}
        {actions ? <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
