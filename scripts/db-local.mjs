#!/usr/bin/env node
/**
 * Local development PostgreSQL server.
 *
 * Runs real PostgreSQL binaries (via the `embedded-postgres` package) with the
 * data directory in `.local-db/` (git-ignored). No Docker or system install is
 * required. This is for LOCAL DEVELOPMENT AND TESTS ONLY — production uses a
 * managed PostgreSQL provider (Neon, etc.) configured through DATABASE_URL.
 *
 * All databases are created with UTF8 encoding and the C locale. (On Windows,
 * initdb would otherwise default to WIN1252, which cannot store Arabic text.)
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
import pg from "pg";

const port = Number(process.env.LOCAL_DB_PORT ?? 54329);
const dataDir = path.resolve(process.env.LOCAL_DB_DIR ?? ".local-db/data");
// Local-only credentials. The server only listens on localhost.
const user = "postgres";
const password = "postgres";
const databases = ["linkedin_assistant", "linkedin_assistant_test"];

const server = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: (message) => {
    const text = String(message ?? "").trim();
    if (text) console.error(`[postgres] ${text}`);
  },
});

async function ensureUtf8Database(admin, name) {
  const existing = await admin.query(
    "SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = $1",
    [name],
  );
  if (existing.rows.length && existing.rows[0].enc === "UTF8") return "ok";

  if (existing.rows.length) {
    // A non-UTF8 database can't store Arabic text. Repair it automatically ONLY if it holds no app users.
    const probe = new pg.Client({ connectionString: `postgresql://${user}:${password}@localhost:${port}/${name}` });
    await probe.connect();
    let users = 0;
    try {
      const r = await probe.query(`SELECT count(*)::int AS n FROM "User"`);
      users = r.rows[0].n;
    } catch {
      users = 0; // schema not migrated yet
    } finally {
      await probe.end();
    }
    if (users > 0 && name !== "linkedin_assistant_test") {
      console.warn(
        `WARNING: database "${name}" uses ${existing.rows[0].enc} encoding and contains data. ` +
          "Arabic text cannot be stored. Export your data, drop the database and run this script again.",
      );
      return "warn";
    }
    await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
    console.log(`Recreating "${name}" with UTF8 encoding (previous encoding: ${existing.rows[0].enc}).`);
  }
  await admin.query(`CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'`);
  return "created";
}

async function main() {
  const initialised = fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (!initialised) {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    console.log(`Initialising a new local PostgreSQL cluster in ${dataDir} ...`);
    await server.initialise();
  }

  await server.start();

  const admin = new pg.Client({ connectionString: `postgresql://${user}:${password}@localhost:${port}/postgres` });
  await admin.connect();
  try {
    for (const name of databases) {
      const result = await ensureUtf8Database(admin, name);
      if (result === "created") console.log(`Database "${name}" ready (UTF8). Run "npm run db:deploy" to apply migrations.`);
    }
  } finally {
    await admin.end();
  }

  console.log("");
  console.log("Local PostgreSQL is running.");
  console.log(`  App database:  postgresql://${user}:${password}@localhost:${port}/${databases[0]}`);
  console.log(`  Test database: postgresql://${user}:${password}@localhost:${port}/${databases[1]}`);
  console.log("Press Ctrl+C to stop.");

  if (process.argv.includes("--once")) {
    await server.stop();
    console.log("Stopped (--once).");
    return;
  }

  const shutdown = async () => {
    console.log("\nStopping local PostgreSQL ...");
    try {
      await server.stop();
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
    await server.stop();
  } catch {
    // ignore
  }
  process.exit(1);
});
