import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { LeadSource, LeadStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { findHeaderRow, isBlankRow, MAX_IMPORT_BYTES, parseCsv, parseFlexibleDate, toCsv } from "@/services/metrics-import";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Leads & CRM service (Module 17). Owned by the CRM module; other modules (reply triage, inbox
 * triage, engagement monitor) create leads ONLY through `createLead` so the IMPORT_LEAD policy and
 * duplicate handling apply everywhere.
 *
 * Product rules: no mass invitations, no mass or automated messaging. This service stores and
 * organizes leads; every outreach step is something the owner does by hand.
 */

export interface LeadInput {
  fullName: string;
  linkedinUrl?: string | null;
  company?: string | null;
  jobTitle?: string | null;
  industry?: string | null;
  location?: string | null;
  source?: LeadSource;
  notes?: string | null;
  status?: LeadStatus;
  followUpAt?: Date | null;
  /** Optional; defaults to null (no interaction recorded yet). */
  lastInteractionAt?: Date | null;
  tagNames?: string[];
}

export function normalizeLinkedInUrl(url: string | null | undefined): string | null {
  if (!url?.trim()) return null;
  try {
    const u = new URL(url.trim().startsWith("http") ? url.trim() : `https://${url.trim()}`);
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) throw new AppError("VALIDATION", "LinkedIn profile URL must be on linkedin.com.");
    return `https://www.linkedin.com${u.pathname.replace(/\/+$/, "")}`;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("VALIDATION", "Invalid LinkedIn profile URL.");
  }
}

/**
 * Create (or return the existing) lead. `automated` = created from a triage result without a click,
 * which requires IMPORT_LEAD = AUTOMATIC.
 */
export async function createLead(userId: string, input: LeadInput, opts: { automated?: boolean } = {}) {
  await assertPolicyAllows(userId, "IMPORT_LEAD", { automated: Boolean(opts.automated) });
  const fullName = input.fullName.trim();
  if (!fullName) throw new AppError("VALIDATION", "Lead name is required.");
  const linkedinUrl = normalizeLinkedInUrl(input.linkedinUrl);
  if (linkedinUrl) {
    const existing = await db.lead.findFirst({ where: { userId, linkedinUrl } });
    if (existing) {
      if (existing.deletedAt) {
        return db.lead.update({ where: { id: existing.id }, data: { deletedAt: null } });
      }
      return existing;
    }
  }
  const tags = (input.tagNames ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 20);
  const lead = await db.lead.create({
    data: {
      userId,
      fullName: fullName.slice(0, 200),
      linkedinUrl,
      company: input.company ?? null,
      jobTitle: input.jobTitle ?? null,
      industry: input.industry ?? null,
      location: input.location ?? null,
      source: input.source ?? "MANUAL",
      notes: input.notes ?? null,
      status: input.status ?? "NEW",
      followUpAt: input.followUpAt ?? null,
      lastInteractionAt: input.lastInteractionAt ?? null,
      tags: tags.length
        ? {
            connectOrCreate: tags.map((name) => ({
              where: { userId_name: { userId, name } },
              create: { userId, name },
            })),
          }
        : undefined,
    },
  });
  await audit({ userId, actorType: opts.automated ? "WORKFLOW" : "USER", action: "lead.created", entityType: "Lead", entityId: lead.id, metadata: { source: lead.source } });
  return lead;
}

// =====================================================================
// Constants & validation
// =====================================================================

export const LEAD_STATUSES: LeadStatus[] = ["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "INTERESTED", "CONVERTED", "NOT_INTERESTED"];
export const LEAD_SOURCES: LeadSource[] = ["MANUAL", "CSV_IMPORT", "REPLY_TRIAGE", "INBOX_TRIAGE", "ENGAGEMENT_MONITOR", "CONTENT_PLAN", "OTHER"];
export const TAG_COLORS = ["slate", "red", "orange", "amber", "green", "emerald", "teal", "sky", "blue", "indigo", "violet", "pink"] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const LEAD_LIMITS = { name: 200, field: 200, short: 120, notes: 10_000, tagName: 40, tagsPerLead: 20 } as const;

function clean(value: string | null | undefined, max: number, label: string): string | null {
  const text = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!text) return null;
  if (text.length > max) throw new AppError("VALIDATION", `${label} is limited to ${max} characters.`);
  return text;
}

function cleanNotes(value: string | null | undefined): string | null {
  const text = value?.replace(/\r\n?/g, "\n").trim() ?? "";
  if (!text) return null;
  if (text.length > LEAD_LIMITS.notes) throw new AppError("VALIDATION", `Notes are limited to ${LEAD_LIMITS.notes.toLocaleString()} characters.`);
  return text;
}

export function normalizeTagName(name: string): string {
  return name.replace(/\s+/g, " ").trim().replace(/^#/, "").slice(0, LEAD_LIMITS.tagName);
}

export function parseTagList(raw: string | string[] | null | undefined): string[] {
  const parts = Array.isArray(raw) ? raw : (raw ?? "").split(/[;,|]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const name = normalizeTagName(p);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out.slice(0, LEAD_LIMITS.tagsPerLead);
}

export function parseLeadStatus(raw: string | null | undefined): LeadStatus | null {
  const key = (raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return (LEAD_STATUSES as string[]).includes(key) ? (key as LeadStatus) : null;
}

export function parseLeadSource(raw: string | null | undefined): LeadSource | null {
  const key = (raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return (LEAD_SOURCES as string[]).includes(key) ? (key as LeadSource) : null;
}

/** Map tag names to existing tags case-insensitively (creating missing ones). */
async function resolveTagIds(userId: string, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  const existing = await db.leadTag.findMany({ where: { userId }, select: { id: true, name: true } });
  const byLower = new Map(existing.map((t) => [t.name.toLowerCase(), t.id]));
  const ids: string[] = [];
  for (const name of names) {
    const found = byLower.get(name.toLowerCase());
    if (found) {
      ids.push(found);
      continue;
    }
    const tag = await db.leadTag.upsert({ where: { userId_name: { userId, name } }, create: { userId, name }, update: {}, select: { id: true } });
    byLower.set(name.toLowerCase(), tag.id);
    ids.push(tag.id);
  }
  return ids;
}

/** Use the stored spelling of existing tags so "prospect" and "Prospect" never become two tags. */
async function canonicalTagNames(userId: string, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  const existing = await db.leadTag.findMany({ where: { userId }, select: { name: true } });
  const byLower = new Map(existing.map((t) => [t.name.toLowerCase(), t.name]));
  return names.map((n) => byLower.get(n.toLowerCase()) ?? n);
}

// =====================================================================
// Queries
// =====================================================================

export type FollowUpFilter = "due" | "upcoming" | "none";

export interface LeadFilters {
  search?: string;
  status?: LeadStatus | "ALL";
  tag?: string | "ALL";
  source?: LeadSource | "ALL";
  followUp?: FollowUpFilter | "ALL";
  take?: number;
}

export function endOfTodayUtc(now = new Date()): Date {
  const d = new Date(now);
  d.setUTCHours(23, 59, 59, 999);
  return d;
}

export function buildLeadWhere(userId: string, filters: LeadFilters = {}, now = new Date()): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = { userId, deletedAt: null };
  if (filters.status && filters.status !== "ALL") where.status = filters.status;
  if (filters.source && filters.source !== "ALL") where.source = filters.source;
  if (filters.tag && filters.tag !== "ALL") where.tags = { some: { name: filters.tag } };
  const eod = endOfTodayUtc(now);
  if (filters.followUp === "due") where.followUpAt = { lte: eod };
  else if (filters.followUp === "upcoming") where.followUpAt = { gt: eod, lte: new Date(eod.getTime() + 7 * 86_400_000) };
  else if (filters.followUp === "none") where.followUpAt = null;
  const q = filters.search?.trim();
  if (q) {
    const contains = { contains: q, mode: "insensitive" as const };
    where.OR = [{ fullName: contains }, { company: contains }, { jobTitle: contains }, { industry: contains }, { location: contains }, { notes: contains }];
  }
  return where;
}

export async function listLeads(userId: string, filters: LeadFilters = {}) {
  return db.lead.findMany({
    where: buildLeadWhere(userId, filters),
    orderBy: [{ updatedAt: "desc" }],
    take: Math.min(filters.take ?? 1000, 5000),
    include: {
      tags: { select: { id: true, name: true, color: true }, orderBy: { name: "asc" } },
      _count: { select: { replyDrafts: true, messageDrafts: true, conversations: { where: { deletedAt: null } } } },
    },
  });
}

export async function getLead(userId: string, leadId: string) {
  const lead = await db.lead.findFirst({
    where: { id: leadId, userId, deletedAt: null },
    include: {
      tags: { select: { id: true, name: true, color: true }, orderBy: { name: "asc" } },
      replyDrafts: { orderBy: { createdAt: "desc" }, take: 25 },
      messageDrafts: { orderBy: { createdAt: "desc" }, take: 25 },
      conversations: { where: { deletedAt: null }, orderBy: { createdAt: "desc" }, take: 25 },
    },
  });
  if (!lead) throw notFound("Lead");
  return lead;
}

export async function getLeadStats(userId: string) {
  const [byStatus, due, total] = await Promise.all([
    db.lead.groupBy({ by: ["status"], where: { userId, deletedAt: null }, _count: true }),
    db.lead.count({ where: { userId, deletedAt: null, followUpAt: { lte: endOfTodayUtc() } } }),
    db.lead.count({ where: { userId, deletedAt: null } }),
  ]);
  return { total, followUpsDue: due, byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Partial<Record<LeadStatus, number>> };
}

// =====================================================================
// Mutations
// =====================================================================

export interface LeadFormInput {
  fullName: string;
  linkedinUrl?: string | null;
  company?: string | null;
  jobTitle?: string | null;
  industry?: string | null;
  location?: string | null;
  source?: LeadSource;
  notes?: string | null;
  status?: LeadStatus;
  followUpAt?: Date | null;
  lastInteractionAt?: Date | null;
  tagNames?: string[];
}

function validateLeadForm(input: LeadFormInput) {
  const fullName = clean(input.fullName, LEAD_LIMITS.name, "Name");
  if (!fullName) throw new AppError("VALIDATION", "Lead name is required.");
  return {
    fullName,
    linkedinUrl: normalizeLinkedInUrl(input.linkedinUrl),
    company: clean(input.company, LEAD_LIMITS.field, "Company"),
    jobTitle: clean(input.jobTitle, LEAD_LIMITS.field, "Job title"),
    industry: clean(input.industry, LEAD_LIMITS.short, "Industry"),
    location: clean(input.location, LEAD_LIMITS.short, "Location"),
    notes: cleanNotes(input.notes),
    tagNames: parseTagList(input.tagNames ?? []),
  };
}

/**
 * Manual "Add lead": unlike `createLead` (which silently returns an existing lead for other
 * modules), a duplicate LinkedIn URL is reported so the owner can open the existing record.
 */
export async function createLeadManually(userId: string, input: LeadFormInput) {
  const data = validateLeadForm(input);
  if (data.linkedinUrl) {
    const existing = await db.lead.findFirst({ where: { userId, linkedinUrl: data.linkedinUrl }, select: { id: true, fullName: true, deletedAt: true } });
    if (existing && !existing.deletedAt) {
      throw new AppError("CONFLICT", `${existing.fullName} already has this LinkedIn URL in your CRM.`, { leadId: existing.id });
    }
    if (existing?.deletedAt) {
      // Same person was deleted earlier: restore the record and apply what the owner just entered.
      await assertPolicyAllows(userId, "IMPORT_LEAD", { automated: false });
      await db.lead.update({ where: { id: existing.id }, data: { deletedAt: null } });
      await audit({ userId, action: "lead.restored", entityType: "Lead", entityId: existing.id });
      return updateLead(userId, existing.id, input);
    }
  }
  return createLead(userId, {
    ...data,
    source: input.source ?? "MANUAL",
    status: input.status ?? "NEW",
    followUpAt: input.followUpAt ?? null,
    lastInteractionAt: input.lastInteractionAt ?? null,
    tagNames: await canonicalTagNames(userId, data.tagNames),
  });
}

export async function updateLead(userId: string, leadId: string, input: LeadFormInput) {
  const lead = await db.lead.findFirst({ where: { id: leadId, userId, deletedAt: null }, select: { id: true, status: true } });
  if (!lead) throw notFound("Lead");
  const data = validateLeadForm(input);
  if (data.linkedinUrl) {
    const clash = await db.lead.findFirst({ where: { userId, linkedinUrl: data.linkedinUrl, NOT: { id: leadId } }, select: { fullName: true, deletedAt: true } });
    if (clash) {
      throw new AppError(
        "CONFLICT",
        clash.deletedAt
          ? "A deleted lead uses this LinkedIn URL. Add a lead with this URL to restore it instead."
          : `${clash.fullName} already uses this LinkedIn URL.`,
      );
    }
  }
  const tagIds = await resolveTagIds(userId, data.tagNames);
  const updated = await db.lead.update({
    where: { id: leadId },
    data: {
      fullName: data.fullName,
      linkedinUrl: data.linkedinUrl,
      company: data.company,
      jobTitle: data.jobTitle,
      industry: data.industry,
      location: data.location,
      notes: data.notes,
      ...(input.source ? { source: input.source } : {}),
      ...(input.status ? { status: input.status } : {}),
      followUpAt: input.followUpAt ?? null,
      lastInteractionAt: input.lastInteractionAt ?? null,
      tags: { set: tagIds.map((id) => ({ id })) },
    },
  });
  await audit({
    userId,
    action: "lead.updated",
    entityType: "Lead",
    entityId: leadId,
    metadata: { statusFrom: lead.status, statusTo: updated.status, tags: tagIds.length },
  });
  return updated;
}

export async function setLeadStatus(userId: string, leadId: string, status: LeadStatus) {
  const lead = await db.lead.findFirst({ where: { id: leadId, userId, deletedAt: null }, select: { id: true, status: true } });
  if (!lead) throw notFound("Lead");
  if (lead.status === status) return lead;
  const updated = await db.lead.update({ where: { id: leadId }, data: { status } });
  await audit({ userId, action: "lead.status_changed", entityType: "Lead", entityId: leadId, metadata: { from: lead.status, to: status } });
  return updated;
}

/** Soft delete: the row stays (linked drafts keep their history) and can be restored by re-adding the URL. */
export async function deleteLead(userId: string, leadId: string) {
  const lead = await db.lead.findFirst({ where: { id: leadId, userId, deletedAt: null }, select: { id: true } });
  if (!lead) throw notFound("Lead");
  await db.lead.update({ where: { id: leadId }, data: { deletedAt: new Date() } });
  await audit({ userId, action: "lead.deleted", entityType: "Lead", entityId: leadId });
}

/** Record a manual interaction: a dated line appended to the notes + lastInteractionAt. */
export async function logLeadInteraction(userId: string, leadId: string, input: { note: string; at?: Date | null }) {
  const lead = await db.lead.findFirst({ where: { id: leadId, userId, deletedAt: null }, select: { id: true, notes: true, lastInteractionAt: true } });
  if (!lead) throw notFound("Lead");
  const note = input.note.replace(/\r\n?/g, "\n").trim();
  if (!note) throw new AppError("VALIDATION", "Describe the interaction.");
  if (note.length > 2000) throw new AppError("VALIDATION", "Keep the interaction note under 2,000 characters.");
  const at = input.at ?? new Date();
  if (at.getTime() > Date.now() + 86_400_000) throw new AppError("VALIDATION", "An interaction cannot be in the future.");
  const line = `[${at.toISOString().slice(0, 10)}] ${note}`;
  const notes = lead.notes ? `${lead.notes}\n${line}` : line;
  if (notes.length > LEAD_LIMITS.notes) throw new AppError("VALIDATION", "The notes are full. Shorten older notes first.");
  const lastInteractionAt = lead.lastInteractionAt && lead.lastInteractionAt > at ? lead.lastInteractionAt : at;
  const updated = await db.lead.update({ where: { id: leadId }, data: { notes, lastInteractionAt } });
  await audit({ userId, action: "lead.interaction_logged", entityType: "Lead", entityId: leadId });
  return updated;
}

export async function saveLeadAiSummary(
  userId: string,
  leadId: string,
  input: { summary: string; details: Record<string, unknown>; automated?: boolean },
) {
  const lead = await db.lead.findFirst({ where: { id: leadId, userId, deletedAt: null }, select: { id: true } });
  if (!lead) throw notFound("Lead");
  const updated = await db.lead.update({
    where: { id: leadId },
    data: { aiSummary: input.summary.slice(0, 4000), aiSuggestedActions: input.details as Prisma.InputJsonValue, aiUpdatedAt: new Date() },
  });
  await audit({ userId, actorType: input.automated ? "WORKFLOW" : "USER", action: "lead.ai_summary_generated", entityType: "Lead", entityId: leadId });
  return updated;
}

// =====================================================================
// Tags
// =====================================================================

export async function listLeadTags(userId: string) {
  return db.leadTag.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, color: true, _count: { select: { leads: { where: { deletedAt: null } } } } },
  });
}

function validateColor(color: string | null | undefined): TagColor {
  if (!color) return "slate";
  if (!(TAG_COLORS as readonly string[]).includes(color)) throw new AppError("VALIDATION", "Unknown tag colour.");
  return color as TagColor;
}

export async function createLeadTag(userId: string, input: { name: string; color?: string | null }) {
  const name = normalizeTagName(input.name);
  if (!name) throw new AppError("VALIDATION", "Tag name is required.");
  const existing = await db.leadTag.findMany({ where: { userId }, select: { name: true } });
  if (existing.some((t) => t.name.toLowerCase() === name.toLowerCase())) throw new AppError("CONFLICT", `The tag "${name}" already exists.`);
  if (existing.length >= 200) throw new AppError("VALIDATION", "You can have up to 200 tags.");
  const tag = await db.leadTag.create({ data: { userId, name, color: validateColor(input.color) } });
  await audit({ userId, action: "lead_tag.created", entityType: "LeadTag", entityId: tag.id });
  return tag;
}

export async function updateLeadTag(userId: string, tagId: string, input: { name?: string; color?: string | null }) {
  const tag = await db.leadTag.findFirst({ where: { id: tagId, userId } });
  if (!tag) throw notFound("Tag");
  const data: Prisma.LeadTagUpdateInput = {};
  if (input.name !== undefined) {
    const name = normalizeTagName(input.name);
    if (!name) throw new AppError("VALIDATION", "Tag name is required.");
    const clash = await db.leadTag.findFirst({ where: { userId, name: { equals: name, mode: "insensitive" }, NOT: { id: tagId } }, select: { id: true } });
    if (clash) throw new AppError("CONFLICT", `The tag "${name}" already exists.`);
    data.name = name;
  }
  if (input.color !== undefined) data.color = validateColor(input.color);
  const updated = await db.leadTag.update({ where: { id: tagId }, data });
  await audit({ userId, action: "lead_tag.updated", entityType: "LeadTag", entityId: tagId });
  return updated;
}

/** Deleting a tag removes it from every lead; the leads themselves are untouched. */
export async function deleteLeadTag(userId: string, tagId: string) {
  const tag = await db.leadTag.findFirst({ where: { id: tagId, userId }, select: { id: true, name: true } });
  if (!tag) throw notFound("Tag");
  await db.leadTag.delete({ where: { id: tagId } });
  await audit({ userId, action: "lead_tag.deleted", entityType: "LeadTag", entityId: tagId, metadata: { name: tag.name } });
}

// =====================================================================
// CSV import
// =====================================================================

export const LEAD_CSV_SYNONYMS = {
  fullName: ["full name", "name", "fullname", "contact", "contact name", "lead", "lead name"],
  firstName: ["first name", "firstname", "given name"],
  lastName: ["last name", "lastname", "surname", "family name"],
  linkedinUrl: ["linkedin url", "linkedin", "linkedin profile", "linkedin profile url", "profile url", "url", "profile", "linkedin link"],
  company: ["company", "company name", "organization", "organisation", "employer", "account"],
  jobTitle: ["job title", "title", "position", "role", "headline", "occupation"],
  industry: ["industry", "sector"],
  location: ["location", "city", "country", "region", "geography"],
  source: ["source", "lead source"],
  notes: ["notes", "note", "comments", "description", "remarks"],
  tags: ["tags", "tag", "labels", "label"],
  status: ["status", "lead status", "stage"],
  followUpAt: ["follow up", "follow up date", "followup", "follow up at", "next follow up", "next follow up date"],
  lastInteractionAt: ["last interaction", "last interaction date", "last interaction at", "last contacted", "last contact", "last contact date"],
} as const;

export type LeadCsvField = keyof typeof LEAD_CSV_SYNONYMS;

export const MAX_LEAD_IMPORT_ROWS = 2000;

export interface LeadCsvCandidate {
  row: number;
  fullName: string;
  linkedinUrl: string | null;
  company: string | null;
  jobTitle: string | null;
  industry: string | null;
  location: string | null;
  source: LeadSource;
  notes: string | null;
  tags: string[];
  status: LeadStatus;
  followUpAt: Date | null;
  lastInteractionAt: Date | null;
}

export interface LeadCsvParse {
  totalRows: number;
  candidates: LeadCsvCandidate[];
  errors: Array<{ row: number; message: string }>;
  skipped: Array<{ row: number; reason: string }>;
  mappedColumns: Array<{ column: string; field: LeadCsvField }>;
  unmappedColumns: string[];
}

/**
 * Pure step (no database): header mapping (works with LinkedIn's connections export and this app's
 * own export), per-row validation and in-file de-duplication by LinkedIn URL.
 */
export function parseLeadsCsv(csvText: string, opts: { dateOrder?: "MDY" | "DMY" } = {}): LeadCsvParse {
  if (csvText.length > MAX_IMPORT_BYTES) throw new AppError("VALIDATION", "The file is larger than 2 MB. Split it and import the parts.");
  const records = parseCsv(csvText);
  const header = findHeaderRow(records, LEAD_CSV_SYNONYMS);
  if (!header) throw new AppError("VALIDATION", "Could not find a header row. Include at least a Name (or First name + Last name) column and one other column.");
  const fields = header.mapping.columns;
  if (!fields.includes("fullName") && !fields.includes("firstName")) {
    throw new AppError("VALIDATION", "The file needs a Name column (or First name and Last name columns).");
  }
  const dataRecords = records.slice(header.index + 1);
  const nonBlank = dataRecords.filter((r) => !isBlankRow(r)).length;
  if (nonBlank > MAX_LEAD_IMPORT_ROWS) throw new AppError("VALIDATION", `Too many rows (limit ${MAX_LEAD_IMPORT_ROWS.toLocaleString()} leads per import).`);

  const candidates: LeadCsvCandidate[] = [];
  const errors: LeadCsvParse["errors"] = [];
  const skipped: LeadCsvParse["skipped"] = [];
  const seenUrls = new Map<string, number>();

  dataRecords.forEach((record, offset) => {
    if (isBlankRow(record)) return;
    const row = header.index + 2 + offset;
    const get = (field: LeadCsvField) => {
      const i = fields.indexOf(field);
      return i >= 0 ? (record[i] ?? "").trim() : "";
    };
    const problems: string[] = [];
    const fullName = get("fullName") || [get("firstName"), get("lastName")].filter(Boolean).join(" ");
    let candidate: LeadCsvCandidate | null = null;
    try {
      const name = clean(fullName, LEAD_LIMITS.name, "Name");
      if (!name) problems.push("Name is missing");
      let linkedinUrl: string | null = null;
      try {
        linkedinUrl = normalizeLinkedInUrl(get("linkedinUrl"));
      } catch (error) {
        problems.push(error instanceof AppError ? error.message : "Invalid LinkedIn URL");
      }
      const rawStatus = get("status");
      const status = rawStatus ? parseLeadStatus(rawStatus) : "NEW";
      if (!status) problems.push(`Unknown status "${rawStatus}" (use: ${LEAD_STATUSES.map((s) => s.toLowerCase().replace(/_/g, " ")).join(", ")})`);
      const rawSource = get("source");
      const source = parseLeadSource(rawSource);
      let notes = get("notes").replace(/\r\n?/g, "\n");
      if (rawSource && !source) notes = notes ? `${notes}\nSource: ${rawSource}` : `Source: ${rawSource}`;
      const followUp = parseFlexibleDate(get("followUpAt"), opts.dateOrder);
      if (followUp.error) problems.push(`Follow-up date: ${followUp.error}`);
      const lastInteraction = parseFlexibleDate(get("lastInteractionAt"), opts.dateOrder);
      if (lastInteraction.error) problems.push(`Last interaction: ${lastInteraction.error}`);
      candidate = {
        row,
        fullName: name ?? "",
        linkedinUrl,
        company: clean(get("company"), LEAD_LIMITS.field, "Company"),
        jobTitle: clean(get("jobTitle"), LEAD_LIMITS.field, "Job title"),
        industry: clean(get("industry"), LEAD_LIMITS.short, "Industry"),
        location: clean(get("location"), LEAD_LIMITS.short, "Location"),
        source: source ?? "CSV_IMPORT",
        notes: cleanNotes(notes),
        tags: parseTagList(get("tags")),
        status: status ?? "NEW",
        followUpAt: followUp.value,
        lastInteractionAt: lastInteraction.value,
      };
    } catch (error) {
      problems.push(error instanceof AppError ? error.message : "Invalid row");
    }
    if (problems.length || !candidate) {
      errors.push({ row, message: problems.join("; ") });
      return;
    }
    if (candidate.linkedinUrl) {
      const first = seenUrls.get(candidate.linkedinUrl);
      if (first !== undefined) {
        skipped.push({ row, reason: `Duplicate of row ${first} (same LinkedIn URL)` });
        return;
      }
      seenUrls.set(candidate.linkedinUrl, row);
    }
    candidates.push(candidate);
  });

  return { totalRows: nonBlank, candidates, errors, skipped, mappedColumns: header.mapping.mapped, unmappedColumns: header.mapping.unmapped };
}

export interface LeadImportReport {
  totalRows: number;
  toCreate: number;
  toRestore: number;
  created: number;
  restored: number;
  errors: Array<{ row: number; message: string }>;
  skipped: Array<{ row: number; reason: string }>;
  mappedColumns: Array<{ column: string; field: LeadCsvField }>;
  unmappedColumns: string[];
  sample: Array<{ row: number; fullName: string; company: string | null; jobTitle: string | null; linkedinUrl: string | null; status: LeadStatus }>;
  committed: boolean;
}

async function planLeadImport(userId: string, csvText: string, opts: { dateOrder?: "MDY" | "DMY" }) {
  const parsed = parseLeadsCsv(csvText, opts);
  const urls = parsed.candidates.map((c) => c.linkedinUrl).filter((u): u is string => Boolean(u));
  const existing = urls.length
    ? await db.lead.findMany({ where: { userId, linkedinUrl: { in: urls } }, select: { id: true, fullName: true, linkedinUrl: true, deletedAt: true } })
    : [];
  const byUrl = new Map(existing.map((l) => [l.linkedinUrl!, l]));
  const toCreate: LeadCsvCandidate[] = [];
  const toRestore: Array<{ candidate: LeadCsvCandidate; leadId: string }> = [];
  const skipped = [...parsed.skipped];
  for (const c of parsed.candidates) {
    const match = c.linkedinUrl ? byUrl.get(c.linkedinUrl) : undefined;
    if (!match) toCreate.push(c);
    else if (match.deletedAt) toRestore.push({ candidate: c, leadId: match.id });
    else skipped.push({ row: c.row, reason: `Already in your CRM (${match.fullName})` });
  }
  skipped.sort((a, b) => a.row - b.row);
  const report: LeadImportReport = {
    totalRows: parsed.totalRows,
    toCreate: toCreate.length,
    toRestore: toRestore.length,
    created: 0,
    restored: 0,
    errors: parsed.errors,
    skipped,
    mappedColumns: parsed.mappedColumns,
    unmappedColumns: parsed.unmappedColumns,
    sample: toCreate.slice(0, 10).map((c) => ({ row: c.row, fullName: c.fullName, company: c.company, jobTitle: c.jobTitle, linkedinUrl: c.linkedinUrl, status: c.status })),
    committed: false,
  };
  return { report, toCreate, toRestore };
}

/** Dry run: validates every row and reports what an import would do. Nothing is written. */
export async function previewLeadsImport(userId: string, csvText: string, opts: { dateOrder?: "MDY" | "DMY" } = {}) {
  await assertPolicyAllows(userId, "IMPORT_LEAD", { automated: false });
  return (await planLeadImport(userId, csvText, opts)).report;
}

/**
 * Import leads from CSV (an explicit owner action, checked against the IMPORT_LEAD policy).
 * Deduplicates by LinkedIn URL within the file and against the CRM; soft-deleted leads with the same
 * URL are restored; invalid rows are reported with their row number and never block valid ones.
 */
export async function importLeadsCsv(userId: string, csvText: string, opts: { dateOrder?: "MDY" | "DMY" } = {}): Promise<LeadImportReport> {
  await assertPolicyAllows(userId, "IMPORT_LEAD", { automated: false });
  const { report, toCreate, toRestore } = await planLeadImport(userId, csvText, opts);

  if (toRestore.length) {
    const restored = await db.lead.updateMany({ where: { userId, id: { in: toRestore.map((r) => r.leadId) } }, data: { deletedAt: null } });
    report.restored = restored.count;
  }
  const tagIdsByName = new Map<string, string>();
  const allTags = [...new Set(toCreate.flatMap((c) => c.tags))];
  const resolved = await resolveTagIds(userId, allTags);
  allTags.forEach((name, i) => tagIdsByName.set(name, resolved[i]));

  for (const c of toCreate) {
    try {
      const tagIds = [...new Set(c.tags.map((t) => tagIdsByName.get(t)).filter((id): id is string => Boolean(id)))];
      await db.lead.create({
        data: {
          userId,
          fullName: c.fullName,
          linkedinUrl: c.linkedinUrl,
          company: c.company,
          jobTitle: c.jobTitle,
          industry: c.industry,
          location: c.location,
          source: c.source,
          notes: c.notes,
          status: c.status,
          followUpAt: c.followUpAt,
          lastInteractionAt: c.lastInteractionAt,
          ...(tagIds.length ? { tags: { connect: tagIds.map((id) => ({ id })) } } : {}),
        },
      });
      report.created += 1;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "P2002") report.skipped.push({ row: c.row, reason: "Already in your CRM (added while importing)" });
      else report.errors.push({ row: c.row, message: "Could not be saved." });
    }
  }
  report.committed = true;
  report.errors.sort((a, b) => a.row - b.row);
  report.skipped.sort((a, b) => a.row - b.row);
  await audit({
    userId,
    action: "lead.csv_imported",
    entityType: "Lead",
    metadata: { rows: report.totalRows, created: report.created, restored: report.restored, skipped: report.skipped.length, errors: report.errors.length },
  });
  return report;
}

// =====================================================================
// CSV export
// =====================================================================

export const LEAD_EXPORT_HEADERS = [
  "Full name",
  "LinkedIn URL",
  "Company",
  "Job title",
  "Industry",
  "Location",
  "Source",
  "Status",
  "Tags",
  "Notes",
  "Last interaction",
  "Follow-up",
  "Created",
  "AI summary",
] as const;

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function leadsToCsv(
  leads: Array<{
    fullName: string;
    linkedinUrl: string | null;
    company: string | null;
    jobTitle: string | null;
    industry: string | null;
    location: string | null;
    source: string;
    status: string;
    tags: Array<{ name: string }>;
    notes: string | null;
    lastInteractionAt: Date | null;
    followUpAt: Date | null;
    createdAt: Date;
    aiSummary: string | null;
  }>,
): string {
  return toCsv([
    [...LEAD_EXPORT_HEADERS],
    ...leads.map((l) => [
      l.fullName,
      l.linkedinUrl,
      l.company,
      l.jobTitle,
      l.industry,
      l.location,
      l.source,
      l.status,
      l.tags.map((t) => t.name).join("; "),
      l.notes,
      day(l.lastInteractionAt),
      day(l.followUpAt),
      l.createdAt.toISOString(),
      l.aiSummary,
    ]),
  ]);
}

export async function exportLeadsCsv(userId: string, filters: LeadFilters = {}) {
  const leads = await listLeads(userId, { ...filters, take: 5000 });
  await audit({ userId, action: "lead.exported", entityType: "Lead", metadata: { count: leads.length } });
  return { csv: leadsToCsv(leads), count: leads.length };
}
