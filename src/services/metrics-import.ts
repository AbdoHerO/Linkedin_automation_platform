import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { MetricSource, PostFormat } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";

/**
 * Metrics import (Module 19) — the ONLY way engagement metrics enter the app.
 *
 * LinkedIn member post analytics need r_member_postAnalytics, which this app is not authorized for,
 * so metrics come from (a) manual entry per post or (b) the owner's own LinkedIn analytics export
 * (CSV). A blank value means "not available" and is stored as null — never as zero.
 *
 * This file also holds the small, dependency-free CSV primitives (parse, header mapping, escaping
 * with formula-injection protection) shared by the leads import/export and the report export.
 */

// =====================================================================
// CSV primitives
// =====================================================================

export type CsvDelimiter = "," | ";" | "\t";

/** Picks the delimiter that occurs most often (outside quotes) on the first non-empty line. */
export function detectDelimiter(text: string): CsvDelimiter {
  const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/).find((l) => l.trim()) ?? "";
  const counts: Record<CsvDelimiter, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === "," || ch === ";" || ch === "\t")) counts[ch] += 1;
  }
  const best = (Object.entries(counts) as Array<[CsvDelimiter, number]>).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : ",";
}

/**
 * RFC 4180 parser (quoted fields, escaped quotes, embedded newlines, CRLF/LF, UTF-8 BOM).
 * Every record is kept — including empty ones — so record index + 1 equals the spreadsheet row
 * number used in per-row error reports.
 */
export function parseCsv(input: string, opts: { delimiter?: CsvDelimiter } = {}): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = opts.delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;

  const endField = () => {
    row.push(field);
    field = "";
    fieldStarted = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      continue;
    }
    if (ch === delimiter) {
      endField();
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
      continue;
    }
    field += ch;
    fieldStarted = true;
  }
  if (field !== "" || fieldStarted || row.length) endRow();
  return rows;
}

export function isBlankRow(row: string[]): boolean {
  return row.every((c) => !c.trim());
}

/** Cells starting with these characters are interpreted as formulas by spreadsheet software. */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/**
 * Escape one CSV cell. String cells that start with = + - @ (or tab / CR) are prefixed with a single
 * quote so spreadsheet software never evaluates them (CSV/formula injection, OWASP). Numbers are
 * written as-is. null/undefined become an empty cell — "not available", which is never the same as 0.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text: string;
  if (value instanceof Date) text = Number.isNaN(value.getTime()) ? "" : value.toISOString();
  else if (typeof value === "number") text = Number.isFinite(value) ? String(value) : "";
  else if (typeof value === "boolean") text = value ? "true" : "false";
  else if (typeof value === "string") text = FORMULA_TRIGGER.test(value) ? `'${value}` : value;
  else text = JSON.stringify(value) ?? "";
  if (typeof value !== "string" && typeof value !== "number" && FORMULA_TRIGGER.test(text)) text = `'${text}`;
  if (/[",;\r\n]/.test(text) || /^\s|\s$/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Serialize rows as CSV (CRLF line endings, UTF-8 BOM so Excel reads non-Latin names correctly). */
export function toCsv(rows: unknown[][], opts: { bom?: boolean } = {}): string {
  const body = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return `${opts.bom === false ? "" : "\uFEFF"}${body}\r\n`;
}

export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface HeaderMapping<F extends string> {
  /** Field mapped for each column index (null = unmapped). */
  columns: Array<F | null>;
  mapped: Array<{ column: string; field: F }>;
  /** Original header text of columns that were not imported (including duplicates). */
  unmapped: string[];
}

/**
 * Flexible header mapping: exact synonym match first, then "header starts with a synonym"
 * (e.g. "Impressions (organic)"). Each field is mapped at most once; later duplicates are reported
 * as unmapped. `allowRepeat` fields (used to split side-by-side tables) may map several columns.
 */
export function mapHeaders<F extends string>(
  headers: string[],
  synonyms: Record<F, readonly string[]>,
  opts: { allowRepeat?: NoInfer<F>[] } = {},
): HeaderMapping<F> {
  const normalized = headers.map(normalizeHeader);
  const columns: Array<F | null> = headers.map(() => null);
  const used = new Set<F>();
  const fields = Object.keys(synonyms) as F[];
  const canUse = (f: F) => !used.has(f) || (opts.allowRepeat ?? []).includes(f);

  // Pass 1: exact synonym match.
  normalized.forEach((h, i) => {
    if (!h) return;
    const field = fields.find((f) => canUse(f) && synonyms[f].some((s) => normalizeHeader(s) === h));
    if (field) {
      columns[i] = field;
      used.add(field);
    }
  });
  // Pass 2: prefix match ("impressions organic" -> impressions), longest synonym wins.
  normalized.forEach((h, i) => {
    if (!h || columns[i]) return;
    let best: { field: F; length: number } | null = null;
    for (const f of fields) {
      if (!canUse(f)) continue;
      for (const s of synonyms[f]) {
        const syn = normalizeHeader(s);
        if (syn && h.startsWith(`${syn} `) && (!best || syn.length > best.length)) best = { field: f, length: syn.length };
      }
    }
    if (best) {
      columns[i] = best.field;
      used.add(best.field);
    }
  });
  return {
    columns,
    mapped: columns.flatMap((f, i) => (f ? [{ column: headers[i], field: f }] : [])),
    unmapped: headers.filter((h, i) => !columns[i] && h.trim()),
  };
}

/**
 * Find the header row: LinkedIn exports start with notes/preamble lines. Returns the first record
 * (within the first 15) that maps at least `minFields` known fields.
 */
export function findHeaderRow<F extends string>(
  rows: string[][],
  synonyms: Record<F, readonly string[]>,
  opts: { minFields?: number; allowRepeat?: NoInfer<F>[] } = {},
): { index: number; mapping: HeaderMapping<F> } | null {
  const min = opts.minFields ?? 2;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    if (isBlankRow(rows[i])) continue;
    const mapping = mapHeaders(rows[i], synonyms, { allowRepeat: opts.allowRepeat });
    if (new Set(mapping.mapped.map((m) => m.field)).size >= min) return { index: i, mapping };
  }
  return null;
}

// =====================================================================
// Value parsing
// =====================================================================

export interface Parsed<T> {
  value: T | null;
  error?: string;
}

const UNAVAILABLE_TOKENS = /^(-|—|–|n\/?a|na|null|none|not available|unavailable|unknown|\?)$/i;

/** A metric cell: blank / "-" / "N/A" -> null (not available). Whole, non-negative numbers only. */
export function parseMetricNumber(raw: string | number | null | undefined): Parsed<number> {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw >= 0 ? { value: raw } : { value: null, error: `${raw} is not a whole, non-negative number` };
  }
  const original = raw.trim();
  if (!original || UNAVAILABLE_TOKENS.test(original)) return { value: null };
  if (/^\d+(?:[.,]\d+)?\s*[kmb]$/i.test(original)) {
    return { value: null, error: `"${original}" is abbreviated. Enter the exact number shown in your analytics.` };
  }
  let s = original.replace(/[\s'\u00A0\u202F]/g, "");
  if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+$/.test(s)) return { value: null, error: `"${original}" is not a whole, non-negative number` };
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > 2_000_000_000) return { value: null, error: `"${original}" is out of range` };
  return { value: n };
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function utcDate(y: number, m: number, d: number, hh = 12, mm = 0): Date | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
  const date = new Date(Date.UTC(y, m - 1, d, hh, mm));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

/**
 * Dates from exports: ISO (2026-11-19[THH:mm]), numeric (11/19/2026, 19.11.2026 — order from the
 * value when unambiguous, otherwise `order`), or "Nov 19, 2026" / "19 Nov 2026". Date-only values
 * are stored at 12:00 UTC so they display as the same calendar day in every timezone.
 */
export function parseFlexibleDate(raw: string | null | undefined, order: "MDY" | "DMY" = "MDY"): Parsed<Date> {
  const s = raw?.trim() ?? "";
  if (!s || UNAVAILABLE_TOKENS.test(s)) return { value: null };
  const bad = { value: null, error: `"${s}" is not a recognised date` };

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (m) {
    if (m[4] && m[6]) {
      const d = new Date(s.replace(" ", "T"));
      return Number.isNaN(d.getTime()) ? bad : { value: d };
    }
    const d = utcDate(Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : 12, m[5] ? Number(m[5]) : 0);
    return d ? { value: d } : bad;
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?)?$/i.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    let hh = m[4] ? Number(m[4]) : 12;
    if (m[6]) hh = (hh % 12) + (m[6].toLowerCase() === "pm" ? 12 : 0);
    const mm = m[5] ? Number(m[5]) : 0;
    const useDmy = a > 12 ? true : b > 12 ? false : order === "DMY";
    const d = useDmy ? utcDate(year, b, a, hh, mm) : utcDate(year, a, b, hh, mm);
    return d ? { value: d } : bad;
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
    const d = month ? utcDate(Number(m[3]), month, Number(m[2])) : null;
    return d ? { value: d } : bad;
  }
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS[m[2].slice(0, 3).toLowerCase()];
    const d = month ? utcDate(Number(m[3]), month, Number(m[1])) : null;
    return d ? { value: d } : bad;
  }
  return bad;
}

const FORMAT_SYNONYMS: Array<[RegExp, PostFormat]> = [
  [/^(text|article|post|text only)$/i, "TEXT"],
  [/^(image|images|photo|picture|multi ?image)$/i, "IMAGE"],
  [/^(video|native video|live)$/i, "VIDEO"],
  [/^(document|carousel|pdf|doc)$/i, "DOCUMENT"],
];

export function parsePostFormat(raw: string | null | undefined): PostFormat | null {
  const s = raw?.trim() ?? "";
  if (!s) return null;
  return FORMAT_SYNONYMS.find(([re]) => re.test(s))?.[1] ?? null;
}

/** Canonical LinkedIn post URL: https, no query/hash/trailing slash. */
export function normalizePostUrl(raw: string | null | undefined): Parsed<string> {
  const s = raw?.trim() ?? "";
  if (!s) return { value: null };
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return { value: null, error: "Post URL must be on linkedin.com" };
    return { value: `https://www.linkedin.com${decodeURIComponent(u.pathname).replace(/\/+$/, "")}` };
  } catch {
    return { value: null, error: `"${s.slice(0, 80)}" is not a valid URL` };
  }
}

/** urn:li:activity:123 / urn:li:share:123 / urn:li:ugcPost:123 found in a URL, if any. */
export function extractPostUrn(url: string | null | undefined): string | null {
  const m = /urn:li:(activity|share|ugcPost):(\d+)/i.exec(url ?? "") ?? /-(activity|share|ugcPost)-(\d{10,})/i.exec(url ?? "");
  return m ? `urn:li:${m[1].toLowerCase() === "ugcpost" ? "ugcPost" : m[1].toLowerCase()}:${m[2]}` : null;
}

// =====================================================================
// Metric snapshots (manual entry)
// =====================================================================

export const METRIC_FIELDS = ["impressions", "membersReached", "reactions", "comments", "reposts", "saves", "sends", "followerCount"] as const;
export type MetricField = (typeof METRIC_FIELDS)[number];
export type MetricValues = Record<MetricField, number | null>;

export const METRIC_LABELS: Record<MetricField, string> = {
  impressions: "Impressions",
  membersReached: "Members reached",
  reactions: "Reactions",
  comments: "Comments",
  reposts: "Reposts",
  saves: "Saves",
  sends: "Sends",
  followerCount: "Followers (at the time)",
};

export function emptyMetrics(): MetricValues {
  return { impressions: null, membersReached: null, reactions: null, comments: null, reposts: null, saves: null, sends: null, followerCount: null };
}

export function hasAnyMetric(values: Partial<MetricValues>): boolean {
  return METRIC_FIELDS.some((f) => values[f] !== null && values[f] !== undefined);
}

export type MetricTarget = { kind: "post"; id: string } | { kind: "imported"; id: string };

export interface RecordMetricsInput {
  target: MetricTarget;
  values: Partial<MetricValues>;
  capturedAt?: Date | null;
  notes?: string | null;
  source?: MetricSource;
}

function sanitizeValues(values: Partial<MetricValues>): MetricValues {
  const out = emptyMetrics();
  for (const f of METRIC_FIELDS) {
    const v = values[f];
    if (v === null || v === undefined) continue;
    if (!Number.isSafeInteger(v) || v < 0 || v > 2_000_000_000) {
      throw new AppError("VALIDATION", `${METRIC_LABELS[f]} must be a whole, non-negative number (leave it blank if unknown).`);
    }
    out[f] = v;
  }
  return out;
}

async function resolveTarget(userId: string, target: MetricTarget) {
  if (target.kind === "post") {
    const post = await db.post.findFirst({
      where: { id: target.id, userId, deletedAt: null },
      select: { id: true, status: true, publishedAt: true },
    });
    if (!post) throw notFound("Post");
    if (post.status !== "PUBLISHED" && !post.publishedAt) {
      throw new AppError("CONFLICT", "Metrics can only be recorded for published posts.");
    }
    return { postId: post.id, importedPostId: null };
  }
  const imported = await db.importedPost.findFirst({ where: { id: target.id, userId, deletedAt: null }, select: { id: true } });
  if (!imported) throw notFound("Imported post");
  return { postId: null, importedPostId: imported.id };
}

/** Manual metrics entry: one PostMetricSnapshot per submission. Blank fields stay null. */
export async function recordMetricSnapshot(userId: string, input: RecordMetricsInput) {
  const values = sanitizeValues(input.values);
  if (!hasAnyMetric(values)) {
    throw new AppError("VALIDATION", "Enter at least one metric. Leave the ones you don't know blank — they are stored as not available.");
  }
  const capturedAt = input.capturedAt ?? new Date();
  if (capturedAt.getTime() > Date.now() + 86_400_000) throw new AppError("VALIDATION", "The capture date cannot be in the future.");
  const ref = await resolveTarget(userId, input.target);
  const snapshot = await db.postMetricSnapshot.create({
    data: {
      userId,
      ...ref,
      source: input.source ?? "MANUAL",
      capturedAt,
      ...values,
      notes: input.notes?.trim().slice(0, 1000) || null,
    },
  });
  await audit({
    userId,
    action: "metrics.recorded",
    entityType: "PostMetricSnapshot",
    entityId: snapshot.id,
    metadata: { target: input.target.kind, source: snapshot.source, fields: METRIC_FIELDS.filter((f) => values[f] !== null) },
  });
  return snapshot;
}

export async function deleteMetricSnapshot(userId: string, snapshotId: string) {
  const snapshot = await db.postMetricSnapshot.findFirst({ where: { id: snapshotId, userId }, select: { id: true } });
  if (!snapshot) throw notFound("Metric snapshot");
  await db.postMetricSnapshot.delete({ where: { id: snapshot.id } });
  await audit({ userId, action: "metrics.deleted", entityType: "PostMetricSnapshot", entityId: snapshot.id });
}

// =====================================================================
// Imported posts (historical posts not published through the app)
// =====================================================================

export interface ImportedPostInput {
  text: string;
  externalUrl?: string | null;
  publishedAt?: Date | null;
  format?: PostFormat | null;
  theme?: string | null;
  hookFormulaId?: number | null;
}

function validateImportedPost(input: ImportedPostInput) {
  const url = normalizePostUrl(input.externalUrl);
  if (url.error) throw new AppError("VALIDATION", url.error);
  const text = input.text.replace(/\r\n?/g, "\n").trim();
  if (text.length > 10_000) throw new AppError("VALIDATION", "Post text is limited to 10,000 characters.");
  if (!text && !url.value) throw new AppError("VALIDATION", "Add the post text or its LinkedIn URL.");
  if (input.hookFormulaId !== null && input.hookFormulaId !== undefined && (!Number.isInteger(input.hookFormulaId) || input.hookFormulaId < 1 || input.hookFormulaId > 50)) {
    throw new AppError("VALIDATION", "Unknown hook formula.");
  }
  return {
    text,
    externalUrl: url.value,
    publishedAt: input.publishedAt ?? null,
    format: input.format ?? null,
    theme: input.theme?.trim().slice(0, 120) || null,
    hookFormulaId: input.hookFormulaId ?? null,
  };
}

export async function createImportedPost(userId: string, input: ImportedPostInput, opts: { source?: MetricSource } = {}) {
  const data = validateImportedPost(input);
  if (data.externalUrl) {
    const existing = await db.importedPost.findFirst({ where: { userId, externalUrl: data.externalUrl, deletedAt: null }, select: { id: true } });
    if (existing) throw new AppError("CONFLICT", "This post URL is already in your imported posts. Add metrics to it instead.");
  }
  const post = await db.importedPost.create({ data: { userId, ...data, source: opts.source ?? "MANUAL" } });
  await audit({ userId, action: "imported_post.created", entityType: "ImportedPost", entityId: post.id, metadata: { source: post.source } });
  return post;
}

export async function updateImportedPost(userId: string, id: string, input: ImportedPostInput) {
  const existing = await db.importedPost.findFirst({ where: { id, userId, deletedAt: null }, select: { id: true } });
  if (!existing) throw notFound("Imported post");
  const data = validateImportedPost(input);
  if (data.externalUrl) {
    const clash = await db.importedPost.findFirst({ where: { userId, externalUrl: data.externalUrl, deletedAt: null, NOT: { id } }, select: { id: true } });
    if (clash) throw new AppError("CONFLICT", "Another imported post already uses this URL.");
  }
  const post = await db.importedPost.update({ where: { id }, data });
  await audit({ userId, action: "imported_post.updated", entityType: "ImportedPost", entityId: id });
  return post;
}

export async function deleteImportedPost(userId: string, id: string) {
  const existing = await db.importedPost.findFirst({ where: { id, userId, deletedAt: null }, select: { id: true } });
  if (!existing) throw notFound("Imported post");
  await db.importedPost.update({ where: { id }, data: { deletedAt: new Date() } });
  await audit({ userId, action: "imported_post.deleted", entityType: "ImportedPost", entityId: id });
}

const latestSnapshot = { orderBy: { capturedAt: "desc" as const }, take: 1 };

/** Posts that can receive metrics: published app posts and imported posts, each with its latest snapshot. */
export async function listMetricTargets(userId: string) {
  const [posts, imported] = await Promise.all([
    db.post.findMany({
      where: { userId, deletedAt: null, OR: [{ status: "PUBLISHED" }, { publishedAt: { not: null } }] },
      orderBy: { publishedAt: "desc" },
      take: 300,
      select: {
        id: true,
        title: true,
        publishedAt: true,
        linkedinPostUrl: true,
        format: true,
        category: true,
        currentVersion: { select: { content: true } },
        metricSnapshots: latestSnapshot,
        _count: { select: { metricSnapshots: true } },
      },
    }),
    db.importedPost.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 500,
      include: { metrics: latestSnapshot, _count: { select: { metrics: true } } },
    }),
  ]);
  return {
    posts: posts.map((p) => ({
      kind: "post" as const,
      id: p.id,
      label: p.title,
      text: p.currentVersion?.content ?? "",
      url: p.linkedinPostUrl,
      publishedAt: p.publishedAt,
      format: p.format as string,
      theme: p.category as string,
      hookFormulaId: null as number | null,
      latest: p.metricSnapshots[0] ?? null,
      snapshotCount: p._count.metricSnapshots,
      source: "APP" as const,
    })),
    imported: imported.map((p) => ({
      kind: "imported" as const,
      id: p.id,
      label: firstLine(p.text) || p.externalUrl || "Imported post",
      text: p.text,
      url: p.externalUrl,
      publishedAt: p.publishedAt,
      format: (p.format as string | null) ?? null,
      theme: p.theme,
      hookFormulaId: p.hookFormulaId,
      latest: p.metrics[0] ?? null,
      snapshotCount: p._count.metrics,
      source: p.source,
    })),
  };
}

export function firstLine(text: string, max = 90): string {
  const line = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

// =====================================================================
// LinkedIn post analytics export (CSV)
// =====================================================================

export const POST_ANALYTICS_SYNONYMS = {
  url: ["post url", "url", "post link", "link", "permalink", "post permalink", "post urn link"],
  publishedAt: [
    "post publish date",
    "publish date",
    "published",
    "published date",
    "published at",
    "date published",
    "post date",
    "posted",
    "posted on",
    "posted date",
    "created date",
    "date",
  ],
  text: ["post text", "text", "content", "post content", "post title", "title", "commentary", "post commentary"],
  impressions: ["impressions", "views", "post impressions", "total impressions"],
  membersReached: ["members reached", "unique impressions", "reach", "unique views", "unique viewers", "members"],
  reactions: ["reactions", "likes", "total reactions"],
  comments: ["comments", "total comments"],
  reposts: ["reposts", "shares", "reshares", "total reposts", "total shares"],
  saves: ["saves", "total saves"],
  sends: ["sends", "sends on linkedin", "total sends"],
  followerCount: ["followers", "follower count", "followers count", "total followers", "followers at time of posting"],
  format: ["post type", "content type", "format", "media type", "type"],
  theme: ["theme", "topic", "pillar", "content pillar", "category"],
  hookFormulaId: ["hook formula", "hook formula id", "hook id", "hook"],
} as const;

export type PostAnalyticsField = keyof typeof POST_ANALYTICS_SYNONYMS;

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;

export interface RowIssue {
  row: number;
  message: string;
}

export interface AnalyticsCsvRow {
  /** Spreadsheet row number of the first record that contributed to this post. */
  row: number;
  url: string | null;
  urn: string | null;
  publishedAt: Date | null;
  text: string;
  format: PostFormat | null;
  theme: string | null;
  hookFormulaId: number | null;
  metrics: MetricValues;
}

export interface AnalyticsCsvPreview {
  totalRows: number;
  rows: AnalyticsCsvRow[];
  errors: RowIssue[];
  warnings: string[];
  mappedColumns: Array<{ column: string; field: PostAnalyticsField }>;
  unmappedColumns: string[];
}

/**
 * Pure parsing step (no database): flexible header mapping, per-row validation, and the LinkedIn
 * "TOP POSTS" layout where two tables sit side by side (each starting with its own Post URL column)
 * — those are merged by URL so metrics are never attributed to the wrong post.
 */
export function parsePostAnalyticsCsv(csvText: string, opts: { dateOrder?: "MDY" | "DMY" } = {}): AnalyticsCsvPreview {
  if (csvText.length > MAX_IMPORT_BYTES) throw new AppError("VALIDATION", "The file is larger than 2 MB. Split it and import the parts.");
  const records = parseCsv(csvText);
  const header = findHeaderRow(records, POST_ANALYTICS_SYNONYMS, { allowRepeat: ["url", "publishedAt"] });
  if (!header) {
    throw new AppError(
      "VALIDATION",
      "Could not find a header row. The file needs a Post URL (or post text) column and at least one metric column such as Impressions or Reactions.",
    );
  }
  const { columns } = header.mapping;
  const fieldsPresent = new Set(columns.filter(Boolean));
  if (!fieldsPresent.has("url") && !fieldsPresent.has("text")) {
    throw new AppError("VALIDATION", "The file needs a Post URL or post text column to know which post each row belongs to.");
  }
  if (!METRIC_FIELDS.some((f) => fieldsPresent.has(f))) {
    throw new AppError("VALIDATION", "No metric columns were recognised (impressions, members reached, reactions, comments, reposts, saves, sends, followers).");
  }

  // Split side-by-side tables at each additional URL column.
  const urlColumns = columns.flatMap((f, i) => (f === "url" ? [i] : []));
  const segments: Array<[number, number]> =
    urlColumns.length > 1
      ? urlColumns.map((start, k) => [k === 0 ? 0 : start, k + 1 < urlColumns.length ? urlColumns[k + 1] - 1 : columns.length - 1])
      : [[0, columns.length - 1]];
  const warnings: string[] = [];
  if (segments.length > 1) {
    warnings.push(`Found ${segments.length} side-by-side tables (one per Post URL column); their rows were merged by post URL.`);
  }

  const dataRecords = records.slice(header.index + 1);
  if (dataRecords.filter((r) => !isBlankRow(r)).length > MAX_IMPORT_ROWS * segments.length) {
    throw new AppError("VALIDATION", `Too many rows (limit ${MAX_IMPORT_ROWS.toLocaleString()} posts per import).`);
  }

  const errors: RowIssue[] = [];
  const byKey = new Map<string, AnalyticsCsvRow>();
  const order: string[] = [];

  dataRecords.forEach((record, offset) => {
    const rowNumber = header.index + 2 + offset;
    for (const [start, end] of segments) {
      const cells = record.slice(start, end + 1);
      if (cells.every((c) => !c?.trim())) continue;
      const get = (field: PostAnalyticsField) => {
        for (let i = start; i <= end; i++) if (columns[i] === field) return record[i] ?? "";
        return "";
      };
      const rowErrors: string[] = [];
      const url = normalizePostUrl(get("url"));
      if (url.error) rowErrors.push(url.error);
      const text = get("text").replace(/\r\n?/g, "\n").trim().slice(0, 10_000);
      if (!url.value && !text) {
        // A trailing "Total"/notes row, or a row without an identifier.
        rowErrors.push("Missing post URL and post text");
      }
      const published = parseFlexibleDate(get("publishedAt"), opts.dateOrder);
      if (published.error) rowErrors.push(`Publish date: ${published.error}`);
      const metrics = emptyMetrics();
      for (const f of METRIC_FIELDS) {
        const parsed = parseMetricNumber(get(f));
        if (parsed.error) rowErrors.push(`${METRIC_LABELS[f]}: ${parsed.error}`);
        metrics[f] = parsed.value;
      }
      const rawHook = get("hookFormulaId").replace(/^#/, "").trim();
      let hookFormulaId: number | null = null;
      if (rawHook) {
        const n = Number(rawHook.split(/\s/)[0]);
        if (Number.isInteger(n) && n >= 1 && n <= 50) hookFormulaId = n;
        else rowErrors.push(`Hook formula: "${rawHook}" is not a formula number`);
      }
      if (rowErrors.length) {
        errors.push({ row: rowNumber, message: rowErrors.join("; ") });
        continue;
      }
      const key = url.value ?? `text:${text}`;
      const existing = byKey.get(key);
      const candidate: AnalyticsCsvRow = {
        row: rowNumber,
        url: url.value,
        urn: extractPostUrn(url.value),
        publishedAt: published.value,
        text,
        format: parsePostFormat(get("format")),
        theme: get("theme").trim().slice(0, 120) || null,
        hookFormulaId,
        metrics,
      };
      if (!existing) {
        byKey.set(key, candidate);
        order.push(key);
        continue;
      }
      // Same post again (second table or a repeated row): fill gaps, never overwrite a value.
      for (const f of METRIC_FIELDS) {
        const incoming = candidate.metrics[f];
        if (incoming === null) continue;
        if (existing.metrics[f] === null) existing.metrics[f] = incoming;
        else if (existing.metrics[f] !== incoming) {
          warnings.push(`Row ${rowNumber}: ${METRIC_LABELS[f]} for ${url.value ?? "this post"} differs from row ${existing.row} (${existing.metrics[f]} vs ${incoming}); kept the first value.`);
        }
      }
      existing.publishedAt ??= candidate.publishedAt;
      existing.text ||= candidate.text;
      existing.format ??= candidate.format;
      existing.theme ??= candidate.theme;
      existing.hookFormulaId ??= candidate.hookFormulaId;
    }
  });

  return {
    totalRows: dataRecords.filter((r) => !isBlankRow(r)).length,
    rows: order.map((k) => byKey.get(k)!),
    errors,
    warnings: warnings.slice(0, 50),
    mappedColumns: header.mapping.mapped,
    unmappedColumns: header.mapping.unmapped,
  };
}

export interface AnalyticsImportResult extends Omit<AnalyticsCsvPreview, "rows"> {
  postsInFile: number;
  createdImportedPosts: number;
  updatedImportedPosts: number;
  matchedAppPosts: number;
  snapshotsCreated: number;
  postsWithoutMetrics: number;
}

/**
 * Import the owner's LinkedIn post analytics export. Each post becomes (or reuses) an ImportedPost —
 * or attaches to the app's own published Post when the URL/URN matches — and gets one
 * PostMetricSnapshot (source CSV_IMPORT) holding only the values present in the file.
 */
export async function importPostAnalyticsCsv(
  userId: string,
  csvText: string,
  opts: { dateOrder?: "MDY" | "DMY"; capturedAt?: Date | null; fileName?: string | null } = {},
): Promise<AnalyticsImportResult> {
  const preview = parsePostAnalyticsCsv(csvText, { dateOrder: opts.dateOrder });
  const capturedAt = opts.capturedAt ?? new Date();
  const urls = preview.rows.map((r) => r.url).filter((u): u is string => Boolean(u));
  const urns = preview.rows.map((r) => r.urn).filter((u): u is string => Boolean(u));
  const [importedByUrl, appPosts] = await Promise.all([
    urls.length
      ? db.importedPost.findMany({ where: { userId, deletedAt: null, externalUrl: { in: urls } }, select: { id: true, externalUrl: true, text: true, publishedAt: true } })
      : Promise.resolve([]),
    urls.length || urns.length
      ? db.post.findMany({
          where: {
            userId,
            deletedAt: null,
            OR: [...(urls.length ? [{ linkedinPostUrl: { in: urls } }] : []), ...(urns.length ? [{ linkedinPostUrn: { in: urns } }] : [])],
          },
          select: { id: true, linkedinPostUrl: true, linkedinPostUrn: true },
        })
      : Promise.resolve([]),
  ]);
  const importedMap = new Map(importedByUrl.map((p) => [p.externalUrl!, p]));
  const appByUrl = new Map(appPosts.filter((p) => p.linkedinPostUrl).map((p) => [normalizePostUrl(p.linkedinPostUrl).value ?? p.linkedinPostUrl!, p]));
  const appByUrn = new Map(appPosts.filter((p) => p.linkedinPostUrn).map((p) => [p.linkedinPostUrn!, p]));
  const textKeys = preview.rows.filter((r) => !r.url && r.text).map((r) => r.text);
  const importedByText = textKeys.length
    ? new Map(
        (await db.importedPost.findMany({ where: { userId, deletedAt: null, externalUrl: null, text: { in: textKeys } }, select: { id: true, text: true, publishedAt: true } })).map((p) => [
          p.text,
          p,
        ]),
      )
    : new Map<string, { id: string; text: string; publishedAt: Date | null }>();

  const result: AnalyticsImportResult = {
    totalRows: preview.totalRows,
    errors: [...preview.errors],
    warnings: [...preview.warnings],
    mappedColumns: preview.mappedColumns,
    unmappedColumns: preview.unmappedColumns,
    postsInFile: preview.rows.length,
    createdImportedPosts: 0,
    updatedImportedPosts: 0,
    matchedAppPosts: 0,
    snapshotsCreated: 0,
    postsWithoutMetrics: 0,
  };
  const note = `CSV import${opts.fileName ? ` (${opts.fileName.slice(0, 120)})` : ""}`;

  for (const row of preview.rows) {
    try {
      const withMetrics = hasAnyMetric(row.metrics);
      const appPost = (row.url && appByUrl.get(row.url)) || (row.urn && appByUrn.get(row.urn)) || null;
      if (appPost) {
        result.matchedAppPosts += 1;
        if (withMetrics) {
          await db.postMetricSnapshot.create({ data: { userId, postId: appPost.id, source: "CSV_IMPORT", capturedAt, ...row.metrics, notes: note } });
          result.snapshotsCreated += 1;
        } else result.postsWithoutMetrics += 1;
        continue;
      }
      let importedId: string;
      const existing = row.url ? importedMap.get(row.url) : importedByText.get(row.text);
      if (existing) {
        importedId = existing.id;
        const patch: Prisma.ImportedPostUpdateInput = {};
        if (!existing.publishedAt && row.publishedAt) patch.publishedAt = row.publishedAt;
        if (!existing.text && row.text) patch.text = row.text;
        if (Object.keys(patch).length) await db.importedPost.update({ where: { id: existing.id }, data: patch });
        result.updatedImportedPosts += 1;
      } else {
        const created = await db.importedPost.create({
          data: {
            userId,
            externalUrl: row.url,
            publishedAt: row.publishedAt,
            text: row.text,
            format: row.format,
            theme: row.theme,
            hookFormulaId: row.hookFormulaId,
            source: "CSV_IMPORT",
          },
          select: { id: true, text: true, publishedAt: true },
        });
        importedId = created.id;
        if (row.url) importedMap.set(row.url, { ...created, externalUrl: row.url });
        else importedByText.set(row.text, created);
        result.createdImportedPosts += 1;
      }
      if (withMetrics) {
        await db.postMetricSnapshot.create({ data: { userId, importedPostId: importedId, source: "CSV_IMPORT", capturedAt, ...row.metrics, notes: note } });
        result.snapshotsCreated += 1;
      } else result.postsWithoutMetrics += 1;
    } catch (error) {
      logger.warn("metrics.import_row_failed", { row: row.row, code: (error as { code?: string }).code ?? "unknown" });
      result.errors.push({ row: row.row, message: "Could not be saved. Check the values and try again." });
    }
  }

  await audit({
    userId,
    action: "metrics.csv_imported",
    entityType: "ImportedPost",
    metadata: {
      postsInFile: result.postsInFile,
      created: result.createdImportedPosts,
      updated: result.updatedImportedPosts,
      matchedAppPosts: result.matchedAppPosts,
      snapshots: result.snapshotsCreated,
      errors: result.errors.length,
      unmappedColumns: result.unmappedColumns.slice(0, 20),
    },
  });
  result.errors.sort((a, b) => a.row - b.row);
  return result;
}
