import "server-only";

import { decryptSecret, encryptSecret } from "@/lib/crypto/encryption";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

import { type CredentialName, type CredentialScope } from "./providers";

/**
 * Provider keys and settings managed from the app (Settings → API keys) instead of the server's environment file.
 *
 * Resolution for a user, first match wins:
 *   1. the user's own value ("personal"),
 *   2. the workspace value, shared by every account and set by an owner or admin,
 *   3. the server environment variable of the same name (backward compatible; OPENAI_KEY is an alias).
 *
 * Values are AES-256-GCM ciphertext bound to their owner and name (AAD), decrypted only on the server, and cached
 * for a few seconds per owner. Nothing here ever returns a secret to the browser: the UI gets `hint` only.
 */

export const WORKSPACE = "workspace";
const CACHE_TTL_MS = 15_000;

export type CredentialSource = "personal" | "workspace" | "env";

interface StoredValue {
  value: string;
  hint: string | null;
  updatedAt: Date;
}

const cache = new Map<string, { at: number; values: Map<string, StoredValue> }>();

export function credentialAad(ownerKey: string, name: string): string {
  return `app-credential:${ownerKey}:${name}`;
}

export function ownerKeyFor(scope: CredentialScope, userId: string): string {
  return scope === "workspace" ? WORKSPACE : userId;
}

/** Drop cached values (after a change, and in tests). Other processes pick changes up within CACHE_TTL_MS. */
export function invalidateCredentialCache(ownerKey?: string) {
  if (ownerKey) cache.delete(ownerKey);
  else cache.clear();
}

async function loadOwner(ownerKey: string): Promise<Map<string, StoredValue>> {
  const hit = cache.get(ownerKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.values;
  const values = new Map<string, StoredValue>();
  let rows: Array<{ name: string; valueEnc: string; hint: string | null; updatedAt: Date }>;
  try {
    rows = await db.appCredential.findMany({ where: { ownerKey }, select: { name: true, valueEnc: true, hint: true, updatedAt: true } });
  } catch (error) {
    // The database is unreachable (or not migrated yet): fall back to the environment, do not cache.
    logger.warn("credential store unavailable; using the server environment", { error: (error as Error)?.message });
    return values;
  }
  for (const row of rows) {
    try {
      values.set(row.name, { value: decryptSecret(row.valueEnc, credentialAad(ownerKey, row.name)), hint: row.hint, updatedAt: row.updatedAt });
    } catch {
      logger.warn("a stored credential could not be decrypted (APP_ENCRYPTION_KEY changed?)", { name: row.name, owner: ownerKey === WORKSPACE ? WORKSPACE : "user" });
    }
  }
  cache.set(ownerKey, { at: Date.now(), values });
  return values;
}

function fromEnv(name: CredentialName): string | undefined {
  const read = (n: string) => {
    const v = process.env[n]?.trim();
    return v ? v : undefined;
  };
  return read(name) ?? (name === "OPENAI_API_KEY" ? read("OPENAI_KEY") : undefined);
}

/** The value in effect for this user (or the workspace/environment one when `userId` is null) and where it comes from. */
export async function resolveCredential(name: CredentialName, userId: string | null | undefined): Promise<{ value: string | undefined; source: CredentialSource | null }> {
  if (userId) {
    const own = (await loadOwner(userId)).get(name);
    if (own) return { value: own.value, source: "personal" };
  }
  const shared = (await loadOwner(WORKSPACE)).get(name);
  if (shared) return { value: shared.value, source: "workspace" };
  const env = fromEnv(name);
  return env ? { value: env, source: "env" } : { value: undefined, source: null };
}

export async function getCredential(name: CredentialName, userId: string | null | undefined): Promise<string | undefined> {
  return (await resolveCredential(name, userId)).value;
}

async function all(names: CredentialName[], userId: string | null | undefined): Promise<boolean> {
  const values = await Promise.all(names.map((n) => getCredential(n, userId)));
  return values.every(Boolean);
}

/**
 * Is a provider usable for this user? An OAuth app counts only when its id and secret come from the same place
 * (both personal, both workspace or both environment), so a personal id is never paired with a shared secret.
 */
export const configured = {
  anthropic: (userId: string | null | undefined) => all(["ANTHROPIC_API_KEY"], userId),
  linkedin: async (userId: string | null | undefined) => Boolean(await oauthApp("linkedin", userId)),
  google: async (userId: string | null | undefined) => Boolean(await oauthApp("google", userId)),
  openaiImages: async (userId: string | null | undefined) => ((await getCredential("OPENAI_API_KEY", userId)) ?? "").length >= 20,
  jobSearch: (userId: string | null | undefined) => all(["JSEARCH_API_KEY"], userId),
  apify: (userId: string | null | undefined) => all(["APIFY_TOKEN"], userId),
};

export interface OAuthAppCredentials {
  clientId: string;
  clientSecret: string;
  source: CredentialSource;
}

/** The OAuth app (client id + secret) in effect for this user, taken as a pair from one source. */
export async function oauthApp(provider: "linkedin" | "google", userId: string | null | undefined): Promise<OAuthAppCredentials | null> {
  const idName: CredentialName = provider === "linkedin" ? "LINKEDIN_CLIENT_ID" : "GOOGLE_CLIENT_ID";
  const secretName: CredentialName = provider === "linkedin" ? "LINKEDIN_CLIENT_SECRET" : "GOOGLE_CLIENT_SECRET";
  const owners: Array<[CredentialSource, string]> = [];
  if (userId) owners.push(["personal", userId]);
  owners.push(["workspace", WORKSPACE]);
  for (const [source, ownerKey] of owners) {
    const values = await loadOwner(ownerKey);
    const id = values.get(idName)?.value;
    const secret = values.get(secretName)?.value;
    if (id && secret) return { clientId: id, clientSecret: secret, source };
  }
  const id = fromEnv(idName);
  const secret = fromEnv(secretName);
  return id && secret ? { clientId: id, clientSecret: secret, source: "env" } : null;
}

/** For the settings page: what is stored per scope (hints only) and whether the environment provides it. */
export async function describeCredentials(userId: string): Promise<
  Record<CredentialName, { personal: { hint: string | null; updatedAt: string } | null; workspace: { hint: string | null; updatedAt: string } | null; env: boolean }>
> {
  const [own, shared] = await Promise.all([loadOwner(userId), loadOwner(WORKSPACE)]);
  const names: CredentialName[] = [
    "ANTHROPIC_API_KEY",
    "LINKEDIN_CLIENT_ID",
    "LINKEDIN_CLIENT_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "OPENAI_API_KEY",
    "OPENAI_IMAGE_MODEL",
    "OPENAI_TEXT_MODEL",
    "JSEARCH_API_KEY",
    "APIFY_TOKEN",
  ];
  const view = (v: StoredValue | undefined) => (v ? { hint: v.hint, updatedAt: v.updatedAt.toISOString() } : null);
  return Object.fromEntries(names.map((n) => [n, { personal: view(own.get(n)), workspace: view(shared.get(n)), env: Boolean(fromEnv(n)) }])) as never;
}

/** Last 4 characters of a secret ("…abcd"); the whole value of a non-secret setting. */
export function hintFor(value: string, secret: boolean): string {
  return secret ? `…${value.slice(-4)}` : value;
}

export async function storeCredential(params: { ownerKey: string; userId: string | null; name: CredentialName; value: string; secret: boolean; updatedById: string }) {
  const { ciphertext, keyId } = encryptSecret(params.value, credentialAad(params.ownerKey, params.name));
  const hint = hintFor(params.value, params.secret);
  await db.appCredential.upsert({
    where: { ownerKey_name: { ownerKey: params.ownerKey, name: params.name } },
    create: { ownerKey: params.ownerKey, userId: params.userId, name: params.name, valueEnc: ciphertext, keyId, hint, updatedById: params.updatedById },
    update: { valueEnc: ciphertext, keyId, hint, updatedById: params.updatedById },
  });
  invalidateCredentialCache(params.ownerKey);
  return { hint };
}

/** The decrypted value stored for one owner (a user id or WORKSPACE), without the env fallback. Server only. */
export async function readStoredCredential(ownerKey: string, name: CredentialName): Promise<string | undefined> {
  invalidateCredentialCache(ownerKey);
  return (await loadOwner(ownerKey)).get(name)?.value;
}

export async function deleteCredential(ownerKey: string, name: CredentialName): Promise<boolean> {
  const { count } = await db.appCredential.deleteMany({ where: { ownerKey, name } });
  invalidateCredentialCache(ownerKey);
  return count > 0;
}
