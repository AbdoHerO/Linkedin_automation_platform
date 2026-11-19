import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Authenticated encryption at rest for secrets (OAuth tokens, provider credentials).
 *
 * Algorithm: AES-256-GCM, 96-bit random IV, 128-bit auth tag.
 * Format:    enc:v1:<keyId>:<iv b64url>:<tag b64url>:<ciphertext b64url>
 *
 * Key rotation:
 * - APP_ENCRYPTION_KEY is the active key (encrypts + decrypts).
 * - APP_ENCRYPTION_KEY_PREVIOUS (comma-separated) are decrypt-only keys kept during rotation.
 * - `keyId` (first 8 hex chars of SHA-256 of the key) is stored with every ciphertext, so
 *   `npm run keys:rotate` can re-encrypt rows still using an old key.
 */

const PREFIX = "enc";
const VERSION = "v1";

export interface EncryptionKey {
  id: string;
  key: Buffer;
}

export class EncryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionError";
  }
}

export function deriveKeyId(key: Buffer): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 8);
}

export function parseKey(material: string): EncryptionKey {
  const key = Buffer.from(material.trim(), "base64");
  if (key.length !== 32) {
    throw new EncryptionError("Encryption key must be 32 bytes (base64-encoded).");
  }
  return { id: deriveKeyId(key), key };
}

export interface KeyRing {
  active: EncryptionKey;
  all: Map<string, EncryptionKey>;
}

export function buildKeyRing(activeMaterial: string | undefined, previousMaterial?: string): KeyRing {
  if (!activeMaterial) {
    throw new EncryptionError("APP_ENCRYPTION_KEY is not configured.");
  }
  const active = parseKey(activeMaterial);
  const all = new Map<string, EncryptionKey>([[active.id, active]]);
  for (const part of (previousMaterial ?? "").split(",").map((p) => p.trim()).filter(Boolean)) {
    const k = parseKey(part);
    if (!all.has(k.id)) all.set(k.id, k);
  }
  return { active, all };
}

let cachedRing: KeyRing | null = null;
let cachedMaterial: string | null = null;

export function getKeyRing(): KeyRing {
  const material = `${process.env.APP_ENCRYPTION_KEY ?? ""}|${process.env.APP_ENCRYPTION_KEY_PREVIOUS ?? ""}`;
  if (!cachedRing || cachedMaterial !== material) {
    cachedRing = buildKeyRing(process.env.APP_ENCRYPTION_KEY, process.env.APP_ENCRYPTION_KEY_PREVIOUS);
    cachedMaterial = material;
  }
  return cachedRing;
}

const b64url = (buf: Buffer) => buf.toString("base64url");
const fromB64url = (s: string) => Buffer.from(s, "base64url");

export function encryptWith(ring: KeyRing, plaintext: string, aad?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", ring.active.key, iv);
  if (aad) cipher.setAAD(Buffer.from(aad, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, VERSION, ring.active.id, b64url(iv), b64url(tag), b64url(ciphertext)].join(":");
}

export function decryptWith(ring: KeyRing, payload: string, aad?: string): string {
  const parts = payload.split(":");
  if (parts.length !== 6 || parts[0] !== PREFIX || parts[1] !== VERSION) {
    throw new EncryptionError("Unrecognized ciphertext format.");
  }
  const [, , keyId, ivPart, tagPart, dataPart] = parts;
  const key = ring.all.get(keyId);
  if (!key) {
    throw new EncryptionError(
      "Ciphertext was encrypted with an unknown key. Add the old key to APP_ENCRYPTION_KEY_PREVIOUS.",
    );
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", key.key, fromB64url(ivPart));
    if (aad) decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(fromB64url(tagPart));
    return Buffer.concat([decipher.update(fromB64url(dataPart)), decipher.final()]).toString("utf8");
  } catch {
    throw new EncryptionError("Decryption failed (wrong key or tampered data).");
  }
}

export function keyIdOf(payload: string): string | null {
  const parts = payload.split(":");
  return parts.length === 6 ? parts[2] : null;
}

/** Encrypt with the active APP_ENCRYPTION_KEY. `aad` binds the ciphertext to a context (e.g. a row id). */
export function encryptSecret(plaintext: string, aad?: string): { ciphertext: string; keyId: string } {
  const ring = getKeyRing();
  return { ciphertext: encryptWith(ring, plaintext, aad), keyId: ring.active.id };
}

export function decryptSecret(payload: string, aad?: string): string {
  return decryptWith(getKeyRing(), payload, aad);
}

export function needsReencryption(payload: string): boolean {
  return keyIdOf(payload) !== getKeyRing().active.id;
}
