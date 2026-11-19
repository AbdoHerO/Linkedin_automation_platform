import type { StepFailurePolicy, WorkflowActionType, WorkflowTriggerType } from "@/generated/prisma/enums";

import type { TriggerConfig, WorkflowConditions } from "./types";

export interface WorkflowTemplate {
  key: string;
  name: string;
  description: string;
  triggerType: WorkflowTriggerType;
  triggerConfig: TriggerConfig;
  conditions: WorkflowConditions;
  steps: Array<{ actionType: WorkflowActionType; name?: string; config: Record<string, unknown>; onFailure?: StepFailurePolicy }>;
}

/** Templates. All are created DISABLED and with allowAutoPublish = false. */
export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    key: "weekly-content-engine",
    name: "Weekly content engine (every Monday)",
    description:
      "Every Monday: 7 ideas → weekly plan → drafts → humanize → audit → approval queue. Pair it with \"Schedule approved drafts\" to schedule after you approve.",
    triggerType: "SCHEDULE",
    triggerConfig: { cron: "0 7 * * 1", timezone: "UTC" },
    conditions: { maxPendingApprovals: 10 },
    steps: [
      { actionType: "GENERATE_IDEAS", config: { count: 7 } },
      { actionType: "GENERATE_PLAN", config: { period: "WEEK", postsPerWeek: 4, startInDays: 0 } },
      { actionType: "GENERATE_DRAFTS", config: { source: "PLAN", max: 7 }, onFailure: "CONTINUE" },
      { actionType: "HUMANIZE", config: { aiRewrite: false } },
      { actionType: "AUDIT", config: {}, onFailure: "CONTINUE" },
      { actionType: "REQUEST_APPROVAL", config: {} },
      { actionType: "NOTIFY", config: { title: "Your weekly drafts are ready", body: "Review them in the Approval Center." } },
    ],
  },
  {
    key: "schedule-approved",
    name: "Schedule approved drafts",
    description:
      "When you approve a draft, schedule it at its calendar time. Requires PUBLISH_POST = Automatic AND this workflow's automatic-publishing switch.",
    triggerType: "APPROVED_DRAFT",
    triggerConfig: {},
    conditions: { requireLinkedInConnected: true },
    steps: [{ actionType: "SCHEDULE_APPROVED", config: { fallbackHourLocal: 8 } }],
  },
  {
    key: "daily-calendar-drafts",
    name: "Draft upcoming calendar slots",
    description: "24 hours before a planned slot without a draft: write, humanize, audit and send it for approval.",
    triggerType: "CALENDAR_EVENT",
    triggerConfig: { leadHours: 24 },
    conditions: { maxPendingApprovals: 10 },
    steps: [
      { actionType: "GENERATE_DRAFTS", config: { source: "TRIGGER_CALENDAR_ITEM", max: 1 } },
      { actionType: "HUMANIZE", config: { aiRewrite: false } },
      { actionType: "AUDIT", config: {}, onFailure: "CONTINUE" },
      { actionType: "REQUEST_APPROVAL", config: {} },
    ],
  },
  {
    key: "weekly-report",
    name: "Weekly performance report",
    description: "Every Monday 08:00: a report from the data that is actually available, then a notification.",
    triggerType: "WEEKLY_REPORT",
    triggerConfig: { cron: "0 8 * * 1", timezone: "UTC" },
    conditions: {},
    steps: [
      { actionType: "GENERATE_REPORT", config: { periodDays: 7 } },
      { actionType: "NOTIFY", config: { title: "Weekly LinkedIn report ready", body: "Open Analytics → Reports." } },
    ],
  },
  {
    key: "connection-expiry",
    name: "LinkedIn connection expiry reminder",
    description: "When the 60-day LinkedIn authorization is about to expire, check it and remind you to reconnect.",
    triggerType: "EXPIRING_CONNECTION",
    triggerConfig: {},
    conditions: {},
    steps: [
      { actionType: "CHECK_CONNECTION", config: {}, onFailure: "CONTINUE" },
      { actionType: "NOTIFY", config: { title: "Reconnect LinkedIn soon", body: "Your LinkedIn authorization expires within 7 days." } },
    ],
  },
];

export function getTemplate(key: string) {
  return WORKFLOW_TEMPLATES.find((t) => t.key === key);
}
