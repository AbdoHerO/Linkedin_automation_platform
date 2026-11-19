import { connection, NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getBlockingEnvProblems } from "@/lib/env";

/** Without these the app cannot serve anyone safely; everything else degrades per feature. */
const CORE_VARIABLES = new Set(["DATABASE_URL", "AUTH_SECRET", "APP_ENCRYPTION_KEY", "APP_URL"]);

/**
 * Liveness/readiness probe. Reports only booleans and variable NAMES — never values.
 * 200 = database reachable and core configuration valid. Feature credentials that are still missing
 * (Claude, LinkedIn, ...) are listed in `featuresAwaitingConfiguration` without failing the probe.
 */
export async function GET() {
  await connection(); // always answer for the live server, never from a build-time prerender
  const problems = getBlockingEnvProblems().map((p) => p.name);
  const missingConfiguration = problems.filter((name) => CORE_VARIABLES.has(name));
  const featuresAwaitingConfiguration = problems.filter((name) => !CORE_VARIABLES.has(name));
  let database = false;
  try {
    await db.$queryRaw`SELECT 1`;
    database = true;
  } catch {
    database = false;
  }
  const ok = database && missingConfiguration.length === 0;
  return NextResponse.json(
    { ok, database, missingConfiguration, featuresAwaitingConfiguration, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
