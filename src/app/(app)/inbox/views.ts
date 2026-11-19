import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ConversationView, DetectorView, MessageDraftView, NeedsInputView } from "@/components/engagement/types";

type Json = Prisma.JsonValue | null;

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function toConversationView(row: {
  id: string;
  batchId: string;
  status: string;
  bucket: string | null;
  priority: number;
  participantName: string;
  participantRole: string | null;
  rawText: string;
  summary: string | null;
  suggestedReply: string | null;
  sequenceTells: string[];
  followUpAt: Date | null;
  aiMetadata: Json;
  lead: { id: string; fullName: string } | null;
}): ConversationView {
  const m = (row.aiMetadata ?? {}) as Record<string, unknown>;
  const batch = (m.batch ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    batchId: row.batchId,
    status: row.status,
    bucket: row.bucket,
    priority: row.priority,
    participantName: row.participantName,
    participantRole: row.participantRole,
    rawText: row.rawText,
    summary: row.summary,
    suggestedReply: row.suggestedReply,
    sequenceTells: row.sequenceTells,
    followUpAt: row.followUpAt?.toISOString() ?? null,
    why: str(m.why),
    replyKind: str(m.replyKind),
    leadSignal: str(m.leadSignal),
    injectionSuspected: m.injectionSuspected === true,
    replyDetector: (m.replyDetector as DetectorView | null) ?? null,
    language: str(batch.language) ?? "EN",
    lead: row.lead,
  };
}

export function toMessageDraftView(row: {
  id: string;
  status: string;
  createdAt: Date;
  recipientName: string;
  recipientRole: string | null;
  recipientCompany: string | null;
  reason: string;
  goal: string | null;
  purpose: string;
  inviteNote: string;
  firstMessage: string;
  followUp1: string;
  followUp2: string;
  analysis: Json;
  lead: { id: string; fullName: string } | null;
}): MessageDraftView {
  const a = (row.analysis ?? {}) as Record<string, unknown>;
  const invite = (a.inviteNote ?? null) as { regenerated?: boolean; trimmed?: boolean } | null;
  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    recipientName: row.recipientName,
    recipientRole: row.recipientRole,
    recipientCompany: row.recipientCompany,
    reason: row.reason,
    goal: row.goal,
    purpose: row.purpose,
    inviteNote: row.inviteNote,
    firstMessage: row.firstMessage,
    followUp1: row.followUp1,
    followUp2: row.followUp2,
    language: str(a.language) ?? "EN",
    reasonWarning: str(a.reasonWarning),
    inviteMeta: invite ? { regenerated: invite.regenerated === true, trimmed: invite.trimmed === true } : null,
    detectors: ((a.detectors ?? {}) as MessageDraftView["detectors"]) ?? {},
    needsInput: Array.isArray(a.needsInput) ? (a.needsInput as NeedsInputView[]) : [],
    notes: Array.isArray(a.notes) ? (a.notes as unknown[]).filter((n): n is string => typeof n === "string") : [],
    lead: row.lead,
  };
}
