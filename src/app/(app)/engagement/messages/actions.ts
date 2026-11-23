"use server";

import { z } from "zod";

import { draftDirectMessage, editMessageDraft, retryInboxTriage, triageInbox } from "@/agents/engagement-agent";
import { MAX_CONVERSATIONS_PER_IMPORT, conversationFromMessages, parseConversations } from "@/lib/engagement/formats";
import { runAction } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import {
  archiveSpam,
  createLeadFromConversation,
  deleteConversation,
  saveSuggestedReply,
  setConversationStatus,
  type InboxSource,
} from "@/services/inbox";
import { discardMessageDraft, markMessageSent } from "@/services/messages";

const languageEnum = z.enum(["EN", "FR", "AR", "DARIJA"]);
const idSchema = z.string().trim().min(1).max(64);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

// ---------------------------------------------------------------------------------------------
// Inbox triage (Module 16)
// ---------------------------------------------------------------------------------------------

const importSchema = z.object({
  mode: z.enum(["paste", "form"]),
  source: z.enum(["MANUAL_PASTE", "TXT_UPLOAD"]).default("MANUAL_PASTE"),
  pasted: z.string().max(400_000).optional(),
  form: z
    .object({
      participantName: z.string().trim().min(1, "Who is the conversation with?").max(120),
      participantRole: optionalText(200),
      messages: z
        .array(z.object({ fromMe: z.boolean(), text: z.string().max(4000), at: optionalText(40) }))
        .min(1)
        .max(80),
    })
    .optional(),
  language: languageEnum,
});

export async function triageInboxAction(input: z.input<typeof importSchema>) {
  return runAction(
    async (user) => {
      const data = importSchema.parse(input);
      let source: InboxSource = data.source;
      let conversations: Array<{ participantName: string; participantRole: string | null; rawText: string }>;
      if (data.mode === "form") {
        if (!data.form) throw new AppError("VALIDATION", "Add the conversation messages.");
        const rawText = conversationFromMessages(data.form.participantName, data.form.messages);
        if (!rawText) throw new AppError("VALIDATION", "Add at least one message.");
        conversations = [{ participantName: data.form.participantName, participantRole: data.form.participantRole, rawText }];
        source = "MANUAL_FORM";
      } else {
        conversations = parseConversations(data.pasted ?? "", user.name).conversations.map((c) => ({
          participantName: c.participantName,
          participantRole: c.participantRole,
          rawText: c.rawText,
        }));
        if (!conversations.length) throw new AppError("VALIDATION", "No conversation found. Paste messages as \"Name: message\" lines.");
        if (conversations.length > MAX_CONVERSATIONS_PER_IMPORT) {
          throw new AppError("VALIDATION", `Import at most ${MAX_CONVERSATIONS_PER_IMPORT} conversations at a time (found ${conversations.length}).`);
        }
      }
      return triageInbox({ userId: user.id }, { conversations, source, language: data.language });
    },
    { refresh: false },
  );
}

export async function retryInboxTriageAction(input: { batchId: string; language: string }) {
  return runAction(async (user) => {
    const data = z.object({ batchId: idSchema, language: languageEnum }).parse(input);
    return retryInboxTriage({ userId: user.id }, data.batchId, data.language);
  });
}

export async function setConversationStatusAction(input: { id: string; status: "REPLIED" | "ARCHIVED" | "TRIAGED" }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, status: z.enum(["REPLIED", "ARCHIVED", "TRIAGED"]) }).parse(input);
    await setConversationStatus(user.id, data.id, data.status);
    return { status: data.status };
  });
}

export async function archiveSpamAction(input: { batchId: string }) {
  return runAction(async (user) => ({ archived: await archiveSpam(user.id, idSchema.parse(input.batchId)) }));
}

export async function saveSuggestedReplyAction(input: { id: string; text: string }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, text: z.string().trim().min(1).max(8000) }).parse(input);
    await saveSuggestedReply(user.id, data.id, data.text);
  });
}

export async function createLeadFromConversationAction(input: { id: string }) {
  return runAction(async (user) => {
    const lead = await createLeadFromConversation(user.id, idSchema.parse(input.id));
    return { leadId: lead.id, fullName: lead.fullName };
  });
}

export async function deleteConversationAction(input: { id: string }) {
  return runAction(async (user) => {
    await deleteConversation(user.id, idSchema.parse(input.id));
  });
}

// ---------------------------------------------------------------------------------------------
// DM assistant (Module 15) — drafts only, the owner sends every message by hand
// ---------------------------------------------------------------------------------------------

const dmSchema = z.object({
  recipientName: z.string().trim().min(1, "Who are you writing to?").max(120),
  recipientRole: optionalText(200),
  recipientCompany: optionalText(200),
  reason: optionalText(1500),
  goal: optionalText(1500),
  purpose: z.enum(["networking", "sales", "job", "referral", "other"]),
  leadId: optionalText(64),
  language: languageEnum,
});

export async function draftDmAction(input: z.input<typeof dmSchema>) {
  return runAction(
    async (user) => {
      const data = dmSchema.parse(input);
      return draftDirectMessage({ userId: user.id }, data);
    },
    { refresh: false },
  );
}

export async function editMessageAction(input: { id: string; field: "inviteNote" | "firstMessage" | "followUp1" | "followUp2"; text: string }) {
  return runAction(async (user) => {
    const data = z
      .object({ id: idSchema, field: z.enum(["inviteNote", "firstMessage", "followUp1", "followUp2"]), text: z.string().trim().min(1).max(8000) })
      .parse(input);
    await editMessageDraft({ userId: user.id }, data.id, data.field, data.text);
  });
}

export async function markMessageSentAction(input: { id: string }) {
  return runAction(async (user) => {
    await markMessageSent(user.id, idSchema.parse(input.id));
  });
}

export async function discardMessageAction(input: { id: string }) {
  return runAction(async (user) => {
    await discardMessageDraft(user.id, idSchema.parse(input.id));
  });
}
