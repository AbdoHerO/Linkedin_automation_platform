import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { JobContent } from "./job-content";

export const metadata = { title: "Job" };
// Tailored CV, cover letter and interview prep are written by Claude inside the Server Action.
export const maxDuration = 300;

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <JobContent params={params} />
    </Suspense>
  );
}
