import "server-only";

import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import fs from "node:fs/promises";
import path from "node:path";

import type { AssetKind, StorageProvider } from "@/generated/prisma/enums";
import { sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { features, isProduction, readEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

/**
 * Asset storage with three backends:
 * - S3-compatible object storage when S3_* is configured (required for large videos).
 * - Local filesystem (`storage/`, git-ignored) in development.
 * - Database (AssetBlob) in production without S3 — limited to 4 MB per file
 *   (Vercel request bodies are capped at ~4.5 MB anyway).
 */

export const DB_STORAGE_LIMIT = 4 * 1024 * 1024;
const LOCAL_ROOT = path.resolve(process.cwd(), "storage");

let s3: S3Client | null = null;
function getS3(): S3Client {
  if (!s3) {
    const endpoint = readEnv("S3_ENDPOINT");
    s3 = new S3Client({
      region: readEnv("S3_REGION") ?? "auto",
      endpoint: endpoint || undefined,
      forcePathStyle: Boolean(endpoint),
      credentials: {
        accessKeyId: readEnv("S3_ACCESS_KEY_ID") ?? "",
        secretAccessKey: readEnv("S3_SECRET_ACCESS_KEY") ?? "",
      },
    });
  }
  return s3;
}

export function selectProvider(sizeBytes: number): StorageProvider {
  if (features.s3()) return "S3";
  if (!isProduction()) return "LOCAL_FS";
  if (sizeBytes > DB_STORAGE_LIMIT) {
    throw new AppError("CONFIG_MISSING", "Files larger than 4 MB need S3-compatible storage (configure S3_* variables).");
  }
  return "DATABASE";
}

function safeName(name: string): string {
  return name.replace(/[^\w.\-]+/g, "_").slice(-120) || "file";
}

export interface SaveAssetInput {
  userId: string;
  kind: AssetKind;
  fileName: string;
  mimeType: string;
  data: Buffer;
  postId?: string | null;
  carouselId?: string | null;
  altText?: string | null;
  title?: string | null;
}

export async function saveAsset(input: SaveAssetInput) {
  const provider = selectProvider(input.data.byteLength);
  const sha256 = sha256Hex(input.data);
  const key = `${input.userId}/${Date.now()}-${sha256.slice(0, 12)}-${safeName(input.fileName)}`;

  if (provider === "S3") {
    await getS3().send(
      new PutObjectCommand({ Bucket: readEnv("S3_BUCKET"), Key: key, Body: input.data, ContentType: input.mimeType }),
    );
  } else if (provider === "LOCAL_FS") {
    const target = path.join(LOCAL_ROOT, key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, input.data);
  }

  return db.postAsset.create({
    data: {
      userId: input.userId,
      postId: input.postId ?? null,
      carouselId: input.carouselId ?? null,
      kind: input.kind,
      storageProvider: provider,
      storageKey: key,
      fileName: input.fileName.slice(0, 200),
      mimeType: input.mimeType,
      sizeBytes: input.data.byteLength,
      sha256,
      altText: input.altText ?? null,
      title: input.title ?? null,
      ...(provider === "DATABASE" ? { blob: { create: { data: new Uint8Array(input.data) } } } : {}),
    },
  });
}

export async function readAssetData(asset: { id: string; storageProvider: StorageProvider; storageKey: string }): Promise<Buffer> {
  if (asset.storageProvider === "S3") {
    const res = await getS3().send(new GetObjectCommand({ Bucket: readEnv("S3_BUCKET"), Key: asset.storageKey }));
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new AppError("NOT_FOUND", "Stored file not found.");
    return Buffer.from(bytes);
  }
  if (asset.storageProvider === "LOCAL_FS") {
    const target = path.resolve(LOCAL_ROOT, asset.storageKey);
    if (!target.startsWith(LOCAL_ROOT)) throw new AppError("FORBIDDEN", "Invalid storage key.");
    return fs.readFile(target);
  }
  const blob = await db.assetBlob.findUnique({ where: { assetId: asset.id } });
  if (!blob) throw new AppError("NOT_FOUND", "Stored file not found.");
  return Buffer.from(blob.data);
}

export async function deleteAssetData(asset: { id: string; storageProvider: StorageProvider; storageKey: string }) {
  if (asset.storageProvider === "S3") {
    await getS3().send(new DeleteObjectCommand({ Bucket: readEnv("S3_BUCKET"), Key: asset.storageKey }));
  } else if (asset.storageProvider === "LOCAL_FS") {
    const target = path.resolve(LOCAL_ROOT, asset.storageKey);
    if (target.startsWith(LOCAL_ROOT)) await fs.rm(target, { force: true });
  }
  // DATABASE blobs are removed with the asset row (cascade).
}

/** Validate uploads by magic bytes, not just the declared MIME type. */
export function sniffMimeType(data: Buffer): string | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 6 && (data.subarray(0, 6).toString("ascii") === "GIF87a" || data.subarray(0, 6).toString("ascii") === "GIF89a")) return "image/gif";
  if (data.length >= 5 && data.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (data.length >= 12 && data.subarray(4, 8).toString("ascii") === "ftyp") return "video/mp4";
  return null;
}
