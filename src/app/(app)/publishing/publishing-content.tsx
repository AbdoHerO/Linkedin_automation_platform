import { CalendarClock, CircleAlert, Send } from "lucide-react";
import Link from "next/link";

import { DateTime } from "@/components/app/date-time";
import { PublishControls } from "@/components/app/publish-controls";
import { EmptyState } from "@/components/app/states";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { getValidApproval } from "@/services/approvals";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { listPublishingHistory } from "@/services/publishing";

import { CancelScheduleButton, ProcessDueJobsButton, ResolveUnknownForm } from "./publishing-client";

export async function PublishingContent({ searchParams }: { searchParams: PageProps<"/publishing">["searchParams"] }) {
  const user = await requireUser();
  await searchParams;
  const [connection, approvedPosts, scheduledPosts, failedPosts, history, pendingJobs] = await Promise.all([
    getConnectionStatus(user.id),
    db.post.findMany({ where: { userId: user.id, status: "APPROVED", deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 50 }),
    db.post.findMany({
      where: { userId: user.id, status: "SCHEDULED", deletedAt: null },
      orderBy: { scheduledAt: "asc" },
      include: { scheduledJobs: { where: { status: { in: ["PENDING", "RUNNING"] } } } },
    }),
    db.post.findMany({
      where: { userId: user.id, status: "FAILED", deletedAt: null },
      orderBy: { updatedAt: "desc" },
      include: { publishingAttempts: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
    listPublishingHistory(user.id, 100),
    db.scheduledJob.count({ where: { userId: user.id, status: "PENDING", runAt: { lte: new Date() } } }),
  ]);

  const ready = (await Promise.all(approvedPosts.map(async (p) => ((await getValidApproval(user.id, p.id)) ? p : null)))).filter(Boolean) as typeof approvedPosts;
  const failedWithApproval = await Promise.all(failedPosts.map(async (p) => ({ post: p, approval: await getValidApproval(user.id, p.id) })));

  return (
    <div className="space-y-6">
      {!connection.canPublish ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>Publishing is not available yet</AlertTitle>
          <AlertDescription>
            {connection.issues.join(" ") || "Connect your LinkedIn account."}{" "}
            <Link href="/integrations" className="underline">
              Open Integrations
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <p className="text-sm text-muted-foreground">
          Publishing as <span className="font-medium text-foreground">{connection.displayName}</span> ({connection.memberUrn}) · authorization expires in {connection.daysLeft} day(s) · {connection.apiVersion.message}
        </p>
      )}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Scheduler</CardTitle>
            <CardDescription>
              {features.trigger()
                ? "Trigger.dev is configured: scheduled posts run as delayed background jobs, with a sweeper every 10 minutes."
                : features.cron()
                  ? "No Trigger.dev key: scheduled jobs run when /api/cron/dispatch is called (Vercel Cron or an external cron with CRON_SECRET)."
                  : "No background scheduler configured. Run `npm run jobs:worker` locally, or configure Trigger.dev / CRON_SECRET (see docs/DEPLOYMENT.md)."}
              {pendingJobs ? ` ${pendingJobs} job(s) are due now.` : ""}
            </CardDescription>
          </div>
          <ProcessDueJobsButton />
        </CardHeader>
      </Card>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Send className="size-5" /> Ready to publish
        </h2>
        {ready.length === 0 ? (
          <EmptyState title="No approved posts waiting" description="Approve drafts in the Approval Center to publish or schedule them." />
        ) : (
          <div className="grid gap-3">
            {ready.map((p) => (
              <Card key={p.id}>
                <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link href={`/studio/posts/${p.id}`} className="font-medium hover:underline">
                      {p.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {humanizeEnum(p.format)} · {p.language}
                    </p>
                  </div>
                  <PublishControls postId={p.id} canPublish={connection.canPublish} compact />
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <CalendarClock className="size-5" /> Scheduled
        </h2>
        {scheduledPosts.length === 0 ? (
          <EmptyState title="Nothing scheduled" />
        ) : (
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Post</TableHead>
                  <TableHead>Publishes at</TableHead>
                  <TableHead>Job</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {scheduledPosts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link href={`/studio/posts/${p.id}`} className="hover:underline">
                        {p.title}
                      </Link>
                    </TableCell>
                    <TableCell>{p.scheduledAt ? <DateTime value={p.scheduledAt} /> : "—"}</TableCell>
                    <TableCell>{p.scheduledJobs[0] ? <StatusBadge status={p.scheduledJobs[0].status} /> : <span className="text-xs text-muted-foreground">no active job</span>}</TableCell>
                    <TableCell className="text-end">
                      <CancelScheduleButton postId={p.id} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      {failedWithApproval.length ? (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CircleAlert className="size-5 text-destructive" /> Needs attention
          </h2>
          <div className="grid gap-3">
            {failedWithApproval.map(({ post, approval }) => {
              const last = post.publishingAttempts[0];
              return (
                <Card key={post.id}>
                  <CardContent className="space-y-3 pt-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/studio/posts/${post.id}`} className="font-medium hover:underline">
                        {post.title}
                      </Link>
                      {last ? <StatusBadge status={last.status} /> : null}
                    </div>
                    {last?.errorMessage ? <p className="text-sm text-destructive">{last.errorMessage}</p> : null}
                    {last?.status === "UNKNOWN" ? (
                      <ResolveUnknownForm attemptId={last.id} />
                    ) : approval ? (
                      <PublishControls postId={post.id} canPublish={connection.canPublish} compact />
                    ) : (
                      <p className="text-sm text-muted-foreground">The approval is no longer valid for this version. Edit the post and request approval again.</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Publishing history</h2>
        {history.length === 0 ? (
          <EmptyState title="No publishing attempts yet" />
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Post</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>API</TableHead>
                  <TableHead>Trigger</TableHead>
                  <TableHead>HTTP</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap text-xs"><DateTime value={a.startedAt} /></TableCell>
                    <TableCell>
                      <Link href={`/studio/posts/${a.post.id}`} className="hover:underline">
                        {a.post.title}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        v{a.postVersion.versionNumber} · attempt {a.attemptNumber}
                      </span>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={a.status} />
                    </TableCell>
                    <TableCell className="text-xs">{humanizeEnum(a.provider)}</TableCell>
                    <TableCell className="text-xs">{humanizeEnum(a.triggeredBy)}</TableCell>
                    <TableCell className="text-xs tabular-nums">{a.responseStatus ?? "—"}</TableCell>
                    <TableCell className="max-w-xs text-xs">
                      {a.linkedinPostUrl ? (
                        <a href={a.linkedinPostUrl} target="_blank" rel="noreferrer" className="underline">
                          View post
                        </a>
                      ) : (
                        <span className="text-destructive">{a.errorMessage ?? ""}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
