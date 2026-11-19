import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

/**
 * Integration test database:
 * - TEST_DATABASE_URL if provided (CI), otherwise the local embedded server's test database.
 * - If the local server is not running, it is started for the duration of the test run.
 * - Migrations are applied with `prisma migrate deploy` (the same command used in production).
 */
const DEFAULT_URL = "postgresql://postgres:postgres@localhost:54329/linkedin_assistant_test";

async function canConnect(url: string) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? DEFAULT_URL;
  let started: EmbeddedPostgres | null = null;

  if (!(await canConnect(url))) {
    if (process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL is not reachable.");
    const dataDir = path.resolve(".local-db/data");
    started = new EmbeddedPostgres({ databaseDir: dataDir, user: "postgres", password: "postgres", port: 54329, persistent: true, onLog: () => {} });
    if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) await started.initialise();
    await started.start();
    try {
      await started.createDatabase("linkedin_assistant_test");
    } catch {
      // already exists
    }
  }

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: url, DIRECT_DATABASE_URL: "" },
  });
  process.env.TEST_DATABASE_URL = url;

  return async () => {
    if (started) await started.stop();
  };
}
