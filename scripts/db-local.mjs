#!/usr/bin/env node
/**
 * Local development PostgreSQL server.
 *
 * Runs real PostgreSQL binaries (via the `embedded-postgres` package) with the
 * data directory in `.local-db/` (git-ignored). No Docker or system install is
 * required. This is for LOCAL DEVELOPMENT AND TESTS ONLY — production uses a
 * managed PostgreSQL provider (Neon, etc.) configured through DATABASE_URL.
 *
 * Usage:
 *   npm run db:local            # start and keep running (Ctrl+C to stop)
 *
 * Connection string printed on start:
 *   postgresql://postgres:postgres@localhost:54329/linkedin_assistant
 */
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_DB_PORT ?? 54329);
const dataDir = path.resolve(process.env.LOCAL_DB_DIR ?? ".local-db/data");
// Local-only credentials. The server only listens on localhost.
const user = "postgres";
const password = "postgres";
const databases = ["linkedin_assistant", "linkedin_assistant_test"];

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  onLog: () => {},
  onError: (message) => {
    const text = String(message ?? "").trim();
    if (text) console.error(`[postgres] ${text}`);
  },
});

async function main() {
  const initialised = fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (!initialised) {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    console.log(`Initialising a new local PostgreSQL cluster in ${dataDir} ...`);
    await pg.initialise();
  }

  await pg.start();

  for (const name of databases) {
    try {
      await pg.createDatabase(name);
      console.log(`Created database "${name}"`);
    } catch (error) {
      if (!/already exists/i.test(String(error))) throw error;
    }
  }

  console.log("");
  console.log("Local PostgreSQL is running.");
  console.log(`  App database:  postgresql://${user}:${password}@localhost:${port}/${databases[0]}`);
  console.log(`  Test database: postgresql://${user}:${password}@localhost:${port}/${databases[1]}`);
  console.log("Press Ctrl+C to stop.");

  if (process.argv.includes("--once")) {
    await pg.stop();
    console.log("Stopped (--once).");
    return;
  }

  const shutdown = async () => {
    console.log("\nStopping local PostgreSQL ...");
    try {
      await pg.stop();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  // Keep the process alive.
  setInterval(() => {}, 1 << 30);
}

main().catch(async (error) => {
  console.error("Failed to start local PostgreSQL:", error);
  try {
    await pg.stop();
  } catch {
    // ignore
  }
  process.exit(1);
});
