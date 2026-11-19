import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getBlockingEnvProblems } from "@/lib/env";

/** Liveness/readiness probe. Reports only booleans and variable NAMES — never values. */
export async function GET() {
  const missing = getBlockingEnvProblems().map((p) => p.name);
  let database = false;
  try {
    await db.$queryRaw`SELECT 1`;
    database = true;
  } catch {
    database = false;
  }
  const ok = database && missing.length === 0;
  return NextResponse.json(
    { ok, database, missingConfiguration: missing, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
