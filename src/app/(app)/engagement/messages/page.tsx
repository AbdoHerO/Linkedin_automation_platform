import { Suspense } from "react";

import { SplitSkeleton } from "@/components/engagement/bento";

import { MessagesContent } from "./content";

export const metadata = { title: "Messages" };
// Sorting conversations and writing messages call Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementMessagesPage({ searchParams }: PageProps<"/engagement/messages">) {
  return (
    <Suspense fallback={<SplitSkeleton rows={3} />}>
      <MessagesContent searchParams={searchParams} />
    </Suspense>
  );
}
