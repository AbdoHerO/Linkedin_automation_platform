import "server-only";

import { z } from "zod";

import { getAppUrl, readEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

/**
 * Google OAuth 2.0 (web server flow) for Gmail sending. Scopes: the user's identity (to show which address is
 * connected) and gmail.send, which can send mail but can never read the mailbox.
 * https://developers.google.com/identity/protocols/oauth2/web-server
 */
export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
export const GOOGLE_SCOPES = ["openid", "email", "profile", GMAIL_SEND_SCOPE] as const;

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const TIMEOUT_MS = 20_000;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
let fetchImpl: FetchLike = (...args) => fetch(...args);

/** Test hook — automated tests replace fetch; no test ever reaches Google. */
export function __setGoogleFetchForTests(fn: FetchLike | null) {
  fetchImpl = fn ?? ((...args) => fetch(...args));
}

export function googleRedirectUri(): string {
  return readEnv("GOOGLE_REDIRECT_URI") ?? `${getAppUrl()}/api/integrations/google/callback`;
}

function requireEnv(name: "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET"): string {
  const value = readEnv(name);
  if (!value) throw new AppError("CONFIG_MISSING", `${name} is not configured.`);
  return value;
}

async function call(url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { ...init, signal: controller.signal, cache: "no-store" });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { status: res.status, body };
  } catch {
    throw new AppError("PROVIDER_UNAVAILABLE", controller.signal.aborted ? "Google did not answer in time. Try again." : "Could not reach Google. Check the server's connection.");
  } finally {
    clearTimeout(timer);
  }
}

export function buildGoogleAuthUrl(state: string, loginHint?: string | null): string {
  const params = new URLSearchParams({
    client_id: requireEnv("GOOGLE_CLIENT_ID"),
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline", // a refresh token, so the app can send later without asking again
    prompt: "consent", // always return a refresh token, also when reconnecting
    include_granted_scopes: "true",
    state,
  });
  if (loginHint) params.set("login_hint", loginHint);
  return `${AUTH_URL}?${params.toString()}`;
}

export interface GoogleTokenSet {
  accessToken: string;
  expiresAt: Date;
  refreshToken: string | null;
  scopes: string[];
  tokenType: string;
}

const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
  token_type: z.string().optional(),
});
const errorSchema = z.object({ error: z.string(), error_description: z.string().optional() });

function toTokenSet(data: unknown, now: Date): GoogleTokenSet {
  const parsed = tokenSchema.safeParse(data);
  if (!parsed.success) throw new AppError("PROVIDER_ERROR", "Google returned an unexpected token response.");
  const t = parsed.data;
  return {
    accessToken: t.access_token,
    expiresAt: new Date(now.getTime() + t.expires_in * 1000),
    refreshToken: t.refresh_token ?? null,
    scopes: (t.scope ?? "").split(/\s+/).filter(Boolean),
    tokenType: t.token_type ?? "Bearer",
  };
}

function form(params: Record<string, string>): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams(params).toString() };
}

export async function exchangeGoogleCode(code: string, now = new Date()): Promise<GoogleTokenSet> {
  const { status, body } = await call(
    TOKEN_URL,
    form({ code, client_id: requireEnv("GOOGLE_CLIENT_ID"), client_secret: requireEnv("GOOGLE_CLIENT_SECRET"), redirect_uri: googleRedirectUri(), grant_type: "authorization_code" }),
  );
  if (status !== 200) {
    const err = errorSchema.safeParse(body);
    throw new AppError("PROVIDER_ERROR", `Google refused the authorization code${err.success ? ` (${err.data.error})` : ""}. Start the connection again.`);
  }
  return toTokenSet(body, now);
}

/** New access token from the refresh token. `revoked` = the user removed access (or it expired): reconnect needed. */
export async function refreshGoogleToken(refreshToken: string, now = new Date()): Promise<GoogleTokenSet | { revoked: true; reason: string }> {
  const { status, body } = await call(
    TOKEN_URL,
    form({ refresh_token: refreshToken, client_id: requireEnv("GOOGLE_CLIENT_ID"), client_secret: requireEnv("GOOGLE_CLIENT_SECRET"), grant_type: "refresh_token" }),
  );
  if (status === 200) return toTokenSet(body, now);
  const err = errorSchema.safeParse(body);
  if (err.success && (err.data.error === "invalid_grant" || err.data.error === "unauthorized_client")) return { revoked: true, reason: err.data.error };
  throw new AppError("PROVIDER_ERROR", `Google could not refresh the Gmail access (HTTP ${status}). Try again later.`);
}

const userInfoSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email(),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
  picture: z.string().optional(),
});
export type GoogleUserInfo = z.infer<typeof userInfoSchema>;

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const { status, body } = await call(USERINFO_URL, { method: "GET", headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  const parsed = userInfoSchema.safeParse(body);
  if (status !== 200 || !parsed.success) throw new AppError("PROVIDER_ERROR", "Google did not return your account identity. Start the connection again.");
  return parsed.data;
}

/** Best effort: tells Google to forget the grant (the user can also remove it at myaccount.google.com/permissions). */
export async function revokeGoogleToken(token: string): Promise<boolean> {
  try {
    const { status } = await call(`${REVOKE_URL}?${new URLSearchParams({ token })}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    return status === 200;
  } catch {
    return false;
  }
}

/** POST to the Gmail API with the user's access token. */
export async function gmailRequest(path: string, accessToken: string, payload: unknown): Promise<{ status: number; body: unknown }> {
  return call(`https://gmail.googleapis.com/gmail/v1/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
}
