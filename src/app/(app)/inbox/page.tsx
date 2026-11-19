import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { MessagingApiNotice } from "@/components/engagement/notices";

import { InboxContent } from "./content";

export const metadata = { title: "Inbox Assistant" };
// Triage and DM drafting call Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function InboxPage({ searchParams }: PageProps<"/inbox">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Inbox Assistant"
        description="Sort pasted conversations into leads, recruiters, peers, asks and spam (li-inbox), and draft connection notes and DMs for one specific person (li-dm). Everything is a draft you send yourself."
      />
      <MessagingApiNotice />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <InboxContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
