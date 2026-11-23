import { Suspense } from "react";

import { SplitSkeleton } from "@/components/engagement/bento";

import { RepliesContent } from "./replies-content";

export const metadata = { title: "Replies" };
// Sorting the comments and drafting replies call Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementRepliesPage({ searchParams }: PageProps<"/engagement/replies">) {
  return (
    <Suspense fallback={<SplitSkeleton rows={3} />}>
      <RepliesContent searchParams={searchParams} />
    </Suspense>
  );
}
