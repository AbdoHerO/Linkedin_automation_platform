#!/usr/bin/env node
/**
 * End-to-end test server (started by Playwright's `webServer`).
 *
 * 1. Makes sure the local PostgreSQL server is reachable (starts the embedded one if needed).
 * 2. Creates the dedicated E2E database (UTF8), applies migrations and TRUNCATES it.
 * 3. Starts `next dev` with an isolated, test-only environment:
 *    - NODE_ENV=test, so Next.js does NOT load `.env.local` (your real secrets never reach tests);
 *    - throwaway AUTH_SECRET / APP_ENCRYPTION_KEY generated for this run only;
 *    - no Anthropic / LinkedIn / Trigger.dev / Apify credentials, so no external call is possible.
 *
 * Safety: refuses to truncate any database whose name does not contain "e2e".
 */
import { spawn, execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import pg from "pg";

const PORT = Number(process.env.E2E_PORT ?? 3200);
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/linkedin_assistant_e2e";

const dbUrl = new URL(DATABASE_URL);
const dbName = dbUrl.pathname.replace(/^\//, "");
if (!/e2e/i.test(dbName)) {
  console.error(`[e2e] Refusing to use database "${dbName}": its name must contain "e2e" because it is truncated on every run.`);
  process.exit(1);
}

async function canConnect(url) {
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

const adminUrl = new URL(DATABASE_URL);
adminUrl.pathname = "/postgres";

let embedded = null;
if (!(await canConnect(adminUrl.toString()))) {
  if (process.env.E2E_DATABASE_URL) {
    console.error("[e2e] E2E_DATABASE_URL is not reachable.");
    process.exit(1);
  }
  console.log("[e2e] Local PostgreSQL is not running — starting the embedded server for this run.");
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const dataDir = path.resolve(".local-db/data");
  embedded = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port: Number(dbUrl.port || 54329),
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) await embedded.initialise();
  await embedded.start();
}

// 2. Database: create (UTF8) → migrate → truncate.
const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
if (!exists.rowCount) {
  await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, "")}" ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
  console.log(`[e2e] Created database ${dbName}.`);
}
await admin.end();

execSync("npx prisma migrate deploy", {
  stdio: "pipe",
  env: { ...process.env, DATABASE_URL, DIRECT_DATABASE_URL: "" },
});

const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();
const tables = await client.query(
  "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
);
if (tables.rowCount) {
  await client.query(`TRUNCATE TABLE ${tables.rows.map((r) => `"${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}
await client.end();
console.log(`[e2e] Database ${dbName} migrated and emptied.`);

// 3. Next.js with a test-only environment.
const secret = () => randomBytes(32).toString("base64");
const env = {
  ...process.env,
  NODE_ENV: "test",
  DATABASE_URL,
  DIRECT_DATABASE_URL: "",
  AUTH_SECRET: secret(),
  AUTH_TRUST_HOST: "true",
  APP_ENCRYPTION_KEY: secret(),
  APP_ENCRYPTION_KEY_PREVIOUS: "",
  APP_URL: `http://localhost:${PORT}`,
  CRON_SECRET: secret(),
  SETUP_TOKEN: "",
  // Blank on purpose (also guards against variables exported in your shell).
  ANTHROPIC_API_KEY: "",
  ANTHROPIC_MODEL: "",
  LINKEDIN_CLIENT_ID: "",
  LINKEDIN_CLIENT_SECRET: "",
  LINKEDIN_REDIRECT_URI: "",
  TRIGGER_SECRET_KEY: "",
  TRIGGER_PROJECT_ID: "",
  APIFY_TOKEN: "",
  OPENAI_API_KEY: "",
  OPENAI_KEY: "",
  JSEARCH_API_KEY: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  PUBLORA_API_KEY: "",
  S3_ENDPOINT: "",
  S3_BUCKET: "",
  S3_ACCESS_KEY_ID: "",
  S3_SECRET_ACCESS_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
};

const nextBin = path.resolve("node_modules/next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "dev", "--port", String(PORT)], { env, stdio: "inherit" });

let stopping = false;
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  if (child.exitCode === null) {
    // `next dev` runs the server in a child process: stop the whole tree (Windows keeps orphans alive).
    if (process.platform === "win32") {
      try {
        execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: "ignore" });
      } catch {
        // already gone
      }
    } else {
      child.kill("SIGTERM");
    }
  }
  if (embedded) await embedded.stop().catch(() => {});
  process.exit(code);
}
child.on("exit", (code) => shutdown(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => shutdown(0));
