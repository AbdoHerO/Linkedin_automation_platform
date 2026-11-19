import { Suspense } from "react";

import { AnalyticsNav } from "@/components/analytics/analytics-nav";
import { PageHeader, PageSkeleton } from "@/components/app/states";

import { ReportsContent } from "./content";

export const metadata = { title: "Reports" };

export default function ReportsPage({ searchParams }: PageProps<"/analytics/reports">) {
  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="Weekly and monthly performance reports (from workflows or on demand) and saved content audits. Export any report as CSV or JSON." />
      <AnalyticsNav active="reports" />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <ReportsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
