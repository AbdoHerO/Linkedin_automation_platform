import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { EngagementMonitor } from "./engagement-monitor";
import { PeopleList } from "./people-list";

export const metadata = { title: "People" };
// Reading who engaged with a post and thread follow-ups call Claude from this page's Server Actions.
export const maxDuration = 300;

export default function EngagementPeoplePage({ searchParams }: PageProps<"/engagement/people">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="People"
        description="Recruiters, hiring managers, peers and mentors worth staying in touch with: notes, follow-up dates and connection notes you send yourself."
      />
      <Suspense fallback={<PageSkeleton rows={6} />}>
        <PeopleList searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <EngagementMonitor searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
