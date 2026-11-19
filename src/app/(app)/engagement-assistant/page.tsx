import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { EngagementContent } from "./content";

export const metadata = { title: "Comments & Replies" };
// Drafting and triage call Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementAssistantPage({ searchParams }: PageProps<"/engagement-assistant">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Comments & Replies"
        description="Comments on other people's posts (li-comment) and replies under your own (li-reply): drafted in your voice, humanized and scored. You post every one of them yourself."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <EngagementContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
