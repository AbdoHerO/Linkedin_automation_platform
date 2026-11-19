import { defineConfig } from "vitest/config";

/**
 * Two projects:
 * - unit:        pure logic, external APIs mocked, no database.
 * - integration: real PostgreSQL (local embedded server or TEST_DATABASE_URL), external APIs mocked.
 * No automated test ever calls the real LinkedIn or Anthropic APIs.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.ts"],
          setupFiles: ["./tests/setup/unit.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          include: ["tests/integration/**/*.test.ts"],
          setupFiles: ["./tests/setup/integration.ts"],
          globalSetup: ["./tests/setup/integration-global.ts"],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
