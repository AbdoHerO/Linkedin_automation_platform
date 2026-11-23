import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";
import { SplitSkeleton } from "@/components/engagement/bento";

import { EngagementMonitor } from "./engagement-monitor";
import { PeopleList } from "./people-list";

export const metadata = { title: "People" };
// Reading who engaged with a post and thread follow-ups call Claude from this page's Server Actions.
export const maxDuration = 300;

export default function EngagementPeoplePage({ searchParams }: PageProps<"/engagement/people">) {
  return (
    <div className="space-y-10">
      <Suspense fallback={<PageSkeleton rows={6} />}>
        <PeopleList searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<SplitSkeleton rows={1} />}>
        <EngagementMonitor searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
