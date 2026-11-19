/**
 * Local development scheduler: runs the dispatcher every 30 seconds.
 *   npm run jobs:worker
 * In production use Trigger.dev (recommended) or Vercel Cron / an external cron calling
 * /api/cron/dispatch with the CRON_SECRET bearer token.
 */
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

const INTERVAL_MS = Number(process.env.JOBS_WORKER_INTERVAL_MS ?? 30_000);

async function main() {
  const { dispatchDueJobs } = await import("../src/services/dispatcher");
  console.log(`Job worker started (every ${INTERVAL_MS / 1000}s). Press Ctrl+C to stop.`);
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const summary = await dispatchDueJobs({ workerId: `local-${process.pid}` });
      if (summary.jobsRun || summary.scheduledWorkflowsStarted || summary.calendarEventsFired || summary.recovered) {
        console.log(new Date().toISOString(), JSON.stringify(summary));
      }
    } catch (error) {
      console.error("Dispatch failed:", error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };
  await tick();
  setInterval(tick, INTERVAL_MS);
}

void main();
