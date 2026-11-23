import { Suspense } from "react";

import { SplitSkeleton } from "@/components/engagement/bento";

import { CommentsContent } from "./comments-content";

export const metadata = { title: "Comments" };
// Drafting calls Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementCommentsPage({ searchParams }: PageProps<"/engagement">) {
  return (
    <Suspense fallback={<SplitSkeleton rows={3} />}>
      <CommentsContent searchParams={searchParams} />
    </Suspense>
  );
}
