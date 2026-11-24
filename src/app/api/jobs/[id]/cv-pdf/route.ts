import { pdfResponse } from "@/app/api/cv/pdf-response";
import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http/route-helpers";
import { buildJobCvPdf } from "@/services/cv-documents";

/** GET /api/jobs/:id/cv-pdf[?photo=0] — the CV tailored for this job, as a PDF in the standard CV layout. */
export async function GET(request: Request, ctx: RouteContext<"/api/jobs/[id]/cv-pdf">) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  const { id } = await ctx.params;
  try {
    const photo = new URL(request.url).searchParams.get("photo") !== "0";
    const { pdf, fileName } = await buildJobCvPdf(user.id, id, { photo });
    return pdfResponse(pdf, fileName);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return jsonError(404, error.message);
    throw error;
  }
}
