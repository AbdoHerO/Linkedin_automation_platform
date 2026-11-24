import { ShieldCheck } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { listApprovalQueue } from "@/services/approvals";
import { getConnectionStatus } from "@/services/linkedin-connection";

import { ApprovalCard, type ApprovalView } from "./approval-card";
import { configured } from "@/lib/config/credentials";

const TABS = [
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "INVALIDATED", label: "Invalidated" },
  { key: "ALL", label: "All" },
] as const;

export async function ApprovalsContent({ searchParams }: { searchParams: PageProps<"/approvals">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const tab = (TABS.find((t) => t.key === params.status)?.key ?? "PENDING") as (typeof TABS)[number]["key"];
  const [items, connection, aiConfigured] = await Promise.all([listApprovalQueue(user.id, tab), getConnectionStatus(user.id), configured.anthropic(user.id)]);
  const focus = typeof params.focus === "string" ? params.focus : null;

  const views: ApprovalView[] = items
    .filter((a) => a.post && a.postVersion)
    .map((a) => {
      const detector = (a.postVersion!.detectorReport as { after?: { verdict?: string; humanScore?: number } } | null)?.after;
      const auditReport = a.postVersion!.auditReport as { overallScore?: number; summary?: string } | null;
      return {
        id: a.id,
        status: a.status,
        createdAt: a.createdAt.toISOString(),
        decidedAt: a.decidedAt?.toISOString() ?? null,
        requestedBy: a.requestedBy,
        decisionNote: a.decisionNote,
        invalidationReason: a.invalidationReason,
        contentHash: a.contentHash,
        post: {
          id: a.post!.id,
          title: a.post!.title,
          status: a.post!.status,
          origin: a.post!.origin,
          format: a.post!.format,
          category: a.post!.category,
          language: a.post!.language,
          scheduledAt: a.post!.scheduledAt?.toISOString() ?? null,
          isCurrentVersion: a.post!.currentVersionId === a.postVersion!.id,
        },
        version: {
          id: a.postVersion!.id,
          versionNumber: a.postVersion!.versionNumber,
          content: a.postVersion!.content,
          hashtags: a.postVersion!.hashtags,
        },
        quality: auditReport?.overallScore ?? null,
        auditSummary: auditReport?.summary ?? null,
        humanScore: detector?.humanScore ?? null,
        verdict: detector?.verdict ?? null,
      };
    });

  // Comment approvals (PUBLISH_COMMENT) are reviewed next to the comment they bind to.
  const commentApprovals = items.filter((a) => a.action === "PUBLISH_COMMENT" && a.commentDraftId);

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2" aria-label="Approval status">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/approvals?status=${t.key}`}
            className={`rounded-full border px-3 py-1 text-sm ${tab === t.key ? "border-foreground bg-foreground text-background" : "hover:bg-muted"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {commentApprovals.length ? (
        <p className="rounded-lg border bg-muted/40 p-3 text-sm">
          {commentApprovals.length} comment approval{commentApprovals.length === 1 ? "" : "s"} in this list {commentApprovals.length === 1 ? "is" : "are"} reviewed next to the comment text in{" "}
          <Link className="underline" href="/engagement">
            Comments &amp; Replies
          </Link>
          .
        </p>
      ) : null}
      {views.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={tab === "PENDING" ? "Nothing waiting for approval" : "No items here"}
          description={tab === "PENDING" ? "Drafts you send for approval (or that workflows prepare) appear here." : undefined}
          action={
            <Link className="text-sm underline" href="/studio">
              Go to AI Content Studio
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {views.map((v) => (
            <ApprovalCard
              key={v.id}
              item={v}
              focused={focus === v.id}
              target={connection.connected ? (connection.displayName ?? connection.memberUrn ?? "LinkedIn") : null}
              canPublish={connection.canPublish}
              aiConfigured={aiConfigured}
            />
          ))}
        </div>
      )}
    </div>
  );
}
