import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { listStories } from "@/services/settings";

import { StoryBank } from "./story-bank";

export const metadata = { title: "Story bank" };
export const maxDuration = 300;

export default function StoryBankPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Story bank"
        description="Real roles, receipts, turning points, scars and positions in your own words (linkedin-interviewer). Writers may use these facts verbatim — nothing is invented when the bank is empty."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <StoryBankContent />
      </Suspense>
    </div>
  );
}

async function StoryBankContent() {
  const user = await requireUser();
  const stories = await listStories(user.id);
  return (
    <StoryBank
      aiConfigured={features.anthropic()}
      stories={stories.map((s) => ({ id: s.id, kind: s.kind, title: s.title, body: s.body, numbers: s.numbers, usedCount: s.usedCount, updatedAt: s.updatedAt.toISOString() }))}
    />
  );
}
