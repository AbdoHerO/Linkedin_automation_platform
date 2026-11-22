import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { listStories } from "@/services/settings";

import { CareerFacts } from "./career-facts";

export const metadata = { title: "My career facts" };
export const maxDuration = 300;

export default function CareerFactsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="My career facts"
        description="Real roles, results, turning points, setbacks and opinions, in your own words. The AI writers may use these facts as they are; nothing is invented when this list is empty."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <CareerFactsContent />
      </Suspense>
    </div>
  );
}

async function CareerFactsContent() {
  const user = await requireUser();
  const stories = await listStories(user.id);
  return (
    <CareerFacts
      aiConfigured={features.anthropic()}
      stories={stories.map((s) => ({ id: s.id, kind: s.kind, title: s.title, body: s.body, numbers: s.numbers, usedCount: s.usedCount, updatedAt: s.updatedAt.toISOString() }))}
    />
  );
}
