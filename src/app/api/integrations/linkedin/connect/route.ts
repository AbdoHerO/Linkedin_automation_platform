import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { redirectTo, secureCookieDefaults } from "@/lib/http/route-helpers";
import { STATE_COOKIE, STATE_TTL_SECONDS, beginAuthorization } from "@/services/linkedin-connection";

/**
 * GET /api/integrations/linkedin/connect?confirm=1[&mode=reconnect]
 * Starts the official OAuth 2.0 Authorization Code Flow. Requires an explicit `confirm=1`
 * (set only by the confirmation dialog in Integrations) — the app never connects on its own.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return redirectTo("/login", { next: "/integrations" });

  const params = request.nextUrl.searchParams;
  if (params.get("confirm") !== "1") {
    return redirectTo("/integrations", { linkedin: "confirmation_required" });
  }
  const purpose = params.get("mode") === "reconnect" ? "RECONNECT" : "CONNECT";
  try {
    const { state, url } = await beginAuthorization(user.id, purpose);
    const response = NextResponse.redirect(url, { status: 303 });
    response.cookies.set(STATE_COOKIE, state, {
      ...secureCookieDefaults(),
      path: "/api/integrations/linkedin",
      maxAge: STATE_TTL_SECONDS,
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Could not start the LinkedIn connection.";
    return redirectTo("/integrations", { linkedin: "error", message });
  }
}
