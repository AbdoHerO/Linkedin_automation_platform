import type { NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { redirectTo } from "@/lib/http/route-helpers";
import { STATE_COOKIE, completeAuthorization } from "@/services/linkedin-connection";

/**
 * GET /api/integrations/linkedin/callback — registered as the Authorized redirect URL in the
 * LinkedIn Developer Portal. Validates state (httpOnly cookie + single-use DB record), exchanges the
 * code, retrieves the member identity and stores encrypted tokens.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return redirectTo("/login", { next: "/integrations" });

  const q = request.nextUrl.searchParams;
  const outcome = await completeAuthorization({
    userId: user.id,
    stateFromQuery: q.get("state"),
    stateFromCookie: request.cookies.get(STATE_COOKIE)?.value ?? null,
    code: q.get("code"),
    error: q.get("error"),
    errorDescription: q.get("error_description"),
  });

  let response;
  if (outcome.kind === "connected") {
    response = redirectTo("/integrations", { linkedin: outcome.needsOwnershipConfirmation ? "confirm_ownership" : "connected" });
  } else if (outcome.kind === "cancelled") {
    response = redirectTo("/integrations", { linkedin: "cancelled" });
  } else {
    // Per LinkedIn docs, a state mismatch must be treated as unauthorized (no token exchange happened).
    response = redirectTo("/integrations", { linkedin: "error", code: outcome.code, message: outcome.message });
  }
  response.cookies.set(STATE_COOKIE, "", { path: "/api/integrations/linkedin", maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
