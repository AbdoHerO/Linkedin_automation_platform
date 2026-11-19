import { FileBarChart, Download } from "lucide-react";
import Link from "next/link";

import { GenerateReportButtons } from "@/components/analytics/run-audit-button";
import { EmptyState } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ReportType } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { listReports } from "@/services/analytics";

const TYPES: Array<{ value: ReportType | "ALL"; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "WEEKLY_PERFORMANCE", label: "Weekly" },
  { value: "MONTHLY_PERFORMANCE", label: "Monthly" },
  { value: "CONTENT_AUDIT", label: "Content audits" },
];

const TYPE_LABEL: Record<string, string> = { WEEKLY_PERFORMANCE: "Weekly", MONTHLY_PERFORMANCE: "Monthly", CONTENT_AUDIT: "Content audit" };

export async function ReportsContent({ searchParams }: { searchParams: PageProps<"/analytics/reports">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const requested = Array.isArray(params.type) ? params.type[0] : params.type;
  const type = TYPES.find((t) => t.value === requested)?.value ?? "ALL";
  const reports = await listReports(user.id, { type: type === "ALL" ? undefined : type, take: 100 });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Report type" className="flex flex-wrap gap-1">
          {TYPES.map((t) => (
            <Link
              key={t.value}
              href={t.value === "ALL" ? "/analytics/reports" : `/analytics/reports?type=${t.value}`}
              aria-current={t.value === type ? "page" : undefined}
              className={cn("rounded-md px-2.5 py-1 text-sm", t.value === type ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <GenerateReportButtons />
      </div>
      {reports.length ? (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Report</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Generated</TableHead>
                <TableHead>
                  <span className="sr-only">Export</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="max-w-md">
                    <Link href={`/analytics/reports/${r.id}`} className="font-medium hover:underline">
                      {r.title}
                    </Link>
                    {r.summary ? <p className="line-clamp-2 text-xs whitespace-normal text-muted-foreground">{r.summary}</p> : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{TYPE_LABEL[r.type] ?? r.type}</Badge>
                    {r.workflowExecutionId ? <span className="ms-1 text-xs text-muted-foreground">workflow</span> : null}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap tabular-nums">
                    {r.periodStart ? r.periodStart.toISOString().slice(0, 10) : "—"} → {r.periodEnd ? r.periodEnd.toISOString().slice(0, 10) : "—"}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap tabular-nums">{r.createdAt.toISOString().slice(0, 16).replace("T", " ")}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" asChild>
                        <a href={`/api/reports/${r.id}?format=csv`} download aria-label={`Download ${r.title} as CSV`}>
                          <Download /> CSV
                        </a>
                      </Button>
                      <Button variant="ghost" size="sm" asChild>
                        <a href={`/api/reports/${r.id}?format=json`} download aria-label={`Download ${r.title} as JSON`}>
                          JSON
                        </a>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          icon={FileBarChart}
          title="No reports yet"
          description="Generate a weekly or monthly report now, enable the weekly-report workflow in Automations, or run a content audit."
        />
      )}
    </div>
  );
}
