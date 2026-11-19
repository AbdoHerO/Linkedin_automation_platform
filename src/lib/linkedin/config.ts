/**
 * LinkedIn API configuration — verified against learn.microsoft.com/linkedin on 2026-11-19:
 * - OAuth 2.0 authorization code flow (/shared/authentication/authorization-code-flow, updated 2026-05-15)
 * - OpenID Connect userinfo (/consumer/integrations/self-serve/sign-in-with-linkedin-v2)
 * - Posts API (/marketing/community-management/shares/posts-api, li-lms-2026-11)
 * - Versioning (/marketing/versioning, updated 2026-11-16)
 */

export const LINKEDIN_AUTHORIZE_URL = "https://www.linkedin.com/oauth/v2/authorization";
export const LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
export const LINKEDIN_INTROSPECT_URL = "https://www.linkedin.com/oauth/v2/introspectToken";
export const LINKEDIN_USERINFO_URL = "https://api.linkedin.com/v2/userinfo";
export const LINKEDIN_REST_BASE = "https://api.linkedin.com/rest";
export const LINKEDIN_V2_BASE = "https://api.linkedin.com/v2";

/** Exactly the scopes the owner's app is authorized for. Nothing extra is ever requested automatically. */
export const DEFAULT_SCOPES = ["openid", "profile", "email", "w_member_social"] as const;

/** Scope needed to create comments/reactions via socialActions (Community Management API). Not granted today. */
export const COMMENT_SCOPE = "w_member_social_feed";

/** Active versions and sunset dates from the Versioning page (fetched 2026-11-19). */
export const KNOWN_API_VERSIONS: Array<{ version: string; sunset: string }> = [
  { version: "202611", sunset: "2027-11-16" },
  { version: "202610", sunset: "2027-10-15" },
  { version: "202609", sunset: "2027-09-15" },
  { version: "202608", sunset: "2027-08-17" },
  { version: "202607", sunset: "2027-07-15" },
  { version: "202606", sunset: "2027-06-15" },
  { version: "202605", sunset: "2027-05-15" },
  { version: "202604", sunset: "2027-04-15" },
  { version: "202603", sunset: "2027-03-16" },
  { version: "202602", sunset: "2027-02-15" },
  { version: "202601", sunset: "2027-01-15" },
];

export const DEFAULT_API_VERSION = "202611";

/** Access tokens are issued with a 60-day lifespan; refresh tokens are only for approved partners. */
export const ACCESS_TOKEN_LIFETIME_DAYS = 60;
export const EXPIRY_WARNING_DAYS = 7;

export function getScopes(): string[] {
  const raw = process.env.LINKEDIN_SCOPES?.trim();
  if (!raw) return [...DEFAULT_SCOPES];
  return raw.split(/[\s,]+/).filter(Boolean);
}

export function getApiVersion(): string {
  const v = process.env.LINKEDIN_API_VERSION?.trim();
  return v && /^\d{6}$/.test(v) ? v : DEFAULT_API_VERSION;
}

export type VersionHealth = { version: string; level: "ok" | "warning" | "expired" | "unknown"; sunset?: string; daysLeft?: number; message: string };

export function versionHealth(version = getApiVersion(), now = new Date()): VersionHealth {
  const known = KNOWN_API_VERSIONS.find((v) => v.version === version);
  if (!known) {
    return {
      version,
      level: "unknown",
      message: `Linkedin-Version ${version} is not in the list verified on 2026-11-19. Check https://learn.microsoft.com/en-us/linkedin/marketing/versioning.`,
    };
  }
  const sunset = new Date(`${known.sunset}T00:00:00Z`);
  const daysLeft = Math.floor((sunset.getTime() - now.getTime()) / 86_400_000);
  if (daysLeft < 0) {
    return { version, level: "expired", sunset: known.sunset, daysLeft, message: `Linkedin-Version ${version} was sunset on ${known.sunset}. Set LINKEDIN_API_VERSION to a current version.` };
  }
  if (daysLeft <= 60) {
    return { version, level: "warning", sunset: known.sunset, daysLeft, message: `Linkedin-Version ${version} sunsets in ${daysLeft} days (${known.sunset}). Plan an update.` };
  }
  return { version, level: "ok", sunset: known.sunset, daysLeft, message: `Linkedin-Version ${version} is supported until ${known.sunset}.` };
}

export function personUrn(sub: string): string {
  return `urn:li:person:${sub}`;
}

/** Documented for ugcPost URNs on the Posts API page; used for share URNs as well (best effort). */
export function postUrlFromUrn(urn: string): string {
  return `https://www.linkedin.com/feed/update/${urn}/`;
}
