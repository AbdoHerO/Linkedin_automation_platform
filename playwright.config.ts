import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (Chromium).
 *   npx playwright install chromium   # once
 *   npm run test:e2e
 *
 * The web server (tests/e2e/server.mjs) runs `next dev` against a dedicated, freshly emptied
 * database (`linkedin_assistant_e2e`) with throwaway secrets and NO external credentials:
 * nothing can reach LinkedIn or Anthropic, and `.env.local` is never loaded.
 */
const PORT = Number(process.env.E2E_PORT ?? 3200);
const BASE_URL = `http://localhost:${PORT}`;
const AUTH_FILE = "tests/e2e/.auth/owner.json";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // `next dev` compiles each route on first visit, which can take a while on Windows.
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 90_000,
    actionTimeout: 30_000,
  },
  projects: [
    { name: "setup", testMatch: /owner\.setup\.ts/ },
    {
      name: "chromium",
      testMatch: /.*\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: AUTH_FILE },
    },
  ],
  webServer: {
    command: "node tests/e2e/server.mjs",
    url: `${BASE_URL}/api/health`,
    timeout: 300_000,
    // Never reuse a server you started yourself: it would carry your real configuration.
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    env: { E2E_PORT: String(PORT) },
  },
});
