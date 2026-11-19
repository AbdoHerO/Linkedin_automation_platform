"use server";

import { z } from "zod";

import { runContentAudit } from "@/agents/insights-agent";
import { runAction } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import { generateReportNow } from "@/services/analytics";
import {
  createImportedPost,
  deleteImportedPost,
  deleteMetricSnapshot,
  importPostAnalyticsCsv,
  METRIC_FIELDS,
  METRIC_LABELS,
  parseMetricNumber,
  parsePostAnalyticsCsv,
  recordMetricSnapshot,
  updateImportedPost,
  type MetricValues,
} from "@/services/metrics-import";

const id = z.string().min(1).max(64);
const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")]).optional();
const toDate = (v: string | undefined) => (v ? new Date(`${v}T12:00:00.000Z`) : null);

/** Metric inputs arrive as text: blank = not available (null), never zero. */
function parseValues(raw: Record<string, string | undefined>): MetricValues {
  const values = {} as MetricValues;
  const problems: string[] = [];
  for (const f of METRIC_FIELDS) {
    const parsed = parseMetricNumber(raw[f] ?? "");
    if (parsed.error) problems.push(`${METRIC_LABELS[f]}: ${parsed.error}`);
    values[f] = parsed.value;
  }
  if (problems.length) throw new AppError("VALIDATION", problems.join(" "));
  return values;
}

const metricsSchema = z.object({
  target: z.object({ kind: z.enum(["post", "imported"]), id }),
  values: z.record(z.string(), z.string().max(30).optional()),
  capturedAt: day,
  notes: z.string().max(1000).optional(),
});

export async function recordMetricsAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = metricsSchema.parse(input);
      const snapshot = await recordMetricSnapshot(user.id, {
        target: data.target,
        values: parseValues(data.values),
        capturedAt: toDate(data.capturedAt),
        notes: data.notes ?? null,
      });
      return { id: snapshot.id };
    },
    { message: "Metrics saved" },
  );
}

export async function deleteSnapshotAction(snapshotId: string) {
  return runAction(
    async (user) => {
      await deleteMetricSnapshot(user.id, id.parse(snapshotId));
      return null;
    },
    { message: "Snapshot deleted" },
  );
}

const importedPostSchema = z.object({
  text: z.string().max(10_000).default(""),
  externalUrl: z.string().max(500).optional(),
  publishedAt: day,
  format: z.enum(["", "TEXT", "IMAGE", "VIDEO", "DOCUMENT"]).optional(),
  theme: z.string().max(120).optional(),
  hookFormulaId: z.union([z.literal(""), z.coerce.number().int().min(1).max(50)]).optional(),
});

function toImportedInput(data: z.infer<typeof importedPostSchema>) {
  return {
    text: data.text,
    externalUrl: data.externalUrl || null,
    publishedAt: toDate(data.publishedAt),
    format: data.format ? data.format : null,
    theme: data.theme || null,
    hookFormulaId: typeof data.hookFormulaId === "number" ? data.hookFormulaId : null,
  };
}

export async function createImportedPostAction(input: unknown) {
  return runAction(
    async (user) => {
      const post = await createImportedPost(user.id, toImportedInput(importedPostSchema.parse(input)));
      return { id: post.id };
    },
    { message: "Past post added" },
  );
}

export async function updateImportedPostAction(postId: string, input: unknown) {
  return runAction(
    async (user) => {
      await updateImportedPost(user.id, id.parse(postId), toImportedInput(importedPostSchema.parse(input)));
      return null;
    },
    { message: "Post updated" },
  );
}

export async function deleteImportedPostAction(postId: string) {
  return runAction(
    async (user) => {
      await deleteImportedPost(user.id, id.parse(postId));
      return null;
    },
    { message: "Post removed" },
  );
}

const csvSchema = z.object({
  csv: z.string().min(1, "Choose or paste a CSV file").max(2 * 1024 * 1024, "The file is larger than 2 MB"),
  dateOrder: z.enum(["MDY", "DMY"]).default("MDY"),
  capturedAt: day,
  fileName: z.string().max(200).optional(),
});

/** Dry run: column mapping and row validation. Nothing is saved. */
export async function previewMetricsCsvAction(input: unknown) {
  return runAction(
    async () => {
      const data = csvSchema.parse(input);
      const preview = parsePostAnalyticsCsv(data.csv, { dateOrder: data.dateOrder });
      return {
        totalRows: preview.totalRows,
        posts: preview.rows.length,
        withMetrics: preview.rows.filter((r) => METRIC_FIELDS.some((f) => r.metrics[f] !== null)).length,
        errors: preview.errors,
        warnings: preview.warnings,
        mappedColumns: preview.mappedColumns,
        unmappedColumns: preview.unmappedColumns,
        sample: preview.rows.slice(0, 8).map((r) => ({
          row: r.row,
          url: r.url,
          text: r.text.slice(0, 80),
          publishedAt: r.publishedAt ? r.publishedAt.toISOString().slice(0, 10) : null,
          metrics: r.metrics,
        })),
      };
    },
    { refresh: false },
  );
}

export async function importMetricsCsvAction(input: unknown) {
  return runAction(async (user) => {
    const data = csvSchema.parse(input);
    return importPostAnalyticsCsv(user.id, data.csv, { dateOrder: data.dateOrder, capturedAt: toDate(data.capturedAt), fileName: data.fileName ?? null });
  });
}

const auditSchema = z.object({ from: day, to: day });

export async function runContentAuditAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = auditSchema.parse(input ?? {});
      const to = data.to ? new Date(`${data.to}T00:00:00.000Z`) : null;
      const report = await runContentAudit(
        { userId: user.id },
        { from: data.from ? new Date(`${data.from}T00:00:00.000Z`) : null, to: to ? new Date(to.getTime() + 86_400_000) : null },
      );
      return { id: report.id };
    },
    { message: "Content audit saved as a report" },
  );
}

export async function generateReportAction(periodDays: number) {
  return runAction(
    async (user) => {
      const days = z.union([z.literal(7), z.literal(30)]).parse(periodDays);
      const report = await generateReportNow(user.id, days);
      return { id: report.id };
    },
    { message: "Report generated" },
  );
}
