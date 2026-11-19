import { z } from "zod";

import type { WorkflowActionType, WorkflowTriggerType } from "@/generated/prisma/enums";
import { isValidTimeZone } from "@/lib/time";

const language = z.enum(["EN", "FR", "AR", "DARIJA"]);

/** Per-action configuration schemas (validated on save AND before execution). */
export const STEP_CONFIG_SCHEMAS = {
  GENERATE_IDEAS: z.object({ count: z.number().int().min(1).max(20).default(7), language: language.default("EN") }),
  GENERATE_PLAN: z.object({
    period: z.enum(["WEEK", "MONTH"]).default("WEEK"),
    postsPerWeek: z.number().int().min(1).max(7).default(4),
    startInDays: z.number().int().min(0).max(30).default(0),
    language: language.default("EN"),
  }),
  GENERATE_DRAFTS: z.object({
    source: z.enum(["PLAN", "IDEAS", "TRIGGER_CALENDAR_ITEM"]).default("PLAN"),
    max: z.number().int().min(1).max(14).default(7),
    language: language.default("EN"),
  }),
  HUMANIZE: z.object({ aiRewrite: z.boolean().default(false) }),
  AUDIT: z.object({}).default({}),
  CREATE_DRAFT: z.object({
    idea: z.string().min(5).max(4000),
    language: language.default("EN"),
    category: z.string().optional(),
  }),
  REQUEST_APPROVAL: z.object({}).default({}),
  SCHEDULE_APPROVED: z.object({ fallbackHourLocal: z.number().int().min(0).max(23).default(8) }),
  PUBLISH: z.object({}).default({}),
  GENERATE_REPORT: z.object({ periodDays: z.number().int().min(1).max(90).default(7) }),
  NOTIFY: z.object({ title: z.string().min(1).max(200), body: z.string().max(1000).default("") }),
  CHECK_CONNECTION: z.object({}).default({}),
} satisfies Record<WorkflowActionType, z.ZodType>;

export type StepConfig<A extends WorkflowActionType> = z.infer<(typeof STEP_CONFIG_SCHEMAS)[A]>;

export function parseStepConfig<A extends WorkflowActionType>(action: A, config: unknown): StepConfig<A> {
  return (STEP_CONFIG_SCHEMAS[action] as unknown as z.ZodType<StepConfig<A>>).parse(config ?? {});
}

export const ACTION_INFO: Record<WorkflowActionType, { label: string; description: string; external: boolean; ai: boolean }> = {
  GENERATE_IDEAS: { label: "Generate ideas", description: "Claude proposes specific content ideas from your voice profile and themes.", external: false, ai: true },
  GENERATE_PLAN: { label: "Create content plan", description: "Weekly or monthly plan with calendar slots (li-plan).", external: false, ai: true },
  GENERATE_DRAFTS: { label: "Generate draft posts", description: "Writes drafts for plan slots or ideas (li-post loop).", external: false, ai: true },
  HUMANIZE: { label: "Humanize drafts", description: "Deterministic clean-up + five-check score; optional AI rewrite of flagged lines.", external: false, ai: false },
  AUDIT: { label: "Audit drafts", description: "12-criteria quality review attached to each draft version.", external: false, ai: true },
  CREATE_DRAFT: { label: "Create a draft", description: "Writes one draft from a fixed idea.", external: false, ai: true },
  REQUEST_APPROVAL: { label: "Request approval", description: "Places drafts in the Approval Center.", external: false, ai: false },
  SCHEDULE_APPROVED: { label: "Schedule approved posts", description: "Schedules APPROVED posts at their calendar time. Requires automatic publishing to be explicitly enabled.", external: true, ai: false },
  PUBLISH: { label: "Publish approved posts", description: "Publishes APPROVED posts now. Requires automatic publishing to be explicitly enabled.", external: true, ai: false },
  GENERATE_REPORT: { label: "Generate report", description: "Performance report from the data that is actually available.", external: false, ai: false },
  NOTIFY: { label: "Notify me", description: "In-app notification.", external: false, ai: false },
  CHECK_CONNECTION: { label: "Check LinkedIn connection", description: "Token health and expiry check.", external: false, ai: false },
};

export const TRIGGER_INFO: Record<WorkflowTriggerType, { label: string; description: string }> = {
  MANUAL: { label: "Manual", description: "Runs only when you click Run now." },
  SCHEDULE: { label: "Schedule", description: "Runs on a cron schedule in your timezone." },
  APPROVED_DRAFT: { label: "New approved draft", description: "Runs when you approve a post." },
  CALENDAR_EVENT: { label: "Content calendar event", description: "Runs when a planned slot without a draft is coming up." },
  WEEKLY_REPORT: { label: "Weekly reporting schedule", description: "Runs weekly (default Monday 08:00)." },
  EXPIRING_CONNECTION: { label: "Expiring LinkedIn connection", description: "Runs when the LinkedIn authorization expires within 7 days." },
  WORKFLOW_COMPLETED: { label: "Workflow completion", description: "Runs after another workflow succeeds." },
};

export const triggerConfigSchema = z
  .object({
    cron: z.string().trim().optional(),
    timezone: z.string().optional(),
    leadHours: z.number().int().min(1).max(168).optional(),
    sourceWorkflowId: z.string().optional(),
  })
  .refine((v) => !v.timezone || isValidTimeZone(v.timezone), { message: "Unknown timezone", path: ["timezone"] });

export type TriggerConfig = z.infer<typeof triggerConfigSchema>;

export const conditionsSchema = z.object({
  /** Skip generation when too many drafts already wait for approval (prevents piling up). */
  maxPendingApprovals: z.number().int().min(0).max(100).optional(),
  requireLinkedInConnected: z.boolean().optional(),
  weekdaysOnly: z.boolean().optional(),
});
export type WorkflowConditions = z.infer<typeof conditionsSchema>;

export interface ExecutionContext {
  trigger?: { type: WorkflowTriggerType; postId?: string; approvalId?: string; calendarItemId?: string; sourceExecutionId?: string; accountId?: string };
  ideaIds?: string[];
  planId?: string;
  calendarItemIds?: string[];
  postIds?: string[];
  reportId?: string;
  /** Resumable progress per step position: number of items already processed. */
  progress?: Record<string, number>;
  summary?: Record<string, number | string>;
}
