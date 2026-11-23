import type { NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { redirectTo } from "@/lib/http/route-helpers";
import { completeGoogleAuthorization, GOOGLE_STATE_COOKIE } from "@/services/google-connection";

/**
 * GET /api/integrations/google/callback — the Authorized redirect URI of the Google OAuth client.
 * Validates state (httpOnly cookie + single-use DB record), exchanges the code, checks the gmail.send grant,
 * and stores encrypted tokens.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return redirectTo("/login", { next: "/settings/email" });
  const q = request.nextUrl.searchParams;
  const outcome = await completeGoogleAuthorization({
    userId: user.id,
    stateFromQuery: q.get("state"),
    stateFromCookie: request.cookies.get(GOOGLE_STATE_COOKIE)?.value ?? null,
    code: q.get("code"),
    error: q.get("error"),
  });
  const response =
    outcome.kind === "connected"
      ? redirectTo("/settings/email", { google: "connected" })
      : outcome.kind === "cancelled"
        ? redirectTo("/settings/email", { google: "cancelled" })
        : redirectTo("/settings/email", { google: "error", code: outcome.code, message: outcome.message });
  response.cookies.set(GOOGLE_STATE_COOKIE, "", { path: "/api/integrations/google", maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
