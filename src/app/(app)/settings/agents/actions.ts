"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { createApiToken, revokeApiToken, TOKEN_SCOPES } from "@/services/api-tokens";

const createSchema = z.object({
  name: z.string().trim().min(1, "Give the token a name.").max(80),
  scopes: z.array(z.enum(TOKEN_SCOPES)).min(1),
  expiresInDays: z.number().int().min(1).max(3650).nullable(),
});

/** The plain token is returned once; only its hash is stored. */
export async function createTokenAction(input: z.input<typeof createSchema>) {
  return runAction(async (user) => {
    const res = await createApiToken(user.id, createSchema.parse(input));
    return { token: res.token, prefix: res.prefix, scopes: res.scopes };
  });
}

export async function revokeTokenAction(input: { id: string }) {
  return runAction(async (user) => revokeApiToken(user.id, z.object({ id: z.string().min(1).max(64) }).parse(input).id), { message: "Token revoked. Agents using it are disconnected." });
}
