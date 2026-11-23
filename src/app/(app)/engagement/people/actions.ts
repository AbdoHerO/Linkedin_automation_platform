"use server";

import { z } from "zod";

import { summarizeLead } from "@/agents/insights-agent";
import { runAction } from "@/lib/actions";
import {
  createLeadManually,
  createLeadTag,
  deleteLead,
  deleteLeadTag,
  importLeadsCsv,
  logLeadInteraction,
  previewLeadsImport,
  setLeadStatus,
  updateLead,
  updateLeadTag,
  type LeadFormInput,
} from "@/services/leads";

const STATUSES = ["NEW", "QUALIFIED", "CONTACTED", "REPLIED", "INTERESTED", "CONVERTED", "NOT_INTERESTED"] as const;
const SOURCES = ["MANUAL", "CSV_IMPORT", "REPLY_TRIAGE", "INBOX_TRIAGE", "ENGAGEMENT_MONITOR", "CONTENT_PLAN", "OTHER"] as const;

const id = z.string().min(1).max(64);
const day = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")]).optional();
const toDate = (v: string | undefined) => (v ? new Date(`${v}T12:00:00.000Z`) : null);

const leadSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(200),
  linkedinUrl: z.string().trim().max(500).optional(),
  company: z.string().max(200).optional(),
  jobTitle: z.string().max(200).optional(),
  industry: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  source: z.enum(SOURCES).optional(),
  status: z.enum(STATUSES).optional(),
  notes: z.string().max(10_000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  followUpAt: day,
  lastInteractionAt: day,
});

function toLeadInput(data: z.infer<typeof leadSchema>): LeadFormInput {
  return {
    fullName: data.fullName,
    linkedinUrl: data.linkedinUrl || null,
    company: data.company || null,
    jobTitle: data.jobTitle || null,
    industry: data.industry || null,
    location: data.location || null,
    source: data.source,
    status: data.status,
    notes: data.notes || null,
    tagNames: data.tags ?? [],
    followUpAt: toDate(data.followUpAt),
    lastInteractionAt: toDate(data.lastInteractionAt),
  };
}

export async function createLeadAction(input: unknown) {
  return runAction(
    async (user) => {
      const lead = await createLeadManually(user.id, toLeadInput(leadSchema.parse(input)));
      return { id: lead.id };
    },
    { message: "Person saved" },
  );
}

export async function updateLeadAction(leadId: string, input: unknown) {
  return runAction(
    async (user) => {
      const lead = await updateLead(user.id, id.parse(leadId), toLeadInput(leadSchema.parse(input)));
      return { id: lead.id };
    },
    { message: "Person updated" },
  );
}

export async function setLeadStatusAction(leadId: string, status: string) {
  return runAction(async (user) => {
    await setLeadStatus(user.id, id.parse(leadId), z.enum(STATUSES).parse(status));
    return null;
  });
}

export async function deleteLeadAction(leadId: string) {
  return runAction(
    async (user) => {
      await deleteLead(user.id, id.parse(leadId));
      return null;
    },
    { message: "Removed from People" },
  );
}

const interactionSchema = z.object({ note: z.string().trim().min(1, "Describe the interaction").max(2000), at: day });

export async function logInteractionAction(leadId: string, input: unknown) {
  return runAction(
    async (user) => {
      const data = interactionSchema.parse(input);
      await logLeadInteraction(user.id, id.parse(leadId), { note: data.note, at: toDate(data.at) });
      return null;
    },
    { message: "Interaction logged" },
  );
}

const importSchema = z.object({
  csv: z.string().min(1, "Choose or paste a CSV file").max(2 * 1024 * 1024, "The file is larger than 2 MB"),
  dateOrder: z.enum(["MDY", "DMY"]).default("MDY"),
});

export async function previewLeadImportAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = importSchema.parse(input);
      return previewLeadsImport(user.id, data.csv, { dateOrder: data.dateOrder });
    },
    { refresh: false },
  );
}

export async function importLeadsAction(input: unknown) {
  return runAction(async (user) => {
    const data = importSchema.parse(input);
    return importLeadsCsv(user.id, data.csv, { dateOrder: data.dateOrder });
  });
}

const tagSchema = z.object({ name: z.string().trim().min(1, "Tag name is required").max(40), color: z.string().max(20).optional() });

export async function createTagAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = tagSchema.parse(input);
      const tag = await createLeadTag(user.id, data);
      return { id: tag.id };
    },
    { message: "Tag created" },
  );
}

export async function updateTagAction(tagId: string, input: unknown) {
  return runAction(async (user) => {
    const data = tagSchema.partial().parse(input);
    await updateLeadTag(user.id, id.parse(tagId), data);
    return null;
  });
}

export async function deleteTagAction(tagId: string) {
  return runAction(
    async (user) => {
      await deleteLeadTag(user.id, id.parse(tagId));
      return null;
    },
    { message: "Tag deleted" },
  );
}

export async function summarizeLeadAction(leadId: string) {
  return runAction(
    async (user) => {
      await summarizeLead({ userId: user.id }, id.parse(leadId));
      return null;
    },
    { message: "AI summary updated" },
  );
}
