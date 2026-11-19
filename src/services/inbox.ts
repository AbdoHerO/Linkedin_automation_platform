import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ConversationStatus, InboxBucket } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { createLead } from "@/services/leads";
import { splitRoleCompany } from "@/services/replies";

/**
 * Inbox Assistant (Module 16) persistence. Works only on conversations the owner pasted or uploaded:
 * LinkedIn's messaging API is restricted to approved partners and is never called.
 * Import first (rows NEW), then triage (rows TRIAGED) so a failed AI call loses nothing.
 */

export const INBOX_SOURCES = ["MANUAL_PASTE", "TXT_UPLOAD", "MANUAL_FORM"] as const;
export type InboxSource = (typeof INBOX_SOURCES)[number];

export interface InboxBatchMeta {
  summary: string;
  notes: string[];
  counts: Record<InboxBucket, number>;
  total: number;
  language: string;
}

// ---------------------------------------------------------------------------------------------
// Deterministic sequence detection (li-inbox "Detecting a sequence")
// ---------------------------------------------------------------------------------------------

const CALENDAR_RE = /\b(?:calendly\.com|cal\.com\/|savvycal\.com|tidycal\.com|zcal\.co|meetings\.hubspot\.com|hubspot\.com\/meetings|chilipiper\.com|oncehub\.com|youcanbook\.me|calendar\.app\.google|koalendar\.com)/i;

const TEXT_TELLS: Array<[RegExp, string]> = [
  [/\bquick question\b/i, '"Quick question" opener'],
  [CALENDAR_RE, "Calendar link in the message"],
  [/\bI (?:noticed|see|saw)\b[^.?!\n]{0,40}\byou(?:'re| are)\b[^.?!\n]{0,25}\b(?:in|working in|a|an)\b/i, 'Generic personalisation ("I noticed you\'re in {industry}")'],
  [/\b(?:I )?came across your profile\b/i, 'Generic personalisation ("I came across your profile")'],
  [/\bhope (?:this|my) (?:message |note |email )?finds you well\b/i, '"Hope this finds you well" template opener'],
  [
    /\b(?:just )?bumping (?:this|my)\b|\bfollowing up on my (?:last|previous) (?:message|note)\b|\bcircling back\b|\bfloating this\b|\bbring(?:ing)? this (?:back )?to the top\b/i,
    "Bump with nothing new",
  ],
];

export interface TellMessage {
  speaker: string;
  text: string;
  at: string | null;
  fromOwner: boolean;
}

function parseTime(at: string | null): number | null {
  if (!at) return null;
  // "2026-11-17 09:12" → ISO-like local time; other formats are left to Date.parse (or ignored).
  const t = Date.parse(/^\d{4}-\d{2}-\d{2} \d/.test(at) ? at.replace(" ", "T") : at);
  return Number.isNaN(t) ? null : t;
}

/** Sequence tells found by rule (merged with the model's tells). Pure; unit-tested. */
export function detectSequenceTells(rawText: string, messages: TellMessage[] = []): string[] {
  const tells = new Set<string>();
  for (const [re, label] of TEXT_TELLS) if (re.test(rawText)) tells.add(label);
  if (/\bthanks? (?:you )?for (?:connecting|accepting|the connect)\b/i.test(rawText) && (CALENDAR_RE.test(rawText) || /\b(?:15|20|30)[- ]?min(?:ute)?s?\b|\bdemo\b|\bbook a call\b/i.test(rawText))) {
    tells.add("Pitch right after the connection was accepted");
  }
  // Timing tells need timestamps ("[2026-11-17 09:12] Name: …").
  for (let i = 1; i < messages.length; i++) {
    const prev = messages[i - 1];
    const cur = messages[i];
    const t0 = parseTime(prev.at);
    const t1 = parseTime(cur.at);
    if (t0 === null || t1 === null) continue;
    const gapHours = (t1 - t0) / 3_600_000;
    if (!prev.fromOwner && !cur.fromOwner && gapHours >= 84 && gapHours <= 108) tells.add("Bump exactly four days later with no reply in between");
    if (/accepted your invitation|you(?:'re| are) now connected/i.test(prev.text) && !cur.fromOwner && gapHours >= 0 && gapHours <= 0.25) {
      tells.add("Message within minutes of the accept");
    }
  }
  return [...tells];
}

export function mergeTells(ai: string[], rules: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of [...rules, ...ai]) {
    const key = t.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(t.trim().slice(0, 200));
  }
  return out.slice(0, 8);
}

// ---------------------------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------------------------

export async function importConversations(
  userId: string,
  input: { batchId: string; source: InboxSource; conversations: Array<{ participantName: string; participantRole: string | null; rawText: string }> },
) {
  if (!input.conversations.length) throw new AppError("VALIDATION", "Paste at least one conversation.");
  await db.conversationImport.createMany({
    data: input.conversations.map((c) => ({
      userId,
      batchId: input.batchId,
      source: input.source,
      participantName: c.participantName.slice(0, 120),
      participantRole: c.participantRole?.slice(0, 200) ?? null,
      rawText: c.rawText,
      sequenceTells: [],
    })),
  });
  await audit({ userId, action: "inbox.imported", entityType: "ConversationImport", entityId: input.batchId, metadata: { batchId: input.batchId, count: input.conversations.length, source: input.source } });
  return db.conversationImport.findMany({ where: { userId, batchId: input.batchId, deletedAt: null }, orderBy: { createdAt: "asc" } });
}

export interface TriageUpdate {
  id: string;
  bucket: InboxBucket;
  summary: string;
  suggestedReply: string | null;
  sequenceTells: string[];
  priority: number;
  followUpAt: Date | null;
  aiMetadata: Prisma.InputJsonValue;
}

export async function applyInboxTriage(userId: string, batchId: string, updates: TriageUpdate[]) {
  await db.$transaction(async (tx) => {
    for (const u of updates) {
      const updated = await tx.conversationImport.updateMany({
        where: { id: u.id, userId, batchId, deletedAt: null },
        data: {
          bucket: u.bucket,
          summary: u.summary,
          suggestedReply: u.suggestedReply,
          sequenceTells: u.sequenceTells,
          priority: u.priority,
          followUpAt: u.followUpAt,
          status: "TRIAGED",
          aiMetadata: u.aiMetadata,
        },
      });
      if (updated.count !== 1) throw notFound("Conversation");
    }
    const counts = updates.reduce<Record<string, number>>((acc, u) => ({ ...acc, [u.bucket]: (acc[u.bucket] ?? 0) + 1 }), {});
    await audit({ userId, action: "inbox.triaged", entityType: "ConversationImport", entityId: batchId, metadata: { batchId, total: updates.length, counts } }, tx);
  });
}

export async function listBatchConversations(userId: string, batchId: string) {
  return db.conversationImport.findMany({
    where: { userId, batchId, deletedAt: null },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    include: { lead: { select: { id: true, fullName: true } } },
  });
}

export async function getInboxBatch(userId: string, batchId: string) {
  const rows = await listBatchConversations(userId, batchId);
  if (!rows.length) throw notFound("Inbox import");
  return rows;
}

export function readInboxBatchMeta(aiMetadata: Prisma.JsonValue | null): InboxBatchMeta | null {
  return ((aiMetadata as { batch?: InboxBatchMeta } | null)?.batch ?? null) as InboxBatchMeta | null;
}

export async function listInboxBatches(userId: string, take = 20) {
  const groups = await db.conversationImport.groupBy({
    by: ["batchId"],
    where: { userId, deletedAt: null },
    _count: { _all: true },
    _max: { createdAt: true },
    orderBy: { _max: { createdAt: "desc" } },
    take,
  });
  if (!groups.length) return [];
  const ids = groups.map((g) => g.batchId);
  const [buckets, statuses] = await Promise.all([
    db.conversationImport.groupBy({ by: ["batchId", "bucket"], where: { userId, deletedAt: null, batchId: { in: ids } }, _count: { _all: true } }),
    db.conversationImport.groupBy({ by: ["batchId", "status"], where: { userId, deletedAt: null, batchId: { in: ids } }, _count: { _all: true } }),
  ]);
  return groups.map((g) => {
    const counts: Partial<Record<InboxBucket, number>> = {};
    for (const b of buckets.filter((x) => x.batchId === g.batchId && x.bucket)) counts[b.bucket!] = b._count._all;
    const byStatus: Partial<Record<ConversationStatus, number>> = {};
    for (const s of statuses.filter((x) => x.batchId === g.batchId)) byStatus[s.status] = s._count._all;
    return { batchId: g.batchId, total: g._count._all, createdAt: g._max.createdAt!, counts, byStatus };
  });
}

async function findOwned(userId: string, id: string) {
  const row = await db.conversationImport.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw notFound("Conversation");
  return row;
}

export async function setConversationStatus(userId: string, id: string, status: "REPLIED" | "ARCHIVED" | "TRIAGED") {
  const row = await findOwned(userId, id);
  if (status === "REPLIED" && row.bucket === "SPAM") throw new AppError("VALIDATION", "Spam gets no reply; archive it instead.");
  await db.conversationImport.update({ where: { id }, data: { status } });
  await audit({ userId, action: `inbox.${status === "TRIAGED" ? "reopened" : status.toLowerCase()}`, entityType: "ConversationImport", entityId: id, metadata: { bucket: row.bucket } });
}

/** li-inbox: "SPAM — archive, no reply". One click for the whole import. */
export async function archiveSpam(userId: string, batchId: string) {
  const res = await db.conversationImport.updateMany({
    where: { userId, batchId, deletedAt: null, bucket: "SPAM", status: { in: ["NEW", "TRIAGED"] } },
    data: { status: "ARCHIVED" },
  });
  await audit({ userId, action: "inbox.spam_archived", entityType: "ConversationImport", entityId: batchId, metadata: { batchId, count: res.count } });
  return res.count;
}

export async function saveSuggestedReply(userId: string, id: string, text: string) {
  const value = text.replace(/\r\n?/g, "\n").trim();
  if (!value) throw new AppError("VALIDATION", "The reply cannot be empty.");
  if (value.length > 8000) throw new AppError("VALIDATION", "LinkedIn messages are limited to 8,000 characters.");
  await findOwned(userId, id);
  await db.conversationImport.update({ where: { id }, data: { suggestedReply: value } });
  await audit({ userId, action: "inbox.reply_edited", entityType: "ConversationImport", entityId: id, metadata: { characters: value.length } });
}

export async function deleteConversation(userId: string, id: string) {
  await findOwned(userId, id);
  await db.conversationImport.update({ where: { id }, data: { deletedAt: new Date() } });
  await audit({ userId, action: "inbox.deleted", entityType: "ConversationImport", entityId: id });
}

/** "Create lead" goes through services/leads.createLead (IMPORT_LEAD policy, source INBOX_TRIAGE). */
export async function createLeadFromConversation(userId: string, id: string) {
  const row = await db.conversationImport.findFirst({ where: { id, userId, deletedAt: null }, include: { lead: true } });
  if (!row) throw notFound("Conversation");
  if (row.lead && !row.lead.deletedAt) return row.lead;
  const { jobTitle, company } = splitRoleCompany(row.participantRole);
  const lead = await createLead(userId, {
    fullName: row.participantName,
    jobTitle,
    company,
    source: "INBOX_TRIAGE",
    notes: row.summary ? `Inbox (${row.bucket ?? "untriaged"}): ${row.summary}` : "Imported from a pasted LinkedIn conversation.",
    followUpAt: row.followUpAt,
  });
  await db.conversationImport.update({ where: { id }, data: { leadId: lead.id } });
  await audit({ userId, action: "inbox.lead_created", entityType: "ConversationImport", entityId: id, metadata: { leadId: lead.id } });
  return lead;
}
