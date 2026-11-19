import { NextResponse } from "next/server";

import { safeEqual } from "@/lib/crypto/hash";
import { readEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { dispatchDueJobs } from "@/services/dispatcher";

export const maxDuration = 300;

/**
 * GET /api/cron/dispatch — protected scheduler entry point for Vercel Cron or any external cron.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is set.
 */
export async function GET(request: Request) {
  const secret = readEnv("CRON_SECRET");
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!provided || !safeEqual(provided, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const summary = await dispatchDueJobs({ workerId: "cron", limit: 10 });
    return NextResponse.json({ ok: true, ...summary }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logger.error("cron.dispatch_failed", { error });
    return NextResponse.json({ ok: false, error: "Dispatch failed." }, { status: 500 });
  }
}
