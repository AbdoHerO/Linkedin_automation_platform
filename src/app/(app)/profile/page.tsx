import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { ProfileContent } from "./profile-content";

export const metadata = { title: "Profile Optimizer" };
export const maxDuration = 300;

export default function ProfilePage({ searchParams }: PageProps<"/profile">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile Optimizer"
        description="Paste your profile sections, get an honest score out of 100 on the 12-part rubric and copy-ready rewrites in fix-first order (linkedin-agent-skill /li-profile). Nothing is ever changed on LinkedIn: you paste each section in yourself."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
