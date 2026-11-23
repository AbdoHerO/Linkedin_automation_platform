import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { GuideVideo } from "@/components/guide-video/guide-video";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Video guide" };

export default function GuidePage({ searchParams }: PageProps<"/guide">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Video guide"
        description="Every section in about nine minutes: Content, Jobs, Engagement, Profile and Settings. French voice-over, Arabic or French subtitles. The video is rendered live by the app from its own screens, so there is no file to download."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <GuideContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** `?t=95` opens the guide paused at 1:35 (shareable moments). */
async function GuideContent({ searchParams }: { searchParams: PageProps<"/guide">["searchParams"] }) {
  await requireUser();
  const sp = await searchParams;
  const t = Number(Array.isArray(sp.t) ? sp.t[0] : sp.t);
  return <GuideVideo startAt={Number.isFinite(t) && t >= 0 ? t : undefined} />;
}
