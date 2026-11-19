import "server-only";

import { NextResponse } from "next/server";

import { getAppUrl, isProduction } from "@/lib/env";

/** Same-origin check for state-changing route handlers (CSRF defence in addition to SameSite cookies). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  if (!origin) return fetchSite === "same-origin" || fetchSite === "none" || !isProduction();
  try {
    const appOrigin = new URL(getAppUrl()).origin;
    const reqOrigin = new URL(request.url).origin;
    return origin === appOrigin || origin === reqOrigin;
  } catch {
    return false;
  }
}

export function redirectTo(path: string, params: Record<string, string> = {}) {
  const url = new URL(path, getAppUrl());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return NextResponse.redirect(url, { status: 303 });
}

export function jsonError(status: number, message: string, code?: string) {
  return NextResponse.json({ error: { message, code } }, { status, headers: { "Cache-Control": "no-store" } });
}

export function secureCookieDefaults() {
  return {
    httpOnly: true,
    secure: isProduction() || getAppUrl().startsWith("https://"),
    sameSite: "lax" as const,
  };
}
