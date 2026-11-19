import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { CommentDraftView, DetectorView, NeedsInputView, ReplyDraftView } from "@/components/engagement/types";
import { readOptions } from "@/services/comments";
import { readSuggestions } from "@/services/replies";

type Json = Prisma.JsonValue | null;

interface CommentRow {
  id: string;
  status: string;
  createdAt: Date;
  isFollowUp: boolean;
  sourceAuthorName: string | null;
  sourceAuthorRole: string | null;
  sourcePostUrl: string | null;
  sourcePostUrn: string | null;
  sourcePostText: string;
  analysis: Json;
  options: Json;
  selectedIndex: number | null;
  selectedText: string | null;
  commentType: string | null;
  humanScore: number | null;
  publishedCommentUrn: string | null;
  approvals?: Array<{ id: string; status: string }>;
  followUps?: CommentRow[];
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function needsInput(value: unknown): NeedsInputView[] {
  return Array.isArray(value) ? (value as NeedsInputView[]).filter((n) => n && typeof n.placeholder === "string") : [];
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function toCommentDraftView(row: CommentRow, depth = 0): CommentDraftView {
  const a = (row.analysis ?? {}) as Record<string, unknown>;
  const mode = a.mode === "batch" || a.mode === "follow_up" ? a.mode : "single";
  return {
    id: row.id,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    mode,
    language: str(a.language) ?? "EN",
    isFollowUp: row.isFollowUp,
    depth,
    authorName: row.sourceAuthorName,
    authorRole: row.sourceAuthorRole,
    postUrl: row.sourcePostUrl,
    postUrn: row.sourcePostUrn,
    postText: row.sourcePostText,
    summary: str(a.summary),
    closingQuestion: str(a.closingQuestion),
    gap: str(a.gap),
    skipSuggestion: str(a.skipSuggestion),
    recommendedIndex: num(a.recommendedIndex),
    recommendationReason: str(a.recommendationReason),
    options: readOptions(row.options).map((o) => ({
      type: o.type,
      text: o.text,
      reason: o.reason,
      humanScore: o.humanScore,
      detector: (o.detector as DetectorView | null) ?? null,
      flags: Array.isArray(o.flags) ? o.flags : [],
    })),
    selectedIndex: row.selectedIndex,
    selectedText: row.selectedText,
    commentType: row.commentType,
    humanScore: row.humanScore,
    needsInput: needsInput(a.needsInput),
    notes: strings(a.notes),
    authorReply: str(a.authorReply),
    replierName: str(a.replierName),
    shouldFollowUp: typeof a.shouldFollowUp === "boolean" ? a.shouldFollowUp : null,
    followUpSkipReason: str(a.skipReason),
    batchId: str(a.batchId),
    postNumber: typeof a.postNumber === "number" ? a.postNumber : null,
    alreadyThisWeek: num(a.alreadyThisWeek),
    postedThisWeek: num(a.postedThisWeek),
    duplicateInBatch: a.duplicateInBatch === true,
    approval: row.approvals?.[0] ? { id: row.approvals[0].id, status: row.approvals[0].status } : null,
    publishedCommentUrn: row.publishedCommentUrn,
    followUps: (row.followUps ?? []).map((f) => toCommentDraftView(f, depth + 1)),
  };
}

interface ReplyRow {
  id: string;
  bucket: string;
  priority: number;
  status: string;
  commenterName: string;
  commenterRole: string | null;
  commentText: string;
  suggestions: Json;
  selectedText: string | null;
  followUpSuggestion: string | null;
  aiMetadata: Json;
  lead: { id: string; fullName: string } | null;
}

export function toReplyDraftView(row: ReplyRow): ReplyDraftView {
  const m = (row.aiMetadata ?? {}) as Record<string, unknown>;
  const batch = (m.batch ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    bucket: row.bucket,
    priority: row.priority,
    status: row.status,
    commenterName: row.commenterName,
    commenterRole: row.commenterRole,
    commentText: row.commentText,
    suggestions: readSuggestions(row.suggestions).map((s) => ({
      text: s.text,
      angle: s.angle,
      humanScore: s.humanScore,
      detector: (s.detector as DetectorView | null) ?? null,
    })),
    selectedText: row.selectedText,
    followUpSuggestion: row.followUpSuggestion,
    why: str(m.why),
    quote: str(m.quote),
    skipReason: str(m.skipReason),
    duplicateOf: typeof m.duplicateOf === "number" ? m.duplicateOf : null,
    injectionSuspected: m.injectionSuspected === true,
    returning: m.returning === true,
    likeOnly: m.likeOnly === true,
    untriaged: m.untriaged === true,
    language: str(batch.language) ?? "EN",
    lead: row.lead,
  };
}
