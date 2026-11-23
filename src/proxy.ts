import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic route protection (no database access here).
 * Real authorization is enforced in the Data Access Layer (src/lib/auth/session.ts)
 * for every page, Server Action and Route Handler.
 */

const PUBLIC_PREFIXES = [
  "/login",
  "/setup",
  "/api/auth",
  "/api/health",
  "/api/cron",
  "/api/mcp", // AI agents: authenticated by a personal access token (Bearer), not a session cookie
  "/invite", // one-time invitation links (multi-user)
  "/_next",
  "/favicon",
];

const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (hasSession) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // /api/assets is excluded so large uploads are not buffered by the proxy; it authenticates itself.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/assets|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
