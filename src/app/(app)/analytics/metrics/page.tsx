import { Suspense } from "react";

import { AnalyticsNav } from "@/components/analytics/analytics-nav";
import { PageHeader, PageSkeleton } from "@/components/app/states";

import { MetricsContent } from "./content";

export const metadata = { title: "Metrics & imports" };

export default function MetricsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Bring in the numbers LinkedIn shows you: import your analytics export or type metrics per post. Blank means not available — never zero."
      />
      <AnalyticsNav active="metrics" />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <MetricsContent />
      </Suspense>
    </div>
  );
}
