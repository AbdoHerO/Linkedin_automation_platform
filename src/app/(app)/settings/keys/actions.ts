"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { CREDENTIAL_FIELDS } from "@/lib/config/providers";
import { makeProviderPrivate, removeCredential, saveCredential, testProviderKey } from "@/services/credentials";

const names = CREDENTIAL_FIELDS.map((f) => f.name) as [string, ...string[]];
const scope = z.enum(["personal", "workspace"]);

const saveSchema = z.object({
  scope,
  values: z.partialRecord(z.enum(names), z.string().max(1000)),
});

/** Save one or more fields of a provider. Empty fields are left unchanged. Values never come back: hints only. */
export async function saveCredentialsAction(input: z.input<typeof saveSchema>) {
  return runAction(
    async (user) => {
      const parsed = saveSchema.parse(input);
      const entries = Object.entries(parsed.values).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].trim().length > 0);
      if (!entries.length) return { saved: 0 };
      for (const [name, value] of entries) await saveCredential(user, { scope: parsed.scope, name, value });
      return { saved: entries.length };
    },
    { message: "Saved. It is used right away." },
  );
}

export async function removeCredentialAction(input: { scope: "personal" | "workspace"; name: string }) {
  return runAction(async (user) => removeCredential(user, z.object({ scope, name: z.enum(names) }).parse(input)), { message: "Removed." });
}

export async function testCredentialAction(input: { provider: string }) {
  return runAction(async (user) => testProviderKey(user.id, z.object({ provider: z.enum(["anthropic", "openai", "apify"]) }).parse(input).provider), { refresh: false });
}

/** The provider's keys shared with everyone become only mine (owner/admin). */
export async function makePrivateAction(input: { provider: string }) {
  return runAction(async (user) => makeProviderPrivate(user, z.object({ provider: z.enum(["anthropic", "linkedin", "google", "openai", "jsearch", "apify"]) }).parse(input).provider), {
    message: "Done: only you use these keys now.",
  });
}
