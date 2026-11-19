/**
 * Re-encrypt stored secrets with the active APP_ENCRYPTION_KEY.
 *
 * Rotation procedure:
 *   1. Generate a new key: node scripts/generate-secrets.mjs --print-new  (use the APP_ENCRYPTION_KEY line)
 *   2. Move the current key to APP_ENCRYPTION_KEY_PREVIOUS, put the new key in APP_ENCRYPTION_KEY.
 *   3. npm run keys:rotate
 *   4. When it reports 0 remaining rows, remove APP_ENCRYPTION_KEY_PREVIOUS.
 */
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const { db } = await import("../src/lib/db");
  const { decryptSecret, encryptSecret, getKeyRing } = await import("../src/lib/crypto/encryption");
  const active = getKeyRing().active.id;
  let rotated = 0;

  const creds = await db.oAuthCredential.findMany({ where: { keyId: { not: active } } });
  for (const c of creds) {
    const access = encryptSecret(decryptSecret(c.accessTokenEnc, `oauth:${c.connectedAccountId}:access`), `oauth:${c.connectedAccountId}:access`);
    const refresh = c.refreshTokenEnc
      ? encryptSecret(decryptSecret(c.refreshTokenEnc, `oauth:${c.connectedAccountId}:refresh`), `oauth:${c.connectedAccountId}:refresh`)
      : null;
    await db.oAuthCredential.update({
      where: { id: c.id },
      data: { accessTokenEnc: access.ciphertext, refreshTokenEnc: refresh?.ciphertext ?? null, keyId: access.keyId },
    });
    rotated += 1;
  }

  const providerCreds = await db.integrationCredential.findMany({ where: { keyId: { not: active } } });
  for (const c of providerCreds) {
    const aad = `integration:${c.integrationId}:${c.name}`;
    const next = encryptSecret(decryptSecret(c.valueEnc, aad), aad);
    await db.integrationCredential.update({ where: { id: c.id }, data: { valueEnc: next.ciphertext, keyId: next.keyId } });
    rotated += 1;
  }

  const remaining =
    (await db.oAuthCredential.count({ where: { keyId: { not: active } } })) +
    (await db.integrationCredential.count({ where: { keyId: { not: active } } }));
  console.log(`Re-encrypted ${rotated} secret(s) with key ${active}. Remaining on old keys: ${remaining}.`);
  await db.$disconnect();
}

main().catch((error) => {
  console.error("Rotation failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
