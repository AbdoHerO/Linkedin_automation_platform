"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { db } from "@/lib/db";
import { createFromTemplate, createWorkflow, deleteWorkflow, setAutoPublish, setWorkflowEnabled, setWorkflowPaused, updateWorkflow } from "@/services/workflows/crud";
import { cancelExecution, processExecution, retryExecution, startExecution } from "@/services/workflows/engine";
import { triggerEnabled } from "@/lib/jobs/trigger-client";

const id = z.string().min(1).max(64);
const actionType = z.enum(["GENERATE_IDEAS", "GENERATE_PLAN", "GENERATE_DRAFTS", "HUMANIZE", "AUDIT", "CREATE_DRAFT", "REQUEST_APPROVAL", "SCHEDULE_APPROVED", "PUBLISH", "GENERATE_REPORT", "NOTIFY", "CHECK_CONNECTION"]);
const triggerType = z.enum(["MANUAL", "SCHEDULE", "APPROVED_DRAFT", "CALENDAR_EVENT", "WEEKLY_REPORT", "EXPIRING_CONNECTION", "WORKFLOW_COMPLETED"]);

const workflowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable(),
  triggerType,
  triggerConfig: z.record(z.string(), z.unknown()),
  conditions: z.record(z.string(), z.unknown()),
  steps: z
    .array(
      z.object({
        actionType,
        name: z.string().max(120).nullable().optional(),
        config: z.record(z.string(), z.unknown()),
        onFailure: z.enum(["STOP", "CONTINUE", "RETRY"]),
        maxRetries: z.number().int().min(0).max(5),
      }),
    )
    .min(1)
    .max(20),
});

export async function createFromTemplateAction(input: { key: string }) {
  return runAction(async (user) => {
    const settings = await db.userSettings.findUnique({ where: { userId: user.id }, select: { timezone: true } });
    const wf = await createFromTemplate(user.id, z.string().min(1).max(60).parse(input.key), settings?.timezone ?? "UTC");
    return { id: wf.id };
  }, { refresh: false });
}

export async function createBlankAction() {
  return runAction(async (user) => {
    const wf = await createWorkflow(user.id, {
      name: "New workflow",
      triggerType: "MANUAL",
      steps: [{ actionType: "NOTIFY", config: { title: "Workflow ran" } }],
    });
    return { id: wf.id };
  }, { refresh: false });
}

export async function saveWorkflowAction(input: { workflowId: string; workflow: unknown }) {
  return runAction(async (user) => {
    const data = workflowSchema.parse(input.workflow);
    await updateWorkflow(user.id, id.parse(input.workflowId), {
      ...data,
      triggerConfig: data.triggerConfig as Record<string, unknown>,
      conditions: data.conditions as Record<string, unknown>,
      steps: data.steps.map((s) => ({ ...s, name: s.name ?? null, config: s.config as Record<string, unknown> })),
    });
  }, { message: "Workflow saved." });
}

export async function setEnabledAction(input: { workflowId: string; enabled: boolean }) {
  return runAction(async (user) => setWorkflowEnabled(user.id, id.parse(input.workflowId), z.boolean().parse(input.enabled)), {
    message: input.enabled ? "Workflow enabled." : "Workflow disabled.",
  });
}

export async function setPausedAction(input: { workflowId: string; paused: boolean }) {
  return runAction(async (user) => setWorkflowPaused(user.id, id.parse(input.workflowId), z.boolean().parse(input.paused)), {
    message: input.paused ? "Workflow paused." : "Workflow resumed.",
  });
}

export async function setAutoPublishAction(input: { workflowId: string; allow: boolean; confirmation?: string }) {
  return runAction(async (user) => setAutoPublish(user.id, id.parse(input.workflowId), z.boolean().parse(input.allow), input.confirmation), {
    message: input.allow ? "Automatic publishing enabled for this workflow." : "Automatic publishing disabled.",
  });
}

export async function deleteWorkflowAction(input: { workflowId: string }) {
  return runAction(async (user) => deleteWorkflow(user.id, id.parse(input.workflowId)), { refresh: false, message: "Workflow deleted." });
}

/**
 * Run now. With Trigger.dev the execution is processed in the background; otherwise the first pass
 * runs inline (time-budgeted) and continues through the scheduler / "Process due jobs".
 */
export async function runNowAction(input: { workflowId: string }) {
  return runAction(async (user) => {
    const execution = await startExecution(user.id, id.parse(input.workflowId), { triggerType: "MANUAL", triggeredBy: "USER" });
    if (triggerEnabled()) return { executionId: execution.id, status: "QUEUED" };
    const result = await processExecution(execution.id, { budgetMs: 200_000 });
    return { executionId: execution.id, status: result.status };
  });
}

export async function cancelExecutionAction(input: { executionId: string }) {
  return runAction(async (user) => cancelExecution(user.id, id.parse(input.executionId)), { message: "Cancellation requested." });
}

export async function retryExecutionAction(input: { executionId: string }) {
  return runAction(async (user) => {
    const retry = await retryExecution(user.id, id.parse(input.executionId));
    if (!triggerEnabled()) await processExecution(retry.id, { budgetMs: 200_000 });
    return { executionId: retry.id };
  }, { message: "Retry started." });
}
