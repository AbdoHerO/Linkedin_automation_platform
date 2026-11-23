import "server-only";

import { z } from "zod";

import { draftComment, draftDirectMessage, triageReplies } from "@/agents/engagement-agent";
import { listCommentDrafts, markCommentPostedManually } from "@/services/comments";
import { createLeadManually, getLead, listLeads, logLeadInteraction, setLeadStatus, updateLead } from "@/services/leads";
import { listMessageDrafts, markMessageSent } from "@/services/messages";
import { markReplyPostedManually } from "@/services/replies";

import { defineTool } from "./define";

const id = z.string().trim().min(1).max(64);
const language = z.enum(["EN", "FR", "AR", "DARIJA"]);
const STATUSES = ["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "INTERESTED", "CONVERTED", "NOT_INTERESTED"] as const;
const SOURCES = ["MANUAL", "CSV_IMPORT", "REPLY_TRIAGE", "INBOX_TRIAGE", "ENGAGEMENT_MONITOR", "CONTENT_PLAN", "OTHER"] as const;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const toDate = (d: string | null | undefined) => (d === undefined ? undefined : d === null ? null : new Date(`${d}T09:00:00Z`));

const DRAFTS_ONLY =
  "LinkedIn does not let apps comment, reply, message or send invitations: these are drafts the owner (or you, outside this app) posts by hand, then marks as posted.";

export const ENGAGEMENT_TOOLS = [
  defineTool({
    name: "suggest_comments",
    policy: "GENERATE_CONTENT",
    title: "Suggest comments on someone's post",
    description: `Two or three comment options in the owner's voice for a post written by someone else (paste its text). ${DRAFTS_ONLY} Uses the AI budget.`,
    scope: "write",
    input: {
      postText: z.string().trim().min(20).max(6000),
      postUrl: z.string().trim().max(2000).nullable().optional(),
      authorName: z.string().trim().max(120).nullable().optional(),
      authorRole: z.string().trim().max(200).nullable().optional(),
      angle: z.string().trim().max(2000).nullable().optional(),
      language,
      optionCount: z.union([z.literal(2), z.literal(3)]).default(2),
    },
    run: (ctx, a) => draftComment({ userId: ctx.userId }, a),
  }),
  defineTool({
    name: "list_comment_drafts",
    title: "List comment drafts",
    description: "Recent comment drafts with their options and whether they were posted.",
    scope: "read",
    input: { limit: z.number().int().min(1).max(50).default(20) },
    run: (ctx, a) => listCommentDrafts(ctx.userId, { take: a.limit }),
  }),
  defineTool({
    name: "mark_comment_posted",
    title: "Mark a comment as posted",
    description: "Record that the comment was posted on LinkedIn by hand.",
    scope: "write",
    input: { commentId: id },
    run: (ctx, a) => markCommentPostedManually(ctx.userId, a.commentId),
  }),
  defineTool({
    name: "suggest_replies",
    policy: "GENERATE_CONTENT",
    title: "Suggest replies to comments on my post",
    description: `Sort the comments under one of the owner's posts by priority (career opportunity first) with two reply options each. Give postId (a published post) or postText. ${DRAFTS_ONLY} Uses the AI budget.`,
    scope: "write",
    input: {
      postId: id.nullable().optional(),
      postText: z.string().max(6000).nullable().optional(),
      threadUrl: z.string().max(2000).nullable().optional(),
      comments: z.array(z.object({ name: z.string().trim().min(1).max(120), role: z.string().max(200).nullable().optional(), text: z.string().trim().min(1).max(3000) })).min(1).max(60),
      language,
    },
    run: (ctx, a) => triageReplies({ userId: ctx.userId }, a),
  }),
  defineTool({
    name: "mark_reply_posted",
    title: "Mark a reply as posted",
    description: "Record that a suggested reply was posted on LinkedIn by hand.",
    scope: "write",
    input: { replyId: id },
    run: (ctx, a) => markReplyPostedManually(ctx.userId, a.replyId),
  }),
  defineTool({
    name: "draft_connection_note",
    policy: "GENERATE_CONTENT",
    title: "Draft a connection note and messages",
    description: `A connection invitation note (under 200 characters) and follow-up messages for one person. purpose: networking, job, referral or other. Link it to someone in People with personId. ${DRAFTS_ONLY} Uses the AI budget.`,
    scope: "write",
    input: {
      recipientName: z.string().trim().min(1).max(120),
      recipientRole: z.string().max(200).nullable().optional(),
      recipientCompany: z.string().max(200).nullable().optional(),
      reason: z.string().max(1500).nullable().optional(),
      goal: z.string().max(1500).nullable().optional(),
      purpose: z.enum(["networking", "job", "referral", "other"]).default("networking"),
      personId: id.nullable().optional(),
      language,
    },
    run: (ctx, { personId, ...a }) => draftDirectMessage({ userId: ctx.userId }, { ...a, leadId: personId ?? null }),
  }),
  defineTool({
    name: "list_message_drafts",
    title: "List message drafts",
    description: "Recent connection notes and message drafts.",
    scope: "read",
    input: { limit: z.number().int().min(1).max(50).default(20) },
    run: (ctx, a) => listMessageDrafts(ctx.userId, a.limit),
  }),
  defineTool({
    name: "mark_message_sent",
    title: "Mark a message as sent",
    description: "Record that the note or message was sent on LinkedIn by hand.",
    scope: "write",
    input: { messageId: id },
    run: (ctx, a) => markMessageSent(ctx.userId, a.messageId),
  }),
  defineTool({
    name: "list_people",
    title: "List people",
    description: "The owner's career network: recruiters, hiring managers, peers, mentors. Filter by search text, status (NEW=worth contacting, CONTACTED, REPLIED=in conversation, INTERESTED=opportunity, CONVERTED, NOT_INTERESTED=not now…), or followUp (due, overdue…).",
    scope: "read",
    input: { search: z.string().max(200).optional(), status: z.enum([...STATUSES, "ALL"]).default("ALL"), limit: z.number().int().min(1).max(200).default(50) },
    run: (ctx, a) => listLeads(ctx.userId, { search: a.search, status: a.status, take: a.limit }),
  }),
  defineTool({
    name: "get_person",
    title: "Get a person",
    description: "One person with notes, interactions, follow-up date and linked drafts.",
    scope: "read",
    input: { personId: id },
    run: (ctx, a) => getLead(ctx.userId, a.personId),
  }),
  defineTool({
    name: "save_person",
    title: "Add or update a person",
    description: "Add someone to People (omit personId) or update them. Dates are YYYY-MM-DD. tagNames creates missing tags.",
    scope: "write",
    input: {
      personId: id.optional(),
      fullName: z.string().trim().min(1).max(120),
      linkedinUrl: z.string().max(500).nullable().optional(),
      company: z.string().max(200).nullable().optional(),
      jobTitle: z.string().max(200).nullable().optional(),
      industry: z.string().max(120).nullable().optional(),
      location: z.string().max(120).nullable().optional(),
      source: z.enum(SOURCES).optional(),
      notes: z.string().max(10_000).nullable().optional(),
      status: z.enum(STATUSES).optional(),
      followUpOn: day.nullable().optional(),
      tagNames: z.array(z.string().max(40)).max(20).optional(),
    },
    async run(ctx, { personId, followUpOn, ...a }) {
      const input = { ...a, followUpAt: toDate(followUpOn) };
      return personId ? updateLead(ctx.userId, personId, input) : createLeadManually(ctx.userId, input);
    },
  }),
  defineTool({
    name: "set_person_status",
    title: "Change a person's status",
    description: "NEW (worth contacting), QUALIFIED, CONTACTED, REPLIED (in conversation), INTERESTED (opportunity), CONVERTED, NOT_INTERESTED (not now).",
    scope: "write",
    input: { personId: id, status: z.enum(STATUSES) },
    async run(ctx, a) {
      await setLeadStatus(ctx.userId, a.personId, a.status);
      return { personId: a.personId, status: a.status };
    },
  }),
  defineTool({
    name: "log_interaction",
    title: "Log an interaction with a person",
    description: "Add a dated note to a person's history (a call, a message you sent, a meeting).",
    scope: "write",
    input: { personId: id, note: z.string().trim().min(1).max(2000), on: day.nullable().optional() },
    run: (ctx, a) => logLeadInteraction(ctx.userId, a.personId, { note: a.note, at: toDate(a.on) ?? null }),
  }),
];
