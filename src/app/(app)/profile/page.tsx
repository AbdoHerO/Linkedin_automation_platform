import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { ProfileContent } from "./profile-content";

export const metadata = { title: "Analyze my profile" };
// Reading the PDF and the analysis call Claude from this page's Server Actions.
export const maxDuration = 300;

export default function ProfilePage({ searchParams }: PageProps<"/profile">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Analyze my profile"
        description="Upload LinkedIn's PDF of your profile or paste its sections. You get an honest score out of 100, the keywords missing for the role you want, and copy-ready rewrites next to what you have now."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
