import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { DraftStatus } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { getPolicyMode } from "@/services/policies";

/**
 * DM Assistant (Module 15) persistence. Draft-only: LinkedIn offers no supported API for sending
 * member messages or invitations, and the SEND_DM / SEND_INVITATION policies are locked to
 * DISABLED. "Mark as sent" records that the owner sent the message by hand.
 */

export const INVITE_NOTE_MAX = 200;
const EDITABLE: DraftStatus[] = ["DRAFT", "APPROVED"];

export interface NewMessageDraft {
  leadId: string | null;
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
  analysis: Prisma.InputJsonValue;
  aiMetadata: Prisma.InputJsonValue;
}

export async function assertLeadOwned(userId: string, leadId: string) {
  const lead = await db.lead.findFirst({
    where: { id: leadId, userId, deletedAt: null },
    select: { id: true, fullName: true, jobTitle: true, company: true },
  });
  if (!lead) throw notFound("Lead");
  return lead;
}

export async function listLeadOptions(userId: string) {
  return db.lead.findMany({
    where: { userId, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, fullName: true, jobTitle: true, company: true },
  });
}

export async function createMessageDraft(userId: string, input: NewMessageDraft) {
  if (input.inviteNote.length > INVITE_NOTE_MAX) {
    throw new AppError("VALIDATION", `Invite notes are limited to ${INVITE_NOTE_MAX} characters.`);
  }
  if (input.leadId) await assertLeadOwned(userId, input.leadId);
  const row = await db.messageDraft.create({
    data: {
      userId,
      leadId: input.leadId,
      recipientName: input.recipientName.slice(0, 120),
      recipientRole: input.recipientRole?.slice(0, 200) ?? null,
      recipientCompany: input.recipientCompany?.slice(0, 200) ?? null,
      reason: input.reason,
      goal: input.goal,
      purpose: input.purpose,
      inviteNote: input.inviteNote,
      firstMessage: input.firstMessage,
      followUp1: input.followUp1,
      followUp2: input.followUp2,
      analysis: input.analysis,
      aiMetadata: input.aiMetadata,
    },
  });
  await audit({ userId, action: "message.drafted", entityType: "MessageDraft", entityId: row.id, metadata: { purpose: input.purpose, leadId: input.leadId } });
  return row;
}

export async function listMessageDrafts(userId: string, take = 50) {
  return db.messageDraft.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
    include: { lead: { select: { id: true, fullName: true } } },
  });
}

async function findOwned(userId: string, id: string) {
  const row = await db.messageDraft.findFirst({ where: { id, userId } });
  if (!row) throw notFound("Message draft");
  return row;
}

export type MessageField = "inviteNote" | "firstMessage" | "followUp1" | "followUp2";

export async function updateMessageField(userId: string, id: string, field: MessageField, text: string) {
  const value = text.replace(/\r\n?/g, "\n").trim();
  if (!value) throw new AppError("VALIDATION", "The message cannot be empty.");
  if (field === "inviteNote" && value.length > INVITE_NOTE_MAX) {
    throw new AppError("VALIDATION", `Invite notes are limited to ${INVITE_NOTE_MAX} characters (currently ${value.length}).`);
  }
  if (value.length > 8000) throw new AppError("VALIDATION", "LinkedIn messages are limited to 8,000 characters.");
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", "Sent or discarded drafts cannot be edited.");
  await db.messageDraft.update({ where: { id }, data: { [field]: value } });
  await audit({ userId, action: "message.edited", entityType: "MessageDraft", entityId: id, metadata: { field, characters: value.length } });
}

/** The owner sent the messages by hand. Nothing is sent by the app. */
export async function markMessageSent(userId: string, id: string) {
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", `This draft is already ${row.status.toLowerCase().replace("_", " ")}.`);
  await db.messageDraft.update({ where: { id }, data: { status: "POSTED_MANUALLY" } });
  await audit({ userId, action: "message.marked_sent", entityType: "MessageDraft", entityId: id });
}

export async function discardMessageDraft(userId: string, id: string) {
  const row = await findOwned(userId, id);
  if (!EDITABLE.includes(row.status)) throw new AppError("CONFLICT", "Only drafts can be discarded.");
  await db.messageDraft.update({ where: { id }, data: { status: "DISCARDED" } });
  await audit({ userId, action: "message.discarded", entityType: "MessageDraft", entityId: id });
}

/** Policy modes shown next to the "sending is manual" notice (both are locked to DISABLED). */
export async function getMessagingPolicies(userId: string) {
  const [sendDm, sendInvitation] = await Promise.all([getPolicyMode(userId, "SEND_DM"), getPolicyMode(userId, "SEND_INVITATION")]);
  return { sendDm, sendInvitation };
}
