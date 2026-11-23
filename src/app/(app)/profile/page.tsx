import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { ProfileContent } from "./profile-content";
import { ProfileHeader } from "./profile-header";

export const metadata = { title: "Analyze my profile" };
// Reading the PDF and the analysis call Claude from this page's Server Actions.
export const maxDuration = 300;

export default function ProfilePage({ searchParams }: PageProps<"/profile">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <ProfileHeader />
          <PageSkeleton rows={4} />
        </div>
      }
    >
      <ProfileContent searchParams={searchParams} />
    </Suspense>
  );
}
