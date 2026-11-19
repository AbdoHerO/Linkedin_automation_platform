import type { NextRequest } from "next/server";

import type { LeadSource, LeadStatus } from "@/generated/prisma/enums";
import { getCurrentUser } from "@/lib/auth/session";
import { jsonError } from "@/lib/http/route-helpers";
import { logger } from "@/lib/logger";
import { exportLeadsCsv, LEAD_SOURCES, LEAD_STATUSES, type FollowUpFilter } from "@/services/leads";

/**
 * GET /api/leads/export — the signed-in owner's leads as CSV (same filters as the Leads page).
 * Cells are CSV-escaped and protected against formula injection (see csvCell).
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  const q = request.nextUrl.searchParams;
  const status = q.get("status") ?? "";
  const source = q.get("source") ?? "";
  const followUp = q.get("followUp") ?? "";
  const tag = (q.get("tag") ?? "").slice(0, 40);
  const search = (q.get("q") ?? "").slice(0, 200);
  try {
    const { csv } = await exportLeadsCsv(user.id, {
      status: (LEAD_STATUSES as string[]).includes(status) ? (status as LeadStatus) : "ALL",
      source: (LEAD_SOURCES as string[]).includes(source) ? (source as LeadSource) : "ALL",
      followUp: ["due", "upcoming", "none"].includes(followUp) ? (followUp as FollowUpFilter) : "ALL",
      tag: tag || "ALL",
      search: search || undefined,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="leads-${stamp}.csv"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("leads.export_failed", { error });
    return jsonError(500, "Could not export leads.");
  }
}
