import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { CalendarContent } from "./calendar-content";

export const metadata = { title: "Calendar" };
export const maxDuration = 300;

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="Drag slots between days to reschedule them (the local time is kept). Scheduled and published posts are locked here — reschedule them from Publishing."
      />
      <Suspense fallback={<PageSkeleton rows={6} />}>
        <CalendarContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
