import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/http/route-helpers";
import { readAssetData } from "@/lib/storage";

/** GET /api/assets/:id — streams an owned asset (never public). */
export async function GET(_request: Request, ctx: RouteContext<"/api/assets/[id]">) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  const { id } = await ctx.params;
  const asset = await db.postAsset.findFirst({ where: { id, userId: user.id, deletedAt: null } });
  if (!asset) return jsonError(404, "Not found.");
  const data = await readAssetData(asset);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `inline; filename="${asset.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
