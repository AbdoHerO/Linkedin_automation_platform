import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { getCurrentUser } from "@/lib/auth/session";
import { GUIDE_VIDEO_PATH, guideVideoSize } from "@/lib/guide-video";
import { parseByteRange } from "@/lib/http/byte-range";
import { jsonError } from "@/lib/http/route-helpers";

/**
 * GET /api/guide/video — streams the video guide to signed-in users, with byte ranges so the player can seek
 * without downloading the whole file.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");

  const size = await guideVideoSize();
  if (size === null) return jsonError(404, "The video guide is not installed on this server.");

  const range = parseByteRange(request.headers.get("range"), size);
  if (range === "unsatisfiable") {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  const body = Readable.toWeb(createReadStream(GUIDE_VIDEO_PATH, { start, end })) as ReadableStream<Uint8Array>;

  const headers: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  return new Response(body, { status: range ? 206 : 200, headers });
}
