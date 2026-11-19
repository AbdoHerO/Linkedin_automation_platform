import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner, wrapUntrusted } from "@/lib/ai/untrusted";

import { HONESTY_RULES, languageInstruction, needsInputSchema, type Language } from "./shared";

/**
 * DM Assistant (Module 15) — /li-dm (linkedin-agent-skill, Jake Schincariol, MIT).
 * The 200-character invite note, the first message, and the two follow-ups (+4 and +10 days).
 * Draft-only: there is no supported API to send member messages or invitations, and the
 * SEND_DM / SEND_INVITATION policies are locked to DISABLED. The owner sends every message by hand.
 * The note length is enforced in code (count, one regeneration, then a clean trim).
 */

export const DM_RULES = `THE INVITE NOTE (200 characters, including spaces)
{one specific reference to them} + {one line of who the owner is} + {no ask}
- The note asks for nothing. It exists to make the accept obvious. Aim for 150-190 characters; 200 is the hard limit.

THE FIRST MESSAGE (sent a day after they accept)
- Two to four sentences. A screen of text is a delete.
- Reference the specific thing from the note: continuity is the whole reason the note was specific.
- Give something before asking: a number, a template, a name, an answer. Only what the owner actually has; otherwise a {{placeholder}}.
- One ask, and make it small ("Worth a 15-minute call?" beats "let me walk you through our platform").
- No calendar link in message one. It reads as a funnel, because it is.

FOLLOW-UPS (two, that is the number)
- followUp1 goes out +4 days: add something new. Never "just bumping this" or "following up on my last message". If the owner gave nothing new to add, use a placeholder such as {{something new: a result, a resource, a relevant update}} rather than inventing one.
- followUp2 goes out +10 days: the close-the-loop message. Say the owner will stop, and mean it. No guilt, no pressure.

NEVER
- Never open with "I hope this message finds you well".
- Never fabricate a mutual connection, a shared school, an event, or having read something the owner has not said they read.
- No pitch in the note. No hard pitch anywhere. No em dashes, no stock AI vocabulary, no exclamation-mark enthusiasm.

PURPOSE
- networking: curiosity and a genuine reason; the ask is a conversation.
- sales: lead with their situation, never the product; the small ask comes after something useful.
- job: be honest that the owner is interested in a role, in message one, not in the note.
- referral: give them enough context to refer with confidence; ask once, make it easy to say no.
- other: follow the owner's goal as written.`;

export const dmWriterSchema = z.object({
  reasonAssessment: z.object({
    specific: z.boolean().describe("True only if the reason is a real, specific hook (a post they wrote, something their company shipped, a talk, a real mutual connection)"),
    warning: z.string().nullable().describe("If not specific: say so plainly, li-dm style; else null"),
  }),
  inviteNote: z.string().describe("Connection note, max 200 characters including spaces, no ask"),
  firstMessage: z.string().describe("2-4 sentences, references the note, gives before asking, one small ask, no calendar link"),
  followUp1: z.string().describe("Sent 4 days later: adds something new"),
  followUp2: z.string().describe("Sent 10 days later: closes the loop"),
  needsInput: needsInputSchema,
  notes: z.array(z.string()).describe("Short warnings for the owner"),
});

export interface DmWriterInput {
  recipientName: string;
  recipientRole?: string | null;
  recipientCompany?: string | null;
  reason: string | null;
  goal?: string | null;
  purpose: string;
  language: Language;
}

export const dmWriterPrompt = definePrompt({
  key: "dm-writer",
  version: "1.0.0",
  feature: "DM_ASSISTANT",
  description: "Invite note (<=200 chars), first message and two follow-ups for one specific person",
  sources: ["linkedin-agent-skill/li-dm"],
  effort: "medium",
  maxTokens: 6000,
  schema: dmWriterSchema,
  system: `You write LinkedIn outreach for ONE person (the owner described in the voice profile) to ONE specific recipient. The invite note is 200 characters. The first DM decides whether there is a second one. Neither is a pitch. The owner sends every message by hand; nothing is automated.

${DM_RULES}

IF THERE IS NO SPECIFIC REASON
Say so in reasonAssessment: a message with no reason is what everyone else sends, and it is why their reply rate is 2%. Do NOT invent a reason. Write the drafts around a {{specific reason: a post they wrote, something their company shipped, a talk they gave}} placeholder and list it in needsInput.

${HONESTY_RULES}`,
  buildUser: (input: DmWriterInput) =>
    [
      "Recipient (details supplied by the owner):\n" +
        wrapUntrusted(
          "recipient",
          [`Name: ${input.recipientName}`, input.recipientRole ? `Role: ${input.recipientRole}` : "", input.recipientCompany ? `Company: ${input.recipientCompany}` : ""]
            .filter(Boolean)
            .join("\n"),
        ),
      input.reason?.trim()
        ? "The reason to reach out now (the hook):\n" + wrapOwner("reason", input.reason.trim())
        : "The reason to reach out now: NOT PROVIDED. Do not invent one.",
      input.goal?.trim() ? "What the owner wants (be honest internally, the message does not have to lead with it):\n" + wrapOwner("goal", input.goal.trim()) : "",
      `Purpose: ${input.purpose}`,
      `Language: ${languageInstruction(input.language)}`,
    ]
      .filter(Boolean)
      .join("\n\n"),
});

export const inviteNoteRewriteSchema = z.object({
  inviteNote: z.string().describe("The shortened note, at most 190 characters including spaces"),
});

export const inviteNoteRewritePrompt = definePrompt({
  key: "dm-invite-shorten",
  version: "1.0.0",
  feature: "DM_ASSISTANT",
  description: "Shorten an over-limit connection note to 200 characters",
  sources: ["linkedin-agent-skill/li-dm"],
  effort: "low",
  maxTokens: 1500,
  schema: inviteNoteRewriteSchema,
  system: `You shorten a LinkedIn connection note to at most 190 characters including spaces (LinkedIn's limit is 200). Keep the one specific reference to the recipient and the one line about who the sender is. No ask, no new facts, no em dashes. Keep {{placeholders}} exactly as written.`,
  buildUser: (input: { note: string; language: Language }) =>
    [`Current note (${input.note.length} characters):`, wrapOwner("invite_note", input.note), `Language: ${languageInstruction(input.language)}`].join("\n\n"),
});
