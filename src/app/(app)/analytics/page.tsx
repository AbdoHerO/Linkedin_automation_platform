import { Suspense } from "react";

import { AnalyticsNav } from "@/components/analytics/analytics-nav";
import { PageHeader, PageSkeleton } from "@/components/app/states";

import { DashboardContent } from "./dashboard-content";

export const metadata = { title: "Analytics" };

export default function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="What actually happened in your workspace — posts, publishing, workflows and AI usage — plus engagement from the metrics you imported. Nothing is estimated or invented."
      />
      <AnalyticsNav active="dashboard" />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
