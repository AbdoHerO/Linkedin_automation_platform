"use client";

import { useState } from "react";

import { importMetricsCsvAction, previewMetricsCsvAction } from "@/app/(app)/analytics/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { fmtInt } from "./format";

const MAX_BYTES = 2 * 1024 * 1024;
const FIELD_LABELS: Record<string, string> = {
  url: "Post URL",
  publishedAt: "Publish date",
  text: "Post text",
  impressions: "Impressions",
  membersReached: "Members reached",
  reactions: "Reactions",
  comments: "Comments",
  reposts: "Reposts",
  saves: "Saves",
  sends: "Sends",
  followerCount: "Followers",
  format: "Format",
  theme: "Theme",
  hookFormulaId: "Hook formula",
};

type Preview = Extract<Awaited<ReturnType<typeof previewMetricsCsvAction>>, { ok: true }>["data"];
type Result = Extract<Awaited<ReturnType<typeof importMetricsCsvAction>>, { ok: true }>["data"];

function Columns({ mapped, unmapped }: { mapped: Array<{ column: string; field: string }>; unmapped: string[] }) {
  return (
    <div className="space-y-1 text-sm">
      <p>
        <span className="font-medium">Mapped:</span>{" "}
        {mapped.length ? mapped.map((m) => `${m.column} → ${FIELD_LABELS[m.field] ?? m.field}`).join(", ") : "none"}
      </p>
      <p className={unmapped.length ? "" : "text-muted-foreground"}>
        <span className="font-medium">Not imported:</span> {unmapped.length ? unmapped.join(", ") : "none"}
      </p>
    </div>
  );
}

function Issues({ errors, warnings }: { errors: Array<{ row: number; message: string }>; warnings: string[] }) {
  if (!errors.length && !warnings.length) return null;
  return (
    <ScrollArea className="max-h-44 rounded-md border">
      <ul className="divide-y text-sm">
        {errors.map((e, i) => (
          <li key={`e${i}`} className="flex gap-3 px-3 py-1.5">
            <span className="w-14 shrink-0 text-muted-foreground tabular-nums">Row {e.row}</span>
            <span className="text-destructive">{e.message}</span>
          </li>
        ))}
        {warnings.map((w, i) => (
          <li key={`w${i}`} className="px-3 py-1.5 text-muted-foreground">
            {w}
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}

export function MetricsCsvImport() {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dateOrder, setDateOrder] = useState<"MDY" | "DMY">("MDY");
  const [capturedAt, setCapturedAt] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const check = useServerAction(previewMetricsCsvAction, { onSuccess: (p) => setPreview(p) });
  const commit = useServerAction(importMetricsCsvAction, {
    success: (r) => `Imported ${r.postsInFile} post${r.postsInFile === 1 ? "" : "s"} (${r.snapshotsCreated} metric snapshot${r.snapshotsCreated === 1 ? "" : "s"}).`,
    onSuccess: (r) => setResult(r),
  });

  const reset = () => {
    setCsv("");
    setFileName(null);
    setPreview(null);
    setResult(null);
    setFileError(null);
  };

  if (result) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
          {[
            ["Posts in file", result.postsInFile],
            ["New past posts", result.createdImportedPosts],
            ["Updated", result.updatedImportedPosts],
            ["Matched app posts", result.matchedAppPosts],
            ["Snapshots saved", result.snapshotsCreated],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg border p-2">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-lg font-semibold">{fmtInt(Number(value))}</p>
            </div>
          ))}
        </div>
        <Columns mapped={result.mappedColumns} unmapped={result.unmappedColumns} />
        <Issues errors={result.errors} warnings={result.warnings} />
        <Button variant="outline" onClick={reset}>
          Import another file
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FieldGroup className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="mcsv-file">LinkedIn analytics export (CSV)</FieldLabel>
          <Input
            id="mcsv-file"
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              setPreview(null);
              setFileError(null);
              if (!file) return;
              if (file.size > MAX_BYTES) {
                setFileError("The file is larger than 2 MB. Split it and import the parts.");
                return;
              }
              setFileName(file.name);
              setCsv(await file.text());
            }}
          />
          <FieldDescription>
            In LinkedIn: Analytics → Content → Export, open the file and save the sheet you want (e.g. per-post metrics or TOP POSTS) as CSV. Any column
            order works; unknown columns are reported, not guessed.
          </FieldDescription>
          {fileError ? <p className="text-sm text-destructive">{fileError}</p> : null}
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="mcsv-dates">Dates like 03/04/2026 mean</FieldLabel>
            <Select value={dateOrder} onValueChange={(v) => setDateOrder(v as "MDY" | "DMY")}>
              <SelectTrigger id="mcsv-dates" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="MDY">Month/Day/Year</SelectItem>
                <SelectItem value="DMY">Day/Month/Year</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="mcsv-asof">Numbers as of</FieldLabel>
            <Input id="mcsv-asof" type="date" value={capturedAt} onChange={(e) => setCapturedAt(e.target.value)} />
            <FieldDescription>Default: today (the export date).</FieldDescription>
          </Field>
        </div>
        <Field className="md:col-span-2">
          <FieldLabel htmlFor="mcsv-text">…or paste CSV text</FieldLabel>
          <Textarea
            id="mcsv-text"
            rows={4}
            value={csv}
            onChange={(e) => {
              setCsv(e.target.value);
              setFileName(null);
              setPreview(null);
            }}
            className="font-mono text-xs"
            placeholder={"Post URL,Post publish date,Impressions,Reactions,Comments,Reposts\nhttps://www.linkedin.com/feed/update/urn:li:activity:…,11/03/2026,1200,40,8,"}
          />
          {fileName ? <FieldDescription>Loaded {fileName}</FieldDescription> : null}
        </Field>
      </FieldGroup>

      {preview ? (
        <div className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-medium">
            Validation — nothing saved yet: {fmtInt(preview.posts)} posts ({fmtInt(preview.withMetrics)} with at least one metric) from{" "}
            {fmtInt(preview.totalRows)} rows, {fmtInt(preview.errors.length)} row error(s).
          </p>
          <Columns mapped={preview.mappedColumns} unmapped={preview.unmappedColumns} />
          {preview.sample.length ? (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-2 py-1 text-start font-medium">Row</th>
                    <th className="px-2 py-1 text-start font-medium">Post</th>
                    <th className="px-2 py-1 text-start font-medium">Published</th>
                    <th className="px-2 py-1 text-end font-medium">Impressions</th>
                    <th className="px-2 py-1 text-end font-medium">Reactions</th>
                    <th className="px-2 py-1 text-end font-medium">Comments</th>
                    <th className="px-2 py-1 text-end font-medium">Reposts</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.sample.map((s) => (
                    <tr key={s.row} className="border-t">
                      <td className="px-2 py-1 tabular-nums">{s.row}</td>
                      <td className="max-w-56 truncate px-2 py-1">{s.text || s.url}</td>
                      <td className="px-2 py-1 tabular-nums">{s.publishedAt ?? "—"}</td>
                      {(["impressions", "reactions", "comments", "reposts"] as const).map((k) => (
                        <td key={k} className="px-2 py-1 text-end tabular-nums">
                          {fmtInt(s.metrics[k]) ?? <span title="Not available from an authorized source">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <Issues errors={preview.errors} warnings={preview.warnings} />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <PendingButton variant="outline" pending={check.pending} disabled={!csv.trim()} onClick={() => void check.run({ csv, dateOrder })}>
          Validate
        </PendingButton>
        <PendingButton
          pending={commit.pending}
          disabled={!preview || preview.posts === 0}
          onClick={() => void commit.run({ csv, dateOrder, capturedAt, fileName: fileName ?? undefined })}
        >
          Import {preview ? fmtInt(preview.posts) : ""} posts
        </PendingButton>
      </div>
    </div>
  );
}
