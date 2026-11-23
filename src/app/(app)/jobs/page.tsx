import { Suspense } from "react";

import { PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";

import { JobsContent } from "./jobs-content";
import { JobsNav } from "./jobs-nav";

export const metadata = { title: "Jobs" };
// "Find jobs" runs one JSearch call and up to two Claude scoring calls in the same Server Action.
export const maxDuration = 300;

export default function JobsPage({ searchParams }: PageProps<"/jobs">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle title="Jobs" actions={<JobsNav active="pipeline" />} />
          <PageSkeleton rows={5} />
        </div>
      }
    >
      <JobsContent searchParams={searchParams} />
    </Suspense>
  );
}
