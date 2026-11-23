import { Suspense } from "react";

import { ActiveJobsNav, JobsNav } from "./jobs-nav";

export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      {/* The pathname is URL data on /jobs/[id]: prerender the tabs without highlighting, then stream them in. */}
      <Suspense fallback={<JobsNav pathname={null} />}>
        <ActiveJobsNav />
      </Suspense>
      {children}
    </div>
  );
}
