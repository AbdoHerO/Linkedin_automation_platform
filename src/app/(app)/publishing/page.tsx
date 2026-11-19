import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { PublishingContent } from "./publishing-content";

export const metadata = { title: "Publishing" };
export const maxDuration = 300;

export default function PublishingPage({ searchParams }: PageProps<"/publishing">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Publishing"
        description="Approved posts, schedules and the full publishing history. Publishing uses the official LinkedIn API on your personal profile only."
      />
      <Suspense fallback={<PageSkeleton rows={5} />}>
        <PublishingContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
