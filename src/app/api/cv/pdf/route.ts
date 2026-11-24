import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http/route-helpers";
import { buildMasterCvPdf } from "@/services/cv-documents";

import { pdfResponse } from "../pdf-response";

/** GET /api/cv/pdf[?photo=0] — the owner's master CV as a PDF in the standard CV layout. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  try {
    const photo = new URL(request.url).searchParams.get("photo") !== "0";
    const { pdf, fileName } = await buildMasterCvPdf(user.id, { photo });
    return pdfResponse(pdf, fileName);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return jsonError(404, error.message);
    throw error;
  }
}
