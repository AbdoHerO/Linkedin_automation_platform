import { Magnet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { Button } from "@/components/ui/button";

import { StudioContent } from "./studio-content";

export const metadata = { title: "AI Content Studio" };
export const maxDuration = 300;

export default function StudioPage({ searchParams }: PageProps<"/studio">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Content Studio"
        description="One idea in, three hooks from 21 formulas, a full draft in your voice — humanized and scored before you see it (linkedin-agent-skill /li-post loop). Nothing is published from here."
        actions={
          <Button variant="outline" asChild>
            <Link href="/studio/hooks">
              <Magnet /> Hook extractor
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <StudioContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
