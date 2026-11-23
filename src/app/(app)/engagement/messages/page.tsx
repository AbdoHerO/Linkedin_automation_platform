import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { MessagingApiNotice } from "@/components/engagement/notices";

import { MessagesContent } from "./content";

export const metadata = { title: "Messages" };
// Sorting conversations and writing messages call Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function EngagementMessagesPage({ searchParams }: PageProps<"/engagement/messages">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Messages"
        description="Paste your LinkedIn conversations to see which deserve a reply first, with replies in your voice. Need to reach someone new? Write a connection note. You send everything yourself."
      />
      <MessagingApiNotice />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <MessagesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
