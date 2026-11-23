import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { redirectTo, secureCookieDefaults } from "@/lib/http/route-helpers";
import { beginGoogleAuthorization, GOOGLE_STATE_COOKIE, GOOGLE_STATE_TTL_SECONDS } from "@/services/google-connection";

/**
 * GET /api/integrations/google/connect?confirm=1 — starts Google's OAuth consent for Gmail sending.
 * Requires `confirm=1` (set only by the confirmation dialog in Settings → Email): the app never connects on its own.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return redirectTo("/login", { next: "/settings/email" });
  if (new URL(request.url).searchParams.get("confirm") !== "1") return redirectTo("/settings/email", { google: "confirmation_required" });
  try {
    const { state, url } = await beginGoogleAuthorization(user.id);
    const response = NextResponse.redirect(url, { status: 303 });
    response.cookies.set(GOOGLE_STATE_COOKIE, state, { ...secureCookieDefaults(), path: "/api/integrations/google", maxAge: GOOGLE_STATE_TTL_SECONDS });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Could not start the Gmail connection.";
    return redirectTo("/settings/email", { google: "error", message });
  }
}
