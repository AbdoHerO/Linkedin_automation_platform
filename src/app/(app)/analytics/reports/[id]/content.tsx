import { notFound } from "next/navigation";

import { ContentAuditView } from "@/components/analytics/content-audit-view";
import { PerformanceReportView, type PerformanceReportData } from "@/components/analytics/performance-report-view";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { getReport } from "@/services/analytics";
import type { ContentAuditReportData } from "@/services/content-audit";

export async function ReportContent({ params }: { params: PageProps<"/analytics/reports/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let report: Awaited<ReturnType<typeof getReport>>;
  try {
    report = await getReport(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  if (report.type === "CONTENT_AUDIT") {
    return <ContentAuditView report={{ id: report.id, title: report.title, createdAt: report.createdAt, data: report.data as unknown as ContentAuditReportData }} />;
  }
  return (
    <PerformanceReportView
      report={{
        id: report.id,
        title: report.title,
        type: report.type,
        createdAt: report.createdAt,
        summary: report.summary,
        workflowExecutionId: report.workflowExecutionId,
        data: report.data as unknown as PerformanceReportData,
      }}
    />
  );
}
