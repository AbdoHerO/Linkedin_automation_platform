import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { resolveModel } from "@/lib/ai/model-config";
import { audit } from "@/lib/audit";
import { describeCredentials, getCredential, ownerKeyFor, readStoredCredential, resolveCredential, storeCredential, deleteCredential, WORKSPACE, type CredentialSource } from "@/lib/config/credentials";
import { credentialField, normalizeCredential, PROVIDERS, type CredentialName, type CredentialScope, type ProviderId } from "@/lib/config/providers";
import { db } from "@/lib/db";
import { getAppUrl, readEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isAdminRole } from "@/services/user-admin";

/**
 * Settings → API keys. Each person can store their own keys (they win for that person); an owner or admin can
 * also store workspace keys shared by every account. Values are write-only: only hints come back.
 */

export interface CredentialActor {
  id: string;
}

async function currentRole(userId: string): Promise<string> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, disabledAt: true } });
  if (!user || user.disabledAt) throw new AppError("UNAUTHORIZED", "Sign in again.");
  return user.role;
}

async function assertScope(actor: CredentialActor, scope: CredentialScope) {
  if (scope === "workspace" && !isAdminRole(await currentRole(actor.id))) {
    throw new AppError("FORBIDDEN", "Only the owner or an admin can change the keys shared with everyone. You can add your own key instead.");
  }
}

function fieldOrThrow(name: string) {
  const field = credentialField(name);
  if (!field) throw new AppError("VALIDATION", "Unknown setting.");
  return field;
}

export async function saveCredential(actor: CredentialActor, input: { scope: CredentialScope; name: string; value: string }) {
  const field = fieldOrThrow(input.name);
  await assertScope(actor, input.scope);
  const normalized = normalizeCredential(field, input.value);
  if ("error" in normalized) throw new AppError("VALIDATION", normalized.error);
  const ownerKey = ownerKeyFor(input.scope, actor.id);
  const { hint } = await storeCredential({
    ownerKey,
    userId: input.scope === "workspace" ? null : actor.id,
    name: field.name,
    value: normalized.value,
    secret: field.secret,
    updatedById: actor.id,
  });
  await audit({ userId: actor.id, action: "credential.saved", entityType: "AppCredential", entityId: field.name, metadata: { setting: field.name, scope: input.scope } });
  return { name: field.name, scope: input.scope, hint };
}

export async function removeCredential(actor: CredentialActor, input: { scope: CredentialScope; name: string }) {
  const field = fieldOrThrow(input.name);
  await assertScope(actor, input.scope);
  const removed = await deleteCredential(ownerKeyFor(input.scope, actor.id), field.name);
  if (removed) await audit({ userId: actor.id, action: "credential.removed", entityType: "AppCredential", entityId: field.name, metadata: { setting: field.name, scope: input.scope } });
  return { removed };
}

/**
 * "Make it private": the provider's keys shared with everyone become the acting owner/admin's own keys, and the
 * shared copies are deleted. Values are decrypted and re-encrypted on the server (the encryption is bound to the
 * owner), never shown. A personal value the actor already has wins and is kept. A shared value that cannot be
 * decrypted is left untouched rather than lost. Other accounts stop using these keys at once.
 */
export async function makeProviderPrivate(actor: CredentialActor, providerId: string) {
  await assertScope(actor, "workspace");
  const provider = PROVIDERS.find((p) => p.id === providerId);
  if (!provider) throw new AppError("VALIDATION", "Unknown provider.");
  let moved = 0;
  let kept = 0;
  for (const field of provider.fields) {
    const shared = await readStoredCredential(WORKSPACE, field.name);
    if (shared === undefined) continue;
    const own = await readStoredCredential(actor.id, field.name);
    if (own === undefined) {
      await storeCredential({ ownerKey: actor.id, userId: actor.id, name: field.name, value: shared, secret: field.secret, updatedById: actor.id });
      moved += 1;
    } else {
      kept += 1;
    }
    await deleteCredential(WORKSPACE, field.name);
  }
  if (!moved && !kept) throw new AppError("VALIDATION", `There is no ${provider.name} key shared with everyone.`);
  await audit({ userId: actor.id, action: "credential.made_private", entityType: "AppCredential", entityId: provider.id, metadata: { provider: provider.id, moved, kept } });
  return { provider: provider.id, moved, kept };
}

export interface FieldOverview {
  name: CredentialName;
  label: string;
  secret: boolean;
  required: boolean;
  placeholder: string;
  personal: { hint: string | null; updatedAt: string } | null;
  workspace: { hint: string | null; updatedAt: string } | null;
  env: boolean;
  /** Where the value in effect for this person comes from. */
  source: CredentialSource | null;
}

export interface ProviderOverview {
  id: ProviderId;
  name: string;
  purpose: string;
  without: string;
  optional: boolean;
  paid: boolean;
  testable: boolean;
  getKeyUrl: string;
  getKeySteps: string[];
  callbackUrl: string | null;
  fields: FieldOverview[];
  /** Every required field has a value in effect for this person. */
  ready: boolean;
  /** Where the required values in effect come from (null when not ready). */
  source: CredentialSource | null;
}

export function callbackUrl(provider: ProviderId): string | null {
  if (provider === "linkedin") return readEnv("LINKEDIN_REDIRECT_URI") ?? `${getAppUrl()}/api/integrations/linkedin/callback`;
  if (provider === "google") return readEnv("GOOGLE_REDIRECT_URI") ?? `${getAppUrl()}/api/integrations/google/callback`;
  return null;
}

export async function getCredentialsOverview(userId: string): Promise<{ canManageWorkspace: boolean; providers: ProviderOverview[] }> {
  const [role, stored] = await Promise.all([currentRole(userId), describeCredentials(userId)]);
  const providers: ProviderOverview[] = [];
  for (const p of PROVIDERS) {
    const fields: FieldOverview[] = [];
    for (const f of p.fields) {
      const s = stored[f.name];
      fields.push({
        name: f.name,
        label: f.label,
        secret: f.secret,
        required: f.required,
        placeholder: f.placeholder,
        personal: s.personal,
        workspace: s.workspace,
        env: s.env,
        source: (await resolveCredential(f.name, userId)).source,
      });
    }
    const required = fields.filter((f) => f.required);
    const ready = required.every((f) => f.source);
    providers.push({
      id: p.id,
      name: p.name,
      purpose: p.purpose,
      without: p.without,
      optional: p.optional,
      paid: p.paid,
      testable: p.testable,
      getKeyUrl: p.getKeyUrl,
      getKeySteps: p.getKeySteps,
      callbackUrl: callbackUrl(p.id),
      fields,
      ready,
      source: ready ? (required[0]?.source ?? null) : null,
    });
  }
  return { canManageWorkspace: isAdminRole(role), providers };
}

/** A free, read-only check of the key in effect for this person (no tokens generated, no quota used). */
export async function testProviderKey(userId: string, provider: ProviderId): Promise<{ ok: boolean; message: string }> {
  await enforceRateLimit(`credential-test:${userId}`, 20, 10 * 60, "key checks");
  const timeout = AbortSignal.timeout(20_000);
  try {
    if (provider === "anthropic") {
      const key = await getCredential("ANTHROPIC_API_KEY", userId);
      if (!key) return { ok: false, message: "No Claude key yet." };
      const model = resolveModel(null);
      try {
        await new Anthropic({ apiKey: key, maxRetries: 1, timeout: 20_000 }).models.retrieve(model);
        return { ok: true, message: `The key works (model ${model} is available).` };
      } catch (error) {
        if (error instanceof Anthropic.AuthenticationError) return { ok: false, message: "Anthropic rejected this key." };
        if (error instanceof Anthropic.PermissionDeniedError) return { ok: false, message: "This key is not allowed to use the API (check billing or the workspace)." };
        if (error instanceof Anthropic.NotFoundError) return { ok: true, message: `The key works, but model ${model} is not available to it.` };
        return { ok: false, message: "Could not reach Anthropic. Try again." };
      }
    }
    if (provider === "openai") {
      const key = await getCredential("OPENAI_API_KEY", userId);
      if (!key) return { ok: false, message: "No OpenAI key yet." };
      const res = await fetch("https://api.openai.com/v1/models?limit=1", { headers: { Authorization: `Bearer ${key}` }, signal: timeout, cache: "no-store" });
      if (res.ok) return { ok: true, message: "The key works." };
      return { ok: false, message: res.status === 401 ? "OpenAI rejected this key." : `OpenAI answered HTTP ${res.status}.` };
    }
    if (provider === "apify") {
      const token = await getCredential("APIFY_TOKEN", userId);
      if (!token) return { ok: false, message: "No Apify token yet." };
      const res = await fetch("https://api.apify.com/v2/users/me", { headers: { Authorization: `Bearer ${token}` }, signal: timeout, cache: "no-store" });
      if (res.ok) return { ok: true, message: "The token works." };
      return { ok: false, message: res.status === 401 ? "Apify rejected this token." : `Apify answered HTTP ${res.status}.` };
    }
    return { ok: false, message: "This provider is checked when you connect it." };
  } catch {
    return { ok: false, message: "The check timed out or the provider could not be reached. Try again." };
  }
}

export { WORKSPACE };
