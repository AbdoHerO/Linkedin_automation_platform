import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto/encryption";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

import type { TokenSet } from "./oauth";

/** AAD binds each ciphertext to its account and purpose (a copied ciphertext won't decrypt elsewhere). */
const aad = (accountId: string, kind: "access" | "refresh") => `oauth:${accountId}:${kind}`;

export async function storeTokens(tx: Prisma.TransactionClient, connectedAccountId: string, tokens: TokenSet) {
  const access = encryptSecret(tokens.accessToken, aad(connectedAccountId, "access"));
  const refresh = tokens.refreshToken ? encryptSecret(tokens.refreshToken, aad(connectedAccountId, "refresh")) : null;
  await tx.oAuthCredential.upsert({
    where: { connectedAccountId },
    create: {
      connectedAccountId,
      accessTokenEnc: access.ciphertext,
      refreshTokenEnc: refresh?.ciphertext ?? null,
      tokenType: tokens.tokenType,
      scope: tokens.scopes.join(" "),
      expiresAt: tokens.expiresAt,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      keyId: access.keyId,
    },
    update: {
      accessTokenEnc: access.ciphertext,
      refreshTokenEnc: refresh?.ciphertext ?? null,
      tokenType: tokens.tokenType,
      scope: tokens.scopes.join(" "),
      expiresAt: tokens.expiresAt,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      keyId: access.keyId,
    },
  });
}

/** Decrypts the access token for server-side API calls. Never send the result to the client or logs. */
export async function getAccessToken(connectedAccountId: string, now = new Date()): Promise<string> {
  const credential = await db.oAuthCredential.findUnique({ where: { connectedAccountId } });
  if (!credential) throw new AppError("PERMISSION_RESTRICTED", "LinkedIn is not connected. Connect your account in Integrations.");
  if (credential.expiresAt && credential.expiresAt <= now) {
    throw new AppError("PERMISSION_RESTRICTED", "Your LinkedIn authorization has expired. Reconnect in Integrations.");
  }
  return decryptSecret(credential.accessTokenEnc, aad(connectedAccountId, "access"));
}

export async function deleteTokens(tx: Prisma.TransactionClient, connectedAccountId: string) {
  await tx.oAuthCredential.deleteMany({ where: { connectedAccountId } });
}
