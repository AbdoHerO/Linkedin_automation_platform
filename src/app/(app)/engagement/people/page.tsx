import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { EngagementMonitor } from "./engagement-monitor";

export const metadata = { title: "Engagement Monitor" };
// ICP analysis and thread follow-up drafts call Claude from this page's Server Actions.
export const maxDuration = 300;

export default function EngagementPeoplePage({ searchParams }: PageProps<"/engagement/people">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Engagement Monitor"
        description="See who engaged with your own posts, how they fit your ICP, which comments still need your reply, and when to follow up on threads you joined. Every follow-up is a suggestion you act on yourself — nothing is sent automatically."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <EngagementMonitor searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
