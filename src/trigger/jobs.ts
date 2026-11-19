import { schedules, task } from "@trigger.dev/sdk";

import { dispatchDueJobs, runJobById } from "@/services/dispatcher";
import { processExecution } from "@/services/workflows/engine";

/**
 * Trigger.dev tasks. They call the same services as the cron endpoint and local worker, so the
 * behaviour (policies, approvals, idempotency) is identical in every runtime.
 * Retries are disabled for publishing at the job level: the dispatcher decides (no duplicate posts).
 */

export const runScheduledJob = task({
  id: "run-scheduled-job",
  maxDuration: 600,
  retry: { maxAttempts: 1 },
  run: async (payload: { jobId: string }) => runJobById(payload.jobId),
});

export const processWorkflowExecution = task({
  id: "process-workflow-execution",
  maxDuration: 900,
  retry: { maxAttempts: 1 },
  // Long budget: Trigger.dev is not bound by the serverless request timeout.
  run: async (payload: { executionId: string }) => processExecution(payload.executionId, { budgetMs: 840_000 }),
});

/** Safety-net sweeper: scheduled workflows, calendar events, stale locks, missed delayed runs. */
export const dispatchSweeper = schedules.task({
  id: "dispatch-sweeper",
  cron: "*/10 * * * *",
  maxDuration: 600,
  run: async () => dispatchDueJobs({ workerId: "trigger-sweeper", limit: 10 }),
});
