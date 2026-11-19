import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { DashboardContent } from "./dashboard-content";

export const metadata = { title: "Overview" };

export default function OverviewPage({ searchParams }: PageProps<"/overview">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Your LinkedIn workspace at a glance: drafts, approvals, publishing, workflows, leads and AI usage."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
