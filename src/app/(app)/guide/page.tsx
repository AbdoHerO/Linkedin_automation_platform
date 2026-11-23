import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { guideVideoSize } from "@/lib/guide-video";

import { GuidePlayer } from "./guide-player";

export const metadata = { title: "Video guide" };

export default function GuidePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Video guide"
        description="A walkthrough of every feature — French voice-over, Arabic subtitles, about 14 minutes. Recorded before the November 2026 redesign: Overview, AI Content Studio, Approval Center and Publishing now live together in Content; Comments, Inbox and Leads in Engagement; Voice profile and Story bank in Profile."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <GuideContent />
      </Suspense>
    </div>
  );
}

async function GuideContent() {
  await requireUser();
  const size = await guideVideoSize();
  return <GuidePlayer available={size !== null} />;
}
