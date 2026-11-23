import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { CommentsContent } from "./comments-content";

export const metadata = { title: "Comments" };
// Drafting calls Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementCommentsPage({ searchParams }: PageProps<"/engagement">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Comments"
        description="Paste a post you want to comment on and get suggestions in your voice. Copy one, post it on LinkedIn yourself, then press “I posted it”."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <CommentsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
