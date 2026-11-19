import "server-only";

import { stat } from "node:fs/promises";
import path from "node:path";

/**
 * The video guide file. It is not part of the repository or the Docker image (≈100 MB): it sits in the
 * persistent storage volume (`/app/storage` in production, `./storage` locally). See docs/DEPLOYMENT.md § 6.
 */
export const GUIDE_VIDEO_PATH = path.resolve(process.cwd(), "storage", "guide", "tutorial.mp4");

/** Size in bytes, or null when the file is not installed. */
export async function guideVideoSize(): Promise<number | null> {
  try {
    const s = await stat(GUIDE_VIDEO_PATH);
    return s.isFile() ? s.size : null;
  } catch {
    return null;
  }
}
