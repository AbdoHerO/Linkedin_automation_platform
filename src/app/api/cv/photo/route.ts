import { getCurrentUser } from "@/lib/auth/session";
import { jsonError } from "@/lib/http/route-helpers";
import { getCvPhoto } from "@/services/cv-documents";

/** GET /api/cv/photo — the owner's CV photo (for the preview in Jobs → My CV). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  const photo = await getCvPhoto(user.id);
  if (!photo) return jsonError(404, "No photo.");
  return new Response(new Uint8Array(photo.data), {
    headers: { "Content-Type": photo.mime, "Content-Length": String(photo.data.byteLength), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
