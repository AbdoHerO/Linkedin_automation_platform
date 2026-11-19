/**
 * Self-hosted scheduler: calls the protected dispatcher endpoint on an interval.
 * It replaces Vercel Cron on a VPS (see docker-compose.yml, service `autolink-scheduler`).
 *
 *   DISPATCH_URL          default http://autolink-web:3000/api/cron/dispatch
 *   CRON_SECRET           required; sent as "Authorization: Bearer <CRON_SECRET>"
 *   DISPATCH_INTERVAL_MS  default 30000
 *
 * Plain Node.js (no dependencies) so it runs from the standalone runtime image.
 * Overlapping runs are skipped; the dispatcher itself claims jobs atomically and is idempotent.
 */
const url = process.env.DISPATCH_URL || "http://autolink-web:3000/api/cron/dispatch";
const secret = process.env.CRON_SECRET || "";
const intervalMs = Math.max(10_000, Number(process.env.DISPATCH_INTERVAL_MS) || 30_000);

if (!secret) {
  console.error("CRON_SECRET is not set: the scheduler cannot authenticate to the dispatcher.");
  process.exit(1);
}

let running = false;
let timer;

const now = () => new Date().toISOString();

async function tick() {
  if (running) return;
  running = true;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(290_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(now(), `dispatch failed: HTTP ${res.status}`, body?.error ?? "");
    } else if (body.jobsRun || body.scheduledWorkflowsStarted || body.calendarEventsFired || body.recovered) {
      console.log(now(), JSON.stringify(body));
    }
  } catch (error) {
    console.error(now(), "dispatch request failed:", error instanceof Error ? error.message : error);
  } finally {
    running = false;
  }
}

function stop() {
  clearInterval(timer);
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

console.log(now(), `scheduler started: ${url} every ${intervalMs / 1000}s`);
void tick();
timer = setInterval(tick, intervalMs);
