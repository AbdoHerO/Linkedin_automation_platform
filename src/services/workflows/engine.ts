import "server-only";

import { Cron } from "croner";

import type { Prisma } from "@/generated/prisma/client";
import type { TriggerSource, WorkflowTriggerType } from "@/generated/prisma/enums";
import { executeStep } from "@/agents/workflow-agent";
import { audit } from "@/lib/audit";
import { randomToken } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { triggerWorkflowExecution } from "@/lib/jobs/trigger-client";
import { logger } from "@/lib/logger";
import { getZonedParts } from "@/lib/time";
import { enqueueJob } from "@/services/jobs";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { notify } from "@/services/notifications";

import { conditionsSchema, triggerConfigSchema, type ExecutionContext } from "./types";

/** Default time budget for one processing pass (fits a 300 s serverless function). */
export const DEFAULT_BUDGET_MS = 240_000;
const STALE_RUNNING_MS = 15 * 60_000;

export function computeNextRun(triggerType: WorkflowTriggerType, triggerConfig: unknown, from = new Date()): Date | null {
  if (triggerType !== "SCHEDULE" && triggerType !== "WEEKLY_REPORT") return null;
  const cfg = triggerConfigSchema.parse(triggerConfig ?? {});
  const pattern = cfg.cron || (triggerType === "WEEKLY_REPORT" ? "0 8 * * 1" : null);
  if (!pattern) return null;
  try {
    const job = new Cron(pattern, { timezone: cfg.timezone || "UTC", paused: true });
    const next = job.nextRun(from);
    job.stop();
    return next ?? null;
  } catch {
    throw new AppError("VALIDATION", `Invalid cron expression "${pattern}".`);
  }
}

async function log(executionId: string, level: "INFO" | "WARN" | "ERROR", message: string, stepPosition?: number, data?: Record<string, unknown>) {
  await db.workflowExecutionLog.create({
    data: { executionId, level, message: message.slice(0, 2000), stepPosition: stepPosition ?? null, data: data as Prisma.InputJsonValue | undefined },
  });
}

export interface StartOptions {
  triggerType: WorkflowTriggerType;
  triggeredBy: TriggerSource;
  idempotencyKey?: string;
  context?: ExecutionContext;
}

/** Create (idempotently) and queue an execution. One active execution per workflow at a time. */
export async function startExecution(userId: string, workflowId: string, opts: StartOptions) {
  const workflow = await db.automationWorkflow.findFirst({ where: { id: workflowId, userId, deletedAt: null }, include: { steps: true } });
  if (!workflow) throw notFound("Workflow");
  if (opts.triggeredBy !== "USER" && (!workflow.enabled || workflow.status !== "ACTIVE")) {
    throw new AppError("CONFLICT", "Workflow is disabled or paused.");
  }
  if (!workflow.steps.length) throw new AppError("VALIDATION", "Add at least one step before running this workflow.");
  if (opts.triggeredBy === "USER") {
    const active = await db.workflowExecution.findFirst({ where: { workflowId, status: { in: ["QUEUED", "RUNNING"] } } });
    if (active) throw new AppError("CONFLICT", "This workflow is already running. Wait for it to finish or cancel it.");
  }
  const key = opts.idempotencyKey ?? `wf:${workflowId}:manual:${randomToken(12)}`;
  let execution = await db.workflowExecution.findUnique({ where: { idempotencyKey: key } });
  if (execution) return execution;
  try {
    execution = await db.workflowExecution.create({
      data: {
        workflowId,
        userId,
        triggerType: opts.triggerType,
        triggeredBy: opts.triggeredBy,
        idempotencyKey: key,
        context: { ...(opts.context ?? {}), trigger: { type: opts.triggerType, ...(opts.context?.trigger ?? {}) } } as Prisma.InputJsonValue,
      },
    });
  } catch {
    const existing = await db.workflowExecution.findUnique({ where: { idempotencyKey: key } });
    if (existing) return existing;
    throw new AppError("CONFLICT", "Could not start the workflow.");
  }
  await log(execution.id, "INFO", `Queued (${opts.triggerType.toLowerCase()} trigger, by ${opts.triggeredBy.toLowerCase()}).`);
  await audit({
    userId,
    actorType: opts.triggeredBy === "USER" ? "USER" : "SYSTEM",
    action: "workflow.execution_queued",
    entityType: "WorkflowExecution",
    entityId: execution.id,
    metadata: { workflowId, trigger: opts.triggerType },
  });
  await queueProcessing(userId, workflowId, execution.id, 0);
  return execution;
}

async function queueProcessing(userId: string, workflowId: string, executionId: string, pass: number) {
  await enqueueJob({
    userId,
    type: "RUN_WORKFLOW",
    runAt: new Date(),
    idempotencyKey: `run-wf:${executionId}:${pass}`,
    payload: { executionId },
    workflowId,
    maxAttempts: 2,
  });
  await triggerWorkflowExecution(executionId, `wf-exec:${executionId}:${pass}`);
}

async function conditionsBlock(userId: string, conditions: unknown): Promise<string | null> {
  const c = conditionsSchema.safeParse(conditions ?? {});
  if (!c.success) return null;
  if (c.data.weekdaysOnly) {
    const settings = await db.userSettings.findUnique({ where: { userId }, select: { timezone: true } });
    const wd = getZonedParts(new Date(), settings?.timezone ?? "UTC").weekday;
    if (wd === 0 || wd === 6) return "weekdays only";
  }
  if (c.data.maxPendingApprovals !== undefined) {
    const pending = await db.approval.count({ where: { userId, status: "PENDING" } });
    if (pending > c.data.maxPendingApprovals) return `${pending} approvals already pending (limit ${c.data.maxPendingApprovals})`;
  }
  if (c.data.requireLinkedInConnected) {
    const status = await getConnectionStatus(userId);
    if (!status.connected) return "LinkedIn is not connected";
  }
  return null;
}

/**
 * Process an execution until done or the time budget runs out (then it re-queues itself).
 * Claiming QUEUED -> RUNNING is atomic, so two workers can never process the same execution.
 */
export async function processExecution(executionId: string, opts: { budgetMs?: number } = {}) {
  const deadline = Date.now() + (opts.budgetMs ?? DEFAULT_BUDGET_MS);
  const staleBefore = new Date(Date.now() - STALE_RUNNING_MS);
  const claimed = await db.workflowExecution.updateMany({
    where: { id: executionId, OR: [{ status: "QUEUED" }, { status: "RUNNING", updatedAt: { lt: staleBefore } }] },
    data: { status: "RUNNING" },
  });
  if (claimed.count !== 1) return { status: "SKIPPED" as const };

  const execution = await db.workflowExecution.findUniqueOrThrow({
    where: { id: executionId },
    include: { workflow: { include: { steps: { orderBy: { position: "asc" } } } } },
  });
  const { workflow } = execution;
  if (!execution.startedAt) await db.workflowExecution.update({ where: { id: executionId }, data: { startedAt: new Date() } });

  if (execution.currentStep === 0 && !(execution.context as ExecutionContext | null)?.progress) {
    const blocked = await conditionsBlock(execution.userId, workflow.conditions);
    if (blocked) {
      await log(executionId, "WARN", `Skipped: condition not met (${blocked}).`);
      await db.workflowExecution.update({ where: { id: executionId }, data: { status: "CANCELLED", finishedAt: new Date(), error: `Condition not met: ${blocked}` } });
      return { status: "CANCELLED" as const };
    }
  }

  let context = (execution.context ?? {}) as ExecutionContext;
  let stepIndex = execution.currentStep;
  const isCancelled = async () =>
    Boolean((await db.workflowExecution.findUnique({ where: { id: executionId }, select: { cancelRequested: true } }))?.cancelRequested);

  try {
    while (stepIndex < workflow.steps.length) {
      if (await isCancelled()) {
        await log(executionId, "WARN", "Cancelled by owner.");
        await db.workflowExecution.update({ where: { id: executionId }, data: { status: "CANCELLED", finishedAt: new Date(), context: context as Prisma.InputJsonValue } });
        return { status: "CANCELLED" as const };
      }
      if (Date.now() > deadline) break;
      const step = workflow.steps[stepIndex];
      await log(executionId, "INFO", `Step ${step.position + 1}: ${step.name ?? step.actionType} started.`, step.position);

      let attempt = 0;
      for (;;) {
        try {
          const result = await executeStep(step.actionType, step.config, {
            userId: execution.userId,
            workflowId: workflow.id,
            executionId,
            stepPosition: step.position,
            allowAutoPublish: workflow.allowAutoPublish && workflow.enabled,
            context,
            deadline,
            log: (level, message, data) => log(executionId, level, message, step.position, data),
            isCancelled,
          });
          context = result.context;
          if (!result.done) {
            await db.workflowExecution.update({
              where: { id: executionId },
              data: { status: "QUEUED", currentStep: stepIndex, context: context as Prisma.InputJsonValue },
            });
            await log(executionId, "INFO", "Time budget reached; continuing in the next pass.", step.position);
            await queueProcessing(execution.userId, workflow.id, executionId, Date.now());
            return { status: "CONTINUING" as const };
          }
          break;
        } catch (error) {
          attempt += 1;
          const message = error instanceof AppError ? error.message : "Unexpected error.";
          if (step.onFailure === "RETRY" && attempt <= step.maxRetries && !(error instanceof AppError && ["POLICY_BLOCKED", "APPROVAL_REQUIRED", "VALIDATION"].includes(error.code))) {
            await log(executionId, "WARN", `Attempt ${attempt} failed: ${message} Retrying.`, step.position);
            await new Promise((r) => setTimeout(r, Math.min(30_000, 2000 * 2 ** attempt)));
            continue;
          }
          if (step.onFailure === "CONTINUE") {
            await log(executionId, "ERROR", `Step failed (continuing): ${message}`, step.position);
            break;
          }
          throw error;
        }
      }
      stepIndex += 1;
      await db.workflowExecution.update({ where: { id: executionId }, data: { currentStep: stepIndex, context: context as Prisma.InputJsonValue } });
      await log(executionId, "INFO", `Step ${step.position + 1} finished.`, step.position);
    }

    if (stepIndex < workflow.steps.length) {
      await db.workflowExecution.update({ where: { id: executionId }, data: { status: "QUEUED", currentStep: stepIndex, context: context as Prisma.InputJsonValue } });
      await queueProcessing(execution.userId, workflow.id, executionId, Date.now());
      return { status: "CONTINUING" as const };
    }

    await db.workflowExecution.update({ where: { id: executionId }, data: { status: "SUCCEEDED", finishedAt: new Date(), context: context as Prisma.InputJsonValue } });
    await db.automationWorkflow.update({ where: { id: workflow.id }, data: { lastRunAt: new Date() } });
    await log(executionId, "INFO", "Execution succeeded.");
    await audit({ userId: execution.userId, actorType: "WORKFLOW", action: "workflow.execution_succeeded", entityType: "WorkflowExecution", entityId: executionId });
    await emitWorkflowEvent(execution.userId, "WORKFLOW_COMPLETED", { sourceWorkflowId: workflow.id, sourceExecutionId: executionId });
    return { status: "SUCCEEDED" as const };
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Unexpected error.";
    if (!(error instanceof AppError)) logger.error("workflow.execution_failed", { executionId, error });
    await db.workflowExecution.update({
      where: { id: executionId },
      data: { status: "FAILED", finishedAt: new Date(), error: message, currentStep: stepIndex, context: context as Prisma.InputJsonValue },
    });
    await log(executionId, "ERROR", `Execution failed: ${message}`);
    await audit({ userId: execution.userId, actorType: "WORKFLOW", action: "workflow.execution_failed", entityType: "WorkflowExecution", entityId: executionId, metadata: { message } });
    await notify(execution.userId, {
      type: "WORKFLOW_FAILED",
      title: `Workflow failed: ${workflow.name}`,
      body: message,
      link: `/automations/${workflow.id}`,
    });
    return { status: "FAILED" as const };
  }
}

export async function cancelExecution(userId: string, executionId: string) {
  const execution = await db.workflowExecution.findFirst({ where: { id: executionId, userId } });
  if (!execution) throw notFound("Execution");
  if (!["QUEUED", "RUNNING", "WAITING_APPROVAL"].includes(execution.status)) throw new AppError("CONFLICT", "This execution is not running.");
  if (execution.status === "QUEUED") {
    await db.workflowExecution.update({ where: { id: executionId }, data: { status: "CANCELLED", cancelRequested: true, finishedAt: new Date() } });
  } else {
    await db.workflowExecution.update({ where: { id: executionId }, data: { cancelRequested: true } });
  }
  await log(executionId, "WARN", "Cancellation requested by owner.");
  await audit({ userId, action: "workflow.execution_cancelled", entityType: "WorkflowExecution", entityId: executionId });
}

/** Retry a failed execution from the failed step, keeping the context of completed steps. */
export async function retryExecution(userId: string, executionId: string) {
  const previous = await db.workflowExecution.findFirst({ where: { id: executionId, userId } });
  if (!previous) throw notFound("Execution");
  if (previous.status !== "FAILED" && previous.status !== "CANCELLED") throw new AppError("CONFLICT", "Only failed or cancelled executions can be retried.");
  const active = await db.workflowExecution.findFirst({ where: { workflowId: previous.workflowId, status: { in: ["QUEUED", "RUNNING"] } } });
  if (active) throw new AppError("CONFLICT", "This workflow is already running.");
  const retry = await db.workflowExecution.create({
    data: {
      workflowId: previous.workflowId,
      userId,
      triggerType: previous.triggerType,
      triggeredBy: "USER",
      idempotencyKey: `wf:${previous.workflowId}:retry:${previous.id}:${previous.attempt + 1}`,
      attempt: previous.attempt + 1,
      parentExecutionId: previous.id,
      currentStep: previous.currentStep,
      context: (previous.context ?? {}) as Prisma.InputJsonValue,
    },
  });
  await log(retry.id, "INFO", `Retry #${retry.attempt} of execution ${previous.id}, resuming at step ${previous.currentStep + 1}.`);
  await audit({ userId, action: "workflow.execution_retried", entityType: "WorkflowExecution", entityId: retry.id, metadata: { previous: previous.id } });
  await queueProcessing(userId, previous.workflowId, retry.id, 0);
  return retry;
}

/** Event-driven triggers: APPROVED_DRAFT, CALENDAR_EVENT, EXPIRING_CONNECTION, WORKFLOW_COMPLETED. */
export async function emitWorkflowEvent(
  userId: string,
  type: "APPROVED_DRAFT" | "CALENDAR_EVENT" | "EXPIRING_CONNECTION" | "WORKFLOW_COMPLETED",
  payload: { postId?: string; approvalId?: string; calendarItemId?: string; accountId?: string; sourceWorkflowId?: string; sourceExecutionId?: string; dedupe?: string },
) {
  const workflows = await db.automationWorkflow.findMany({
    where: { userId, triggerType: type, enabled: true, status: "ACTIVE", deletedAt: null },
  });
  const started: string[] = [];
  for (const wf of workflows) {
    const cfg = triggerConfigSchema.safeParse(wf.triggerConfig ?? {});
    if (type === "WORKFLOW_COMPLETED") {
      if (!cfg.success || cfg.data.sourceWorkflowId !== payload.sourceWorkflowId || wf.id === payload.sourceWorkflowId) continue;
    }
    const ref = payload.approvalId ?? payload.calendarItemId ?? payload.sourceExecutionId ?? `${payload.accountId}:${payload.dedupe ?? ""}`;
    try {
      const execution = await startExecution(userId, wf.id, {
        triggerType: type,
        triggeredBy: "SYSTEM",
        idempotencyKey: `wf:${wf.id}:${type}:${ref}`,
        context: { trigger: { type, postId: payload.postId, approvalId: payload.approvalId, calendarItemId: payload.calendarItemId, sourceExecutionId: payload.sourceExecutionId, accountId: payload.accountId } },
      });
      started.push(execution.id);
    } catch (error) {
      logger.warn("workflow.event_start_failed", { workflowId: wf.id, type, error });
    }
  }
  return started;
}

/** Starts SCHEDULE / WEEKLY_REPORT workflows whose next run is due, then advances nextRunAt. */
export async function startDueScheduledWorkflows(now = new Date()) {
  const due = await db.automationWorkflow.findMany({
    where: { enabled: true, status: "ACTIVE", deletedAt: null, triggerType: { in: ["SCHEDULE", "WEEKLY_REPORT"] }, nextRunAt: { lte: now } },
  });
  for (const wf of due) {
    const slot = wf.nextRunAt!;
    try {
      await startExecution(wf.userId, wf.id, {
        triggerType: wf.triggerType,
        triggeredBy: "SCHEDULE",
        idempotencyKey: `wf:${wf.id}:sched:${slot.toISOString()}`,
      });
    } catch (error) {
      logger.warn("workflow.schedule_start_failed", { workflowId: wf.id, error });
    }
    await db.automationWorkflow.update({ where: { id: wf.id }, data: { nextRunAt: computeNextRun(wf.triggerType, wf.triggerConfig, now) } });
  }
  return due.length;
}

/** Calendar slots without drafts entering a workflow's lead window fire CALENDAR_EVENT. */
export async function emitDueCalendarEvents(now = new Date()) {
  const workflows = await db.automationWorkflow.findMany({
    where: { triggerType: "CALENDAR_EVENT", enabled: true, status: "ACTIVE", deletedAt: null },
  });
  let fired = 0;
  for (const wf of workflows) {
    const cfg = triggerConfigSchema.safeParse(wf.triggerConfig ?? {});
    const leadHours = cfg.success ? (cfg.data.leadHours ?? 24) : 24;
    const items = await db.contentCalendarItem.findMany({
      where: { userId: wf.userId, postId: null, status: "PLANNED", scheduledFor: { gte: now, lte: new Date(now.getTime() + leadHours * 3_600_000) } },
      take: 10,
    });
    for (const item of items) {
      const started = await emitWorkflowEvent(wf.userId, "CALENDAR_EVENT", { calendarItemId: item.id });
      fired += started.length;
    }
  }
  return fired;
}
