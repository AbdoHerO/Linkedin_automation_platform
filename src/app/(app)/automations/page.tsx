import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { AutomationsContent } from "./automations-content";

export const metadata = { title: "Automations" };
export const maxDuration = 300;

export default function AutomationsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Automations"
        description="Configurable workflows with triggers, steps, approval requirements and execution history. Workflows prepare drafts and requests; they never publish unapproved content, and publish automatically only if you explicitly allow it per workflow."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <AutomationsContent />
      </Suspense>
    </div>
  );
}
