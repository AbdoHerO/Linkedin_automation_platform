import "server-only";

import { tasks } from "@trigger.dev/sdk";

import { features } from "@/lib/env";
import { logger } from "@/lib/logger";

/**
 * Optional Trigger.dev dispatch. When TRIGGER_SECRET_KEY is configured, jobs are also pushed to
 * Trigger.dev (delayed runs with idempotency keys). The database job table remains the source of
 * truth, so the cron endpoint / local worker can always pick up anything Trigger.dev misses.
 */
export function triggerEnabled(): boolean {
  return features.trigger();
}

export async function triggerScheduledJob(jobId: string, runAt: Date, idempotencyKey: string): Promise<string | null> {
  if (!triggerEnabled()) return null;
  try {
    const handle = await tasks.trigger(
      "run-scheduled-job",
      { jobId },
      { delay: runAt > new Date() ? runAt : undefined, idempotencyKey, idempotencyKeyTTL: "30d" },
    );
    return handle.id;
  } catch (error) {
    logger.warn("trigger.dispatch_failed", { jobId, error });
    return null;
  }
}

export async function triggerWorkflowExecution(executionId: string, idempotencyKey: string): Promise<string | null> {
  if (!triggerEnabled()) return null;
  try {
    const handle = await tasks.trigger("process-workflow-execution", { executionId }, { idempotencyKey, idempotencyKeyTTL: "1d" });
    return handle.id;
  } catch (error) {
    logger.warn("trigger.workflow_dispatch_failed", { executionId, error });
    return null;
  }
}
