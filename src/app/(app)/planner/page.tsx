import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { PlannerContent } from "./planner-content";

export const metadata = { title: "Content Planner" };
export const maxDuration = 300;

export default function PlannerPage({ searchParams }: PageProps<"/planner">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Content Planner"
        description="The weekly control room (li-plan): what to post, which angle and hook, and who to engage with. Posting times come from your settings or the documented li-plan default — never invented."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <PlannerContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
