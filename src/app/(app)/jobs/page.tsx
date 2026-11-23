import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { JobsContent } from "./jobs-content";

export const metadata = { title: "Jobs" };
// "Find jobs" runs one JSearch call and up to two Claude scoring calls in the same Server Action.
export const maxDuration = 300;

export default function JobsPage({ searchParams }: PageProps<"/jobs">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs"
        description="Find jobs that match your CV, see why each one fits (or not), and track your applications. Nothing is ever sent to an employer or to LinkedIn: you apply yourself."
      />
      <Suspense fallback={<PageSkeleton rows={5} />}>
        <JobsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
