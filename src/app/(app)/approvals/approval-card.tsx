"use client";

import { Check, PencilLine, RefreshCw, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { isRtlLanguage, PendingButton } from "@/components/app/form-controls";
import { PublishControls } from "@/components/app/publish-controls";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { approveAction, regenerateAction, rejectAction, withdrawAction } from "./actions";

export interface ApprovalView {
  id: string;
  status: string;
  createdAt: string;
  decidedAt: string | null;
  requestedBy: string;
  decisionNote: string | null;
  invalidationReason: string | null;
  contentHash: string;
  post: { id: string; title: string; status: string; origin: string; format: string; category: string; language: string; scheduledAt: string | null; isCurrentVersion: boolean };
  version: { id: string; versionNumber: number; content: string; hashtags: string[] };
  quality: number | null;
  auditSummary: string | null;
  humanScore: number | null;
  verdict: string | null;
}

export function ApprovalCard({ item, focused, target, canPublish, aiConfigured }: { item: ApprovalView; focused: boolean; target: string | null; canPublish: boolean; aiConfigured: boolean }) {
  const [note, setNote] = useState("");
  const approve = useServerAction(approveAction, { success: "Approved — bound to this exact version." });
  const reject = useServerAction(rejectAction, { success: "Rejected." });
  const withdraw = useServerAction(withdrawAction, { success: "Moved back to drafts." });
  const regenerate = useServerAction(regenerateAction, { success: (r) => `Regenerated as version ${r.versionNumber}. Request approval again after review.` });

  const aiGenerated = item.post.origin !== "MANUAL";
  const dir = isRtlLanguage(item.post.language) ? "rtl" : "ltr";
  const pending = item.status === "PENDING";
  const approved = item.status === "APPROVED" && item.post.isCurrentVersion;

  return (
    <Card id={item.id} className={cn(focused && "ring-2 ring-[#0A66C2]")}>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Link href={`/studio/posts/${item.post.id}`} className="font-semibold hover:underline">
            {item.post.title}
          </Link>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <StatusBadge status={item.status} />
            <Badge variant="outline">{humanizeEnum(item.post.format)}</Badge>
            <Badge variant="outline">{aiGenerated ? `AI · ${humanizeEnum(item.post.origin)}` : "Written manually"}</Badge>
            <Badge variant="outline">{humanizeEnum(item.post.category)}</Badge>
            <Badge variant="outline">{item.post.language}</Badge>
            <span className="text-muted-foreground">
              v{item.version.versionNumber} · requested <DateTime value={item.createdAt} /> by {item.requestedBy.toLowerCase()}
            </span>
          </div>
        </div>
        <div className="grid shrink-0 grid-cols-3 gap-3 text-center text-xs">
          <div>
            <p className="text-muted-foreground">Quality</p>
            <p className="text-base font-semibold tabular-nums">{item.quality ?? "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Human score</p>
            <p className="text-base font-semibold tabular-nums">{item.humanScore !== null ? Math.round(item.humanScore) : "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Verdict</p>
            <p className="pt-0.5">{item.verdict ? <StatusBadge status={item.verdict} /> : "—"}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div dir={dir} className="post-preview content-text max-h-80 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-sm leading-relaxed">
          {item.version.content}
          {item.version.hashtags.length ? <p className="mt-2 text-[#0A66C2]">{item.version.hashtags.map((h) => `#${h}`).join(" ")}</p> : null}
        </div>
        <div className="grid grid-cols-1 gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          <p>
            Target account: <span className="text-foreground">{target ?? "LinkedIn not connected"}</span> (personal profile)
          </p>
          <p>
            Scheduled: <span className="text-foreground">{item.post.scheduledAt ? <DateTime value={item.post.scheduledAt} /> : "not scheduled"}</span>
          </p>
          {item.auditSummary ? <p className="sm:col-span-2">Audit: {item.auditSummary}</p> : <p className="sm:col-span-2">Not audited yet — run the audit from the editor.</p>}
          {item.invalidationReason ? <p className="text-amber-700 sm:col-span-2 dark:text-amber-400">{item.invalidationReason}</p> : null}
          {item.decisionNote ? <p className="sm:col-span-2">Note: {item.decisionNote}</p> : null}
          <p className="font-mono sm:col-span-2" title="Content hash bound to this approval">
            hash #{item.contentHash.slice(0, 12)}
          </p>
        </div>
        {pending ? <Input placeholder="Optional note (kept in the audit trail)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /> : null}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {pending ? (
          <>
            <PendingButton pending={approve.pending} onClick={() => approve.run({ approvalId: item.id, expectedVersionId: item.version.id, note: note || undefined })}>
              <Check /> Approve
            </PendingButton>
            <PendingButton variant="outline" pending={reject.pending} onClick={() => reject.run({ approvalId: item.id, expectedVersionId: item.version.id, note: note || undefined })}>
              <X /> Reject
            </PendingButton>
          </>
        ) : null}
        {approved && ["APPROVED", "FAILED"].includes(item.post.status) ? <PublishControls postId={item.post.id} canPublish={canPublish} /> : null}
        {(pending || approved) && item.post.status !== "PUBLISHING" ? (
          <>
            <Button variant="ghost" asChild>
              <Link href={`/studio/posts/${item.post.id}`}>
                <PencilLine /> Edit
              </Link>
            </Button>
            <PendingButton variant="ghost" pending={regenerate.pending} disabled={!aiConfigured} onClick={() => regenerate.run({ postId: item.post.id })}>
              <RefreshCw /> Regenerate
            </PendingButton>
            <PendingButton variant="ghost" pending={withdraw.pending} onClick={() => withdraw.run({ approvalId: item.id })}>
              <Undo2 /> Save as draft
            </PendingButton>
          </>
        ) : null}
      </CardFooter>
    </Card>
  );
}
