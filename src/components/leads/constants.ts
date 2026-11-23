import type { Tone } from "@/components/app/kit";
import type { LeadSource, LeadStatus } from "@/generated/prisma/enums";

/**
 * Client-safe constants for People (the Lead model; mirrors src/services/leads.ts). The enum values
 * stay as stored; only the labels speak about a career network instead of a sales pipeline.
 */

export const LEAD_STATUS_OPTIONS: Array<{ value: LeadStatus; label: string }> = [
  { value: "NEW", label: "New" },
  { value: "QUALIFIED", label: "Worth contacting" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "REPLIED", label: "Replied" },
  { value: "INTERESTED", label: "In conversation" },
  { value: "CONVERTED", label: "Opportunity" },
  { value: "NOT_INTERESTED", label: "Not now" },
];

/** One tone per status, the same everywhere: opportunity green, in conversation violet (follow-up due is orange). */
export const LEAD_STATUS_TONES: Record<LeadStatus, Tone> = {
  NEW: "blue",
  QUALIFIED: "teal",
  CONTACTED: "slate",
  REPLIED: "pink",
  INTERESTED: "violet",
  CONVERTED: "green",
  NOT_INTERESTED: "slate",
};

export function statusTone(status: string): Tone {
  return LEAD_STATUS_TONES[status as LeadStatus] ?? "slate";
}

export const LEAD_SOURCE_OPTIONS: Array<{ value: LeadSource; label: string }> = [
  { value: "MANUAL", label: "Added by you" },
  { value: "CSV_IMPORT", label: "CSV import" },
  { value: "REPLY_TRIAGE", label: "Replies" },
  { value: "INBOX_TRIAGE", label: "Messages" },
  { value: "ENGAGEMENT_MONITOR", label: "Engaged with your post" },
  { value: "CONTENT_PLAN", label: "Content plan" },
  { value: "OTHER", label: "Other" },
];

export const FOLLOW_UP_OPTIONS = [
  { value: "due", label: "Follow-up due" },
  { value: "upcoming", label: "Next 7 days" },
  { value: "none", label: "No follow-up set" },
] as const;

export const TAG_COLOR_CLASSES: Record<string, { badge: string; dot: string }> = {
  slate: { badge: "bg-slate-500/15 text-slate-700 dark:text-slate-300", dot: "bg-slate-500" },
  red: { badge: "bg-red-500/15 text-red-700 dark:text-red-300", dot: "bg-red-500" },
  orange: { badge: "bg-orange-500/15 text-orange-700 dark:text-orange-300", dot: "bg-orange-500" },
  amber: { badge: "bg-amber-500/15 text-amber-800 dark:text-amber-300", dot: "bg-amber-500" },
  green: { badge: "bg-green-500/15 text-green-700 dark:text-green-300", dot: "bg-green-500" },
  emerald: { badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", dot: "bg-emerald-500" },
  teal: { badge: "bg-teal-500/15 text-teal-700 dark:text-teal-300", dot: "bg-teal-500" },
  sky: { badge: "bg-sky-500/15 text-sky-700 dark:text-sky-300", dot: "bg-sky-500" },
  blue: { badge: "bg-blue-500/15 text-blue-700 dark:text-blue-300", dot: "bg-blue-500" },
  indigo: { badge: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300", dot: "bg-indigo-500" },
  violet: { badge: "bg-violet-500/15 text-violet-700 dark:text-violet-300", dot: "bg-violet-500" },
  pink: { badge: "bg-pink-500/15 text-pink-700 dark:text-pink-300", dot: "bg-pink-500" },
};

export const TAG_COLOR_NAMES = Object.keys(TAG_COLOR_CLASSES);

/** "Write connection note" reuses the DM assistant in Messages, with this person filled in. */
export function connectionNoteHref(leadId: string): string {
  return `/engagement/messages?tab=dm&person=${encodeURIComponent(leadId)}`;
}

export function statusLabel(status: string): string {
  return LEAD_STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status;
}

export function sourceLabel(source: string): string {
  return LEAD_SOURCE_OPTIONS.find((s) => s.value === source)?.label ?? source;
}

/** Deterministic date display (UTC calendar day) — identical on server and client renders. */
export function formatDay(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function formatDateTime(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** "YYYY-MM-DD" for <input type="date"> values. */
export function toDateInput(value: Date | string | null | undefined): string {
  return formatDay(value) ?? "";
}

/** Form state for the lead dialog (plain module so Server Components can build it too). */
export interface LeadFormValues {
  fullName: string;
  linkedinUrl: string;
  company: string;
  jobTitle: string;
  industry: string;
  location: string;
  source: string;
  status: string;
  notes: string;
  tags: string[];
  followUpAt: string;
  lastInteractionAt: string;
}

export function leadToFormValues(lead: {
  fullName: string;
  linkedinUrl: string | null;
  company: string | null;
  jobTitle: string | null;
  industry: string | null;
  location: string | null;
  source: string;
  status: string;
  notes: string | null;
  tags: Array<{ name: string }>;
  followUpAt: Date | string | null;
  lastInteractionAt: Date | string | null;
}): LeadFormValues {
  return {
    fullName: lead.fullName,
    linkedinUrl: lead.linkedinUrl ?? "",
    company: lead.company ?? "",
    jobTitle: lead.jobTitle ?? "",
    industry: lead.industry ?? "",
    location: lead.location ?? "",
    source: lead.source,
    status: lead.status,
    notes: lead.notes ?? "",
    tags: lead.tags.map((t) => t.name),
    followUpAt: toDateInput(lead.followUpAt),
    lastInteractionAt: toDateInput(lead.lastInteractionAt),
  };
}
