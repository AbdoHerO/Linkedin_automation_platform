"use client";

import { Play, XCircle } from "lucide-react";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";

import { cancelScheduleAction, processDueJobsAction, resolveUnknownAction } from "./actions";

export function CancelScheduleButton({ postId }: { postId: string }) {
  const cancel = useServerAction(cancelScheduleAction, { success: "Schedule cancelled — the post stays approved." });
  return (
    <PendingButton size="sm" variant="ghost" pending={cancel.pending} onClick={() => cancel.run({ postId })}>
      <XCircle /> Cancel
    </PendingButton>
  );
}

export function ProcessDueJobsButton() {
  const run = useServerAction(processDueJobsAction, {
    success: (s) => `Processed ${s.jobsRun} job(s)${s.failures ? `, ${s.failures} failed` : ""}.`,
  });
  return (
    <PendingButton size="sm" variant="outline" pending={run.pending} onClick={() => run.run()}>
      <Play /> Process due jobs now
    </PendingButton>
  );
}

export function ResolveUnknownForm({ attemptId }: { attemptId: string }) {
  const [url, setUrl] = useState("");
  const resolve = useServerAction(resolveUnknownAction, { success: "Attempt resolved." });
  return (
    <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
      <p>
        LinkedIn did not confirm this publication. Check your profile before doing anything else, so the post is never published twice.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input placeholder="https://www.linkedin.com/feed/update/urn:li:share:…" value={url} onChange={(e) => setUrl(e.target.value)} />
        <PendingButton pending={resolve.pending} disabled={!url} onClick={() => resolve.run({ attemptId, published: true, url })}>
          It was published
        </PendingButton>
        <PendingButton variant="outline" pending={resolve.pending} onClick={() => resolve.run({ attemptId, published: false })}>
          It was not published
        </PendingButton>
      </div>
    </div>
  );
}
