import { prismaExtension } from "@trigger.dev/build/extensions/prisma";
import { defineConfig } from "@trigger.dev/sdk";

/**
 * Trigger.dev v4 configuration (optional background job runtime).
 * - Project ref comes from TRIGGER_PROJECT_ID (proj_...). Run `npx trigger.dev@4.8.6 login` once.
 * - Run `npm run db:generate` before `npm run trigger:dev` / `npm run trigger:deploy`
 *   (the Prisma "modern" extension does not run prisma generate).
 * - `react-server` condition: app services import `server-only`, which must resolve to its empty
 *   build outside Next.js.
 * - Tasks need the same server environment variables as the app (DATABASE_URL, ANTHROPIC_API_KEY,
 *   APP_ENCRYPTION_KEY, LINKEDIN_*), configured in the Trigger.dev dashboard. See docs/DEPLOYMENT.md.
 */
export default defineConfig({
  project: process.env.TRIGGER_PROJECT_ID ?? "proj_set_TRIGGER_PROJECT_ID",
  dirs: ["./src/trigger"],
  runtime: "node",
  maxDuration: 900,
  retries: {
    enabledInDev: false,
    default: { maxAttempts: 2, minTimeoutInMs: 5_000, maxTimeoutInMs: 60_000, factor: 2, randomize: true },
  },
  build: {
    conditions: ["react-server"],
    extensions: [prismaExtension({ mode: "modern" })],
  },
});
