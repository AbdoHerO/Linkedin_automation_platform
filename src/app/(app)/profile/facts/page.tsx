import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { listStories } from "@/services/settings";

import { ProfileHeader } from "../profile-header";
import { CareerFacts } from "./career-facts";

export const metadata = { title: "My career facts" };
export const maxDuration = 300;

export default function CareerFactsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <ProfileHeader />
          <PageSkeleton rows={4} />
        </div>
      }
    >
      <CareerFactsContent />
    </Suspense>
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
