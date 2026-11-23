"use client";

import { FileUp, Upload } from "lucide-react";
import { useState } from "react";

import { importLeadsAction, previewLeadImportAction } from "@/app/(app)/engagement/people/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import type { LeadImportReport } from "@/services/leads";

import { statusLabel } from "./constants";
import { formatCount } from "@/lib/format";

const MAX_BYTES = 2 * 1024 * 1024;

function IssueList({ title, items }: { title: string; items: Array<{ row: number; text: string }> }) {
  if (!items.length) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">
        {title} ({items.length})
      </p>
      <ScrollArea className="max-h-40 rounded-md border">
        <ul className="divide-y text-sm">
          {items.map((i, k) => (
            <li key={`${i.row}-${k}`} className="flex gap-3 px-3 py-1.5">
              <span className="w-14 shrink-0 text-muted-foreground tabular-nums">Row {i.row}</span>
              <span className="min-w-0 break-words">{i.text}</span>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}

function ReportView({ report }: { report: LeadImportReport }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {[
          [report.committed ? "Created" : "Will create", report.committed ? report.created : report.toCreate],
          [report.committed ? "Restored" : "Will restore", report.committed ? report.restored : report.toRestore],
          ["Skipped", report.skipped.length],
          ["Errors", report.errors.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-lg border p-2">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-semibold">{formatCount(Number(value))}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Columns used: {report.mappedColumns.map((m) => m.column).join(", ") || "none"}.
        {report.unmappedColumns.length ? ` Not imported: ${report.unmappedColumns.join(", ")}.` : ""}
      </p>
      {!report.committed && report.sample.length ? (
        <div className="space-y-1">
          <p className="text-sm font-medium">First rows to import</p>
          <ul className="space-y-0.5 text-sm">
            {report.sample.map((s) => (
              <li key={s.row} className="truncate" dir="auto">
                <span className="text-muted-foreground tabular-nums">Row {s.row}:</span> {s.fullName}
                {s.jobTitle || s.company ? ` — ${[s.jobTitle, s.company].filter(Boolean).join(", ")}` : ""} · {statusLabel(s.status)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <IssueList title="Errors (row not imported)" items={report.errors.map((e) => ({ row: e.row, text: e.message }))} />
      <IssueList title="Skipped" items={report.skipped.map((e) => ({ row: e.row, text: e.reason }))} />
    </div>
  );
}

export function LeadImportDialog() {
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dateOrder, setDateOrder] = useState<"MDY" | "DMY">("MDY");
  const [report, setReport] = useState<LeadImportReport | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const preview = useServerAction(previewLeadImportAction, { onSuccess: (r) => setReport(r) });
  const commit = useServerAction(importLeadsAction, {
    success: (r) => `Imported ${r.created} ${r.created === 1 ? "person" : "people"}${r.restored ? `, restored ${r.restored}` : ""}.`,
    onSuccess: (r) => setReport(r),
  });

  const reset = () => {
    setCsv("");
    setFileName(null);
    setReport(null);
    setFileError(null);
  };

  const onFile = async (file: File | undefined) => {
    setReport(null);
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setFileError("The file is larger than 2 MB. Split it and import the parts.");
      return;
    }
    setFileName(file.name);
    setCsv(await file.text());
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Upload /> Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import people from a CSV</DialogTitle>
          <DialogDescription>
            Works with this app&apos;s export and LinkedIn&apos;s connections export (Settings → Data privacy → Get a copy of your data). Rows are
            de-duplicated by LinkedIn URL; invalid rows are reported and skipped. Importing never contacts anyone.
          </DialogDescription>
        </DialogHeader>

        {report?.committed ? (
          <ReportView report={report} />
        ) : (
          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor="lead-csv-file">CSV file</FieldLabel>
              <Input id="lead-csv-file" type="file" accept=".csv,text/csv" onChange={(e) => void onFile(e.target.files?.[0])} />
              <FieldDescription>
                Recognised columns: Name (or First name + Last name), LinkedIn URL, Company, Job title, Industry, Location, Source, Status, Tags,
                Notes, Follow-up, Last interaction. Max 2 MB / 2,000 rows.
              </FieldDescription>
              {fileError ? <p className="text-sm text-destructive">{fileError}</p> : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-csv-text">…or paste CSV text</FieldLabel>
              <Textarea
                id="lead-csv-text"
                rows={5}
                value={csv}
                onChange={(e) => {
                  setCsv(e.target.value);
                  setFileName(null);
                  setReport(null);
                }}
                placeholder={"Name,LinkedIn URL,Company,Job title,Status,Tags\nAna Lima,https://www.linkedin.com/in/ana,Lima Co,Engineering Manager,qualified,hiring-manager"}
                className="font-mono text-xs"
              />
              {fileName ? <FieldDescription>Loaded {fileName}</FieldDescription> : null}
            </Field>
            <Field className="max-w-xs">
              <FieldLabel htmlFor="lead-csv-dates">Dates like 03/04/2026 mean</FieldLabel>
              <Select value={dateOrder} onValueChange={(v) => setDateOrder(v as "MDY" | "DMY")}>
                <SelectTrigger id="lead-csv-dates" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MDY">Month/Day/Year</SelectItem>
                  <SelectItem value="DMY">Day/Month/Year</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {report ? (
              <Alert>
                <FileUp />
                <AlertTitle>Validation result — nothing has been saved yet</AlertTitle>
                <AlertDescription>
                  <ReportView report={report} />
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
        )}

        <DialogFooter>
          {report?.committed ? (
            <>
              <Button variant="outline" onClick={reset}>
                Import another file
              </Button>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </>
          ) : (
            <>
              <PendingButton variant="outline" pending={preview.pending} disabled={!csv.trim()} onClick={() => void preview.run({ csv, dateOrder })}>
                Validate
              </PendingButton>
              <PendingButton
                pending={commit.pending}
                disabled={!report || report.toCreate + report.toRestore === 0}
                onClick={() => void commit.run({ csv, dateOrder })}
              >
                Import {report ? formatCount(report.toCreate + report.toRestore) : ""} people
              </PendingButton>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
