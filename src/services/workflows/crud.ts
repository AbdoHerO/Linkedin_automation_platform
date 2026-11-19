import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { StepFailurePolicy, WorkflowActionType, WorkflowTriggerType } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";

import { computeNextRun } from "./engine";
import { getTemplate } from "./templates";
import { STEP_CONFIG_SCHEMAS, conditionsSchema, triggerConfigSchema } from "./types";

export interface StepInput {
  actionType: WorkflowActionType;
  name?: string | null;
  config?: Record<string, unknown>;
  onFailure?: StepFailurePolicy;
  maxRetries?: number;
}

export interface WorkflowInput {
  name: string;
  description?: string | null;
  triggerType: WorkflowTriggerType;
  triggerConfig?: Record<string, unknown>;
  conditions?: Record<string, unknown>;
  steps: StepInput[];
}

function validateSteps(steps: StepInput[]) {
  if (!steps.length) throw new AppError("VALIDATION", "A workflow needs at least one step.");
  if (steps.length > 20) throw new AppError("VALIDATION", "A workflow can have at most 20 steps.");
  return steps.map((s, position) => {
    const parsed = STEP_CONFIG_SCHEMAS[s.actionType].safeParse(s.config ?? {});
    if (!parsed.success) {
      throw new AppError("VALIDATION", `Step ${position + 1} (${s.actionType}): ${parsed.error.issues.map((i) => i.message).join(", ")}`);
    }
    return {
      position,
      actionType: s.actionType,
      name: s.name ?? null,
      config: parsed.data as Prisma.InputJsonValue,
      onFailure: s.onFailure ?? "STOP",
      maxRetries: Math.min(Math.max(s.maxRetries ?? 2, 0), 5),
    };
  });
}

function validateTrigger(type: WorkflowTriggerType, config: Record<string, unknown> | undefined) {
  const parsed = triggerConfigSchema.safeParse(config ?? {});
  if (!parsed.success) throw new AppError("VALIDATION", parsed.error.issues.map((i) => i.message).join(", "));
  if (type === "SCHEDULE" && !parsed.data.cron) throw new AppError("VALIDATION", "A scheduled workflow needs a cron expression.");
  if (type === "WORKFLOW_COMPLETED" && !parsed.data.sourceWorkflowId) throw new AppError("VALIDATION", "Choose the workflow that triggers this one.");
  computeNextRun(type, parsed.data); // throws on invalid cron
  return parsed.data;
}

export async function createWorkflow(userId: string, input: WorkflowInput, templateKey?: string) {
  const steps = validateSteps(input.steps);
  const triggerConfig = validateTrigger(input.triggerType, input.triggerConfig);
  const conditions = conditionsSchema.parse(input.conditions ?? {});
  const workflow = await db.automationWorkflow.create({
    data: {
      userId,
      name: input.name.slice(0, 120),
      description: input.description ?? null,
      templateKey: templateKey ?? null,
      triggerType: input.triggerType,
      triggerConfig: triggerConfig as Prisma.InputJsonValue,
      conditions: conditions as Prisma.InputJsonValue,
      enabled: false,
      allowAutoPublish: false,
      steps: { create: steps },
    },
  });
  await audit({ userId, action: "workflow.created", entityType: "AutomationWorkflow", entityId: workflow.id, metadata: { templateKey, trigger: input.triggerType } });
  return workflow;
}

export async function createFromTemplate(userId: string, key: string, timezone?: string) {
  const template = getTemplate(key);
  if (!template) throw notFound("Template");
  const triggerConfig = { ...template.triggerConfig, ...(template.triggerConfig.cron && timezone ? { timezone } : {}) };
  return createWorkflow(
    userId,
    {
      name: template.name,
      description: template.description,
      triggerType: template.triggerType,
      triggerConfig,
      conditions: template.conditions,
      steps: template.steps,
    },
    key,
  );
}

export async function updateWorkflow(userId: string, workflowId: string, input: WorkflowInput) {
  const existing = await db.automationWorkflow.findFirst({ where: { id: workflowId, userId, deletedAt: null } });
  if (!existing) throw notFound("Workflow");
  const running = await db.workflowExecution.findFirst({ where: { workflowId, status: { in: ["QUEUED", "RUNNING"] } } });
  if (running) throw new AppError("CONFLICT", "Wait for the running execution to finish before editing the workflow.");
  const steps = validateSteps(input.steps);
  const triggerConfig = validateTrigger(input.triggerType, input.triggerConfig);
  const conditions = conditionsSchema.parse(input.conditions ?? {});
  await db.$transaction(async (tx) => {
    await tx.workflowStep.deleteMany({ where: { workflowId } });
    await tx.automationWorkflow.update({
      where: { id: workflowId },
      data: {
        name: input.name.slice(0, 120),
        description: input.description ?? null,
        triggerType: input.triggerType,
        triggerConfig: triggerConfig as Prisma.InputJsonValue,
        conditions: conditions as Prisma.InputJsonValue,
        nextRunAt: existing.enabled && existing.status === "ACTIVE" ? computeNextRun(input.triggerType, triggerConfig) : null,
        steps: { create: steps },
      },
    });
    await tx.auditLog.create({ data: { userId, action: "workflow.updated", entityType: "AutomationWorkflow", entityId: workflowId, metadata: { steps: steps.length } } });
  });
}

export async function setWorkflowEnabled(userId: string, workflowId: string, enabled: boolean) {
  const wf = await db.automationWorkflow.findFirst({ where: { id: workflowId, userId, deletedAt: null } });
  if (!wf) throw notFound("Workflow");
  await db.automationWorkflow.update({
    where: { id: workflowId },
    data: { enabled, nextRunAt: enabled && wf.status === "ACTIVE" ? computeNextRun(wf.triggerType, wf.triggerConfig) : null },
  });
  await audit({ userId, action: enabled ? "workflow.enabled" : "workflow.disabled", entityType: "AutomationWorkflow", entityId: workflowId });
}

export async function setWorkflowPaused(userId: string, workflowId: string, paused: boolean) {
  const wf = await db.automationWorkflow.findFirst({ where: { id: workflowId, userId, deletedAt: null } });
  if (!wf) throw notFound("Workflow");
  await db.automationWorkflow.update({
    where: { id: workflowId },
    data: { status: paused ? "PAUSED" : "ACTIVE", nextRunAt: !paused && wf.enabled ? computeNextRun(wf.triggerType, wf.triggerConfig) : null },
  });
  await audit({ userId, action: paused ? "workflow.paused" : "workflow.resumed", entityType: "AutomationWorkflow", entityId: workflowId });
}

/**
 * Automatic publishing for ONE workflow. Must be explicitly enabled by the owner (UI confirmation),
 * and still requires the PUBLISH_POST policy to be AUTOMATIC and every post to be approved.
 */
export async function setAutoPublish(userId: string, workflowId: string, allow: boolean, confirmation?: string) {
  const wf = await db.automationWorkflow.findFirst({ where: { id: workflowId, userId, deletedAt: null } });
  if (!wf) throw notFound("Workflow");
  if (allow && confirmation !== "ENABLE AUTO-PUBLISH") {
    throw new AppError("VALIDATION", 'Type "ENABLE AUTO-PUBLISH" to confirm automatic publishing for this workflow.');
  }
  await db.automationWorkflow.update({ where: { id: workflowId }, data: { allowAutoPublish: allow } });
  await audit({ userId, action: allow ? "workflow.auto_publish_enabled" : "workflow.auto_publish_disabled", entityType: "AutomationWorkflow", entityId: workflowId });
}

export async function deleteWorkflow(userId: string, workflowId: string) {
  const wf = await db.automationWorkflow.findFirst({ where: { id: workflowId, userId, deletedAt: null } });
  if (!wf) throw notFound("Workflow");
  await db.automationWorkflow.update({ where: { id: workflowId }, data: { deletedAt: new Date(), enabled: false, nextRunAt: null } });
  await audit({ userId, action: "workflow.deleted", entityType: "AutomationWorkflow", entityId: workflowId });
}

export async function listWorkflows(userId: string) {
  return db.automationWorkflow.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: "asc" },
    include: {
      steps: { orderBy: { position: "asc" } },
      executions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, createdAt: true, finishedAt: true } },
    },
  });
}

export async function getWorkflow(userId: string, workflowId: string) {
  const wf = await db.automationWorkflow.findFirst({
    where: { id: workflowId, userId, deletedAt: null },
    include: {
      steps: { orderBy: { position: "asc" } },
      executions: { orderBy: { createdAt: "desc" }, take: 25, include: { logs: { orderBy: { createdAt: "asc" }, take: 200 } } },
    },
  });
  if (!wf) throw notFound("Workflow");
  return wf;
}
