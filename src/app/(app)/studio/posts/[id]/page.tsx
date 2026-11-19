import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { EditorContent } from "./editor-content";

export const metadata = { title: "Edit post" };
export const maxDuration = 300;

export default function PostEditorPage({ params }: PageProps<"/studio/posts/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <EditorContent params={params} />
    </Suspense>
  );
}
