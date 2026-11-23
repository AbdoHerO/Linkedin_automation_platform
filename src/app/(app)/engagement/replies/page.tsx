import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { RepliesContent } from "./replies-content";

export const metadata = { title: "Replies" };
// Sorting the comments and drafting replies call Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementRepliesPage({ searchParams }: PageProps<"/engagement/replies">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Replies"
        description="Paste the comments under one of your posts. They are sorted by which ones deserve an answer first, with replies in your voice. You paste each reply on LinkedIn yourself."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <RepliesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
