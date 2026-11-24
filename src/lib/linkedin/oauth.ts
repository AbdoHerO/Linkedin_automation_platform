import { z } from "zod";

import type { OAuthAppCredentials } from "@/lib/config/credentials";
import { linkedinRedirectUri } from "@/lib/env";

import { LINKEDIN_AUTHORIZE_URL, LINKEDIN_INTROSPECT_URL, LINKEDIN_TOKEN_URL, LINKEDIN_USERINFO_URL, getScopes } from "./config";
import { LinkedInApiError, classifyLinkedInError } from "./errors";
import { getFetch, linkedinRequest } from "./http";

/** The LinkedIn developer app used for a call: its client id and secret (from Settings → API keys or the server). */
export type LinkedInApp = Pick<OAuthAppCredentials, "clientId" | "clientSecret">;

/** Official OAuth 2.0 Authorization Code Flow (3-legged). */
export function buildAuthorizationUrl(app: LinkedInApp, state: string, scopes = getScopes()): string {
  const url = new URL(LINKEDIN_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", linkedinRedirectUri());
  url.searchParams.set("state", state);
  url.searchParams.set("scope", scopes.join(" "));
  return url.toString();
}

const tokenResponseSchema = z.object({
  access_token: z.string().min(10),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().optional(),
  refresh_token_expires_in: z.number().int().optional(),
  scope: z.string().optional(),
  id_token: z.string().optional(),
  token_type: z.string().optional(),
});

export interface TokenSet {
  accessToken: string;
  expiresAt: Date;
  refreshToken: string | null;
  refreshTokenExpiresAt: Date | null;
  scopes: string[];
  tokenType: string;
}

async function postForm(url: string, params: Record<string, string>) {
  const fetchFn = getFetch();
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams(params).toString(),
      cache: "no-store",
    });
  } catch {
    throw new LinkedInApiError("NETWORK", "Could not reach LinkedIn.", null, null, true);
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) throw classifyLinkedInError(response.status, data, false);
  return data;
}

export async function exchangeCodeForToken(app: LinkedInApp, code: string, now = new Date()): Promise<TokenSet> {
  const data = await postForm(LINKEDIN_TOKEN_URL, {
    grant_type: "authorization_code",
    code,
    client_id: app.clientId,
    client_secret: app.clientSecret,
    redirect_uri: linkedinRedirectUri(),
  });
  const parsed = tokenResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new LinkedInApiError("UNEXPECTED", "LinkedIn returned an unexpected token response.", null);
  }
  const t = parsed.data;
  return {
    accessToken: t.access_token,
    expiresAt: new Date(now.getTime() + t.expires_in * 1000),
    refreshToken: t.refresh_token ?? null,
    refreshTokenExpiresAt: t.refresh_token_expires_in ? new Date(now.getTime() + t.refresh_token_expires_in * 1000) : null,
    scopes: (t.scope ?? "").split(/[\s,]+/).filter(Boolean),
    tokenType: t.token_type ?? "Bearer",
  };
}

const userInfoSchema = z.object({
  sub: z.string().min(1),
  name: z.string().optional(),
  given_name: z.string().optional(),
  family_name: z.string().optional(),
  picture: z.string().optional(),
  locale: z.union([z.string(), z.object({ country: z.string().optional(), language: z.string().optional() })]).optional(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
});

export interface MemberIdentity {
  sub: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean | null;
  pictureUrl: string | null;
}

/** OpenID Connect userinfo — the authorized member's identity (sub = person id). */
export async function fetchUserInfo(accessToken: string): Promise<MemberIdentity> {
  const res = await linkedinRequest({ method: "GET", url: LINKEDIN_USERINFO_URL, token: accessToken });
  const parsed = userInfoSchema.safeParse(res.data);
  if (!parsed.success) throw new LinkedInApiError("UNEXPECTED", "LinkedIn returned an unexpected identity response.", res.status);
  const u = parsed.data;
  return {
    sub: u.sub,
    name: u.name ?? ([u.given_name, u.family_name].filter(Boolean).join(" ") || null),
    email: u.email ?? null,
    emailVerified: u.email_verified ?? null,
    pictureUrl: u.picture ?? null,
  };
}

const introspectionSchema = z.object({
  active: z.boolean(),
  status: z.string().optional(),
  expires_at: z.number().optional(),
  scope: z.string().optional(),
  client_id: z.string().optional(),
});

export interface Introspection {
  active: boolean;
  status: string;
  expiresAt: Date | null;
  scopes: string[];
}

/** Token introspection (TTL and status) — used by the connection health check. */
export async function introspectToken(app: LinkedInApp, accessToken: string): Promise<Introspection> {
  const data = await postForm(LINKEDIN_INTROSPECT_URL, {
    client_id: app.clientId,
    client_secret: app.clientSecret,
    token: accessToken,
  });
  const parsed = introspectionSchema.safeParse(data);
  if (!parsed.success) throw new LinkedInApiError("UNEXPECTED", "Unexpected introspection response.", null);
  const d = parsed.data;
  return {
    active: d.active,
    status: d.status ?? (d.active ? "active" : "inactive"),
    expiresAt: d.expires_at ? new Date(d.expires_at * 1000) : null,
    scopes: (d.scope ?? "").split(/[\s,]+/).filter(Boolean),
  };
}
