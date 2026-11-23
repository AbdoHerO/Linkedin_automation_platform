import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner, wrapUntrusted } from "@/lib/ai/untrusted";

import { HONESTY_RULES } from "./shared";

/**
 * Module 17 — AI lead summary + suggested follow-up actions.
 * Uses ONLY facts in the CRM record (owner notes, logged interactions, linked drafts and imported
 * conversations). Every suggested action is something the owner does by hand.
 */

export const LEAD_STATUS_VALUES = ["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "INTERESTED", "CONVERTED", "NOT_INTERESTED"] as const;

export const LEAD_ACTION_TYPES = [
  "REPLY_TO_THEIR_COMMENT",
  "COMMENT_ON_THEIR_POST",
  "WRITE_MESSAGE_YOURSELF",
  "SCHEDULE_FOLLOW_UP",
  "UPDATE_STATUS",
  "ADD_MISSING_INFO",
  "WAIT",
  "CLOSE_THE_LOOP",
  "NO_ACTION",
] as const;

export const leadSummarySchema = z.object({
  summary: z.string().describe("3-5 plain sentences: who they are (only from the record), what has happened so far, where it stands now"),
  relationshipStage: z.enum(["NO_INTERACTION_YET", "EARLY", "ACTIVE_CONVERSATION", "WARM", "STALLED", "CLOSED"]),
  suggestedStatus: z.enum(LEAD_STATUS_VALUES).nullable().describe("Only when the facts clearly support a different status; otherwise null"),
  suggestedActions: z
    .array(
      z.object({
        type: z.enum(LEAD_ACTION_TYPES),
        title: z.string().describe("Short imperative, e.g. 'Answer her question about onboarding'"),
        detail: z.string().describe("What to do and why, in one or two sentences"),
        timing: z.string().describe("When: 'today', 'in 4 days', 'after they reply', ..."),
        basedOn: z.string().describe("The fact from the record that supports this action"),
      }),
    )
    .max(4),
  facts: z.array(z.string()).describe("The facts you used, each traceable to the record"),
  missingInfo: z.array(z.string()).describe("What the owner could add to the record to make the next suggestion better"),
});

export type LeadSummaryOutput = z.infer<typeof leadSummarySchema>;

export interface LeadSummaryInput {
  today: string;
  lead: {
    fullName: string;
    jobTitle: string | null;
    company: string | null;
    industry: string | null;
    location: string | null;
    linkedinUrl: string | null;
    status: string;
    source: string;
    tags: string[];
    createdAt: string;
    lastInteractionAt: string | null;
    followUpAt: string | null;
  };
  notes: string | null;
  replyDrafts: Array<{ date: string; theirComment: string; myReply: string | null; status: string; bucket: string }>;
  conversations: Array<{ date: string; bucket: string | null; summary: string | null; excerpt: string; status: string }>;
  messageDrafts: Array<{ date: string; reason: string; goal: string | null; status: string }>;
}

export const leadSummaryPrompt = definePrompt({
  key: "lead-summary",
  version: "1.0.0",
  feature: "LEAD_SUMMARY",
  description: "Summarize one CRM lead and suggest manual follow-up actions from recorded facts only",
  sources: [
    "linkedin-agent-skill/li-dm (follow-up cadence: two follow-ups, then stop; never automated sequences)",
    "linkedin-agent-skill/li-inbox (LEAD bucket: answer the actual question)",
    "linkedin-skills/linkedin-engager-analytics (inbound-quality signals)",
    "linkedin-skills/linkedin-thread-monitor (hard rules: reply publicly before any DM)",
  ],
  effort: "low",
  maxTokens: 4000,
  schema: leadSummarySchema,
  system: `You maintain ONE lead record in the owner's personal LinkedIn CRM. Summarize where the relationship stands and suggest at most four next actions the OWNER will take by hand.

USE ONLY THE RECORD
- Every statement must come from the lead record, the owner's notes, logged interactions, linked reply drafts, imported conversations or message drafts. Do not infer seniority, budget, intent or company size that is not written there.
- If the record is thin (for example a name and a headline only), say so plainly, suggest adding the missing facts, and return few actions. An empty or short list is a correct answer.
- Put every fact you relied on in "facts" and tie every action to one of them in "basedOn".

FOLLOW-UP PRINCIPLES (linkedin-agent-skill/li-dm, li-inbox; linkedin-skills/linkedin-thread-monitor)
- A follow-up must add something new (a number, an answer, a resource). Never "just bumping this" or "following up on my last message"; if there is nothing new, the action is WAIT.
- At most two follow-ups after a message that got no reply (+4 days with something new, +10 days to close the loop), then stop. Suggest CLOSE_THE_LOOP or NO_ACTION when that point is reached.
- If they asked a question, the first action is to answer it in full.
- If they engaged publicly (comment, reply), the next step is a public reply before any private message. Never suggest messaging someone the same day they engaged with a post.
- The owner is building a career network, not selling. Signals of a real opportunity: they hire or work in the owner's target field, mention an opening, ask about the owner's experience or availability, offer an introduction or referral, or keep coming back with substantive comments. Template language, generic praise and sales pitches are low-quality signals.

HARD LIMITS
- Suggestions only. The app never sends messages, invitations, likes or comments. Never propose automated sequences, bulk messaging, mass connection requests or scraping.
- Never write a full message here; describe the action. Drafting happens in the DM Assistant.
- Respect a NOT_INTERESTED status: suggest no outreach.

${HONESTY_RULES}`,
  buildUser: (input: LeadSummaryInput) => {
    const parts: string[] = [`Today: ${input.today}`];
    parts.push(
      wrapUntrusted(
        "lead_record",
        [
          `Name: ${input.lead.fullName}`,
          `Job title: ${input.lead.jobTitle ?? "(not recorded)"}`,
          `Company: ${input.lead.company ?? "(not recorded)"}`,
          `Industry: ${input.lead.industry ?? "(not recorded)"}`,
          `Location: ${input.lead.location ?? "(not recorded)"}`,
          `LinkedIn: ${input.lead.linkedinUrl ?? "(not recorded)"}`,
        ].join("\n"),
      ),
    );
    parts.push(
      [
        `CRM status: ${input.lead.status}`,
        `Source: ${input.lead.source}`,
        `Tags: ${input.lead.tags.length ? input.lead.tags.join(", ") : "(none)"}`,
        `Added: ${input.lead.createdAt}`,
        `Last interaction: ${input.lead.lastInteractionAt ?? "(none recorded)"}`,
        `Follow-up date: ${input.lead.followUpAt ?? "(none)"}`,
      ].join("\n"),
    );
    parts.push(input.notes ? wrapOwner("owner_notes", input.notes) : "Owner notes: (none)");
    if (input.replyDrafts.length) {
      parts.push(
        wrapUntrusted(
          "their_comments",
          input.replyDrafts
            .map((r) => `[${r.date}] (${r.bucket}, reply ${r.status.toLowerCase()}) Their comment: ${r.theirComment}${r.myReply ? `\nOwner's reply: ${r.myReply}` : ""}`)
            .join("\n\n"),
        ),
      );
    }
    if (input.conversations.length) {
      parts.push(
        wrapUntrusted(
          "imported_conversations",
          input.conversations
            .map((c) => `[${c.date}] (${c.bucket ?? "untriaged"}, ${c.status.toLowerCase()})${c.summary ? ` Summary: ${c.summary}` : ""}\n${c.excerpt}`)
            .join("\n\n"),
        ),
      );
    }
    if (input.messageDrafts.length) {
      parts.push(
        wrapOwner(
          "message_drafts",
          input.messageDrafts.map((m) => `[${m.date}] status ${m.status.toLowerCase()}: reason "${m.reason}"${m.goal ? `, goal "${m.goal}"` : ""}`).join("\n"),
        ),
      );
    }
    if (!input.replyDrafts.length && !input.conversations.length && !input.messageDrafts.length) {
      parts.push("No linked interactions (comments, conversations or message drafts) are recorded for this lead.");
    }
    parts.push("Write in English.");
    return parts.join("\n\n");
  },
});
