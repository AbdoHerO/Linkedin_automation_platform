import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http/route-helpers";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getConnectionStatus, runHealthCheck } from "@/services/linkedin-connection";

/**
 * GET /api/integrations/linkedin/status[?check=1]
 * Connection status without secrets. `check=1` runs a live token introspection (rate limited).
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  try {
    let health: { status: string; detail: string } | null = null;
    if (request.nextUrl.searchParams.get("check") === "1") {
      await enforceRateLimit(`li-health:${user.id}`, 20, 3600, "health checks");
      health = await runHealthCheck(user.id);
    }
    const status = await getConnectionStatus(user.id);
    return NextResponse.json({ ...status, healthCheck: health }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AppError) return jsonError(error.code === "RATE_LIMITED" ? 429 : 400, error.message, error.code);
    return jsonError(500, "Could not read the LinkedIn connection status.");
  }
}
