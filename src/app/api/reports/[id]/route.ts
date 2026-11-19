import type { NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http/route-helpers";
import { logger } from "@/lib/logger";
import { getReport, recordReportExport, reportToCsv, reportToJson } from "@/services/analytics";

/** GET /api/reports/:id?format=csv|json — export one of the signed-in owner's reports. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/reports/[id]">) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  const { id } = await ctx.params;
  const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  try {
    const report = await getReport(user.id, id);
    await recordReportExport(user.id, report.id, format);
    const base = `report-${report.type.toLowerCase().replace(/_/g, "-")}-${report.createdAt.toISOString().slice(0, 10)}`;
    const body = format === "csv" ? reportToCsv(report) : reportToJson(report);
    return new Response(body, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.${format}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return jsonError(404, "Not found.");
    logger.error("reports.export_failed", { error });
    return jsonError(500, "Could not export the report.");
  }
}
