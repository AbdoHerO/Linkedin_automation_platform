import { Suspense } from "react";

import { AnalyticsNav } from "@/components/analytics/analytics-nav";
import { PageHeader, PageSkeleton } from "@/components/app/states";

import { AuditContent } from "./content";

export const metadata = { title: "Content audit" };
// The content audit calls Claude from this page's Server Actions.
export const maxDuration = 300;

export default function AuditPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Content audit (li-audit): which of your posts actually worked, why, and what to stop doing — computed from your own imported metrics."
      />
      <AnalyticsNav active="audit" />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <AuditContent />
      </Suspense>
    </div>
  );
}
