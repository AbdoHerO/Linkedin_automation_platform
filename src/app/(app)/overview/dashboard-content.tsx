import { CalendarClock, CircleCheck, CircleDashed, Send, ShieldCheck, Sparkles, Users, Workflow } from "lucide-react";
import Link from "next/link";

import { DateTime } from "@/components/app/date-time";
import { Unavailable } from "@/components/app/states";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { getDashboard, resolveRange } from "@/services/dashboard";

import { ActivityChart, MarkAllReadButton, RangeFilter } from "./dashboard-client";

function Stat({ label, value, href, icon: Icon, hint }: { label: string; value: React.ReactNode; href?: string; icon: React.ComponentType<{ className?: string }>; hint?: string }) {
  const body = (
    <Card className="h-full transition hover:border-[#0A66C2]/60">
      <CardContent className="flex items-start justify-between gap-2 pt-6">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <Icon className="size-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

const ACTIVITY_LABELS: Record<string, string> = {
  "post.created": "Draft created",
  "post.version_created": "New version saved",
  "approval.requested": "Approval requested",
  "approval.approved": "Approved",
  "approval.rejected": "Rejected",
  "approval.invalidated": "Approval invalidated (content changed)",
  "publishing.succeeded": "Published on LinkedIn",
  "publishing.failed": "Publishing failed",
  "publishing.outcome_unknown": "Publishing outcome unknown",
  "schedule.created": "Post scheduled",
  "schedule.cancelled": "Schedule cancelled",
  "linkedin.connected": "LinkedIn connected",
  "linkedin.disconnected": "LinkedIn disconnected",
  "plan.generated": "Content plan generated",
  "workflow.execution_succeeded": "Workflow succeeded",
  "workflow.execution_failed": "Workflow failed",
  "lead.created": "Lead added",
  "auth.login": "Signed in",
};

export async function DashboardContent({ searchParams }: { searchParams: PageProps<"/overview">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const range = resolveRange(
    typeof params.range === "string" ? params.range : undefined,
    typeof params.from === "string" ? params.from : undefined,
    typeof params.to === "string" ? params.to : undefined,
  );
  const d = await getDashboard(user.id, range.from, range.to);
  const incomplete = d.checklist.filter((c) => !c.done);

  return (
    <div className="space-y-6">
      <RangeFilter current={range.key} from={range.from.toISOString().slice(0, 10)} to={range.to.toISOString().slice(0, 10)} />

      {incomplete.length ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Setup checklist</CardTitle>
            <CardDescription>{d.checklist.length - incomplete.length} of {d.checklist.length} done</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {d.checklist.map((c) => (
              <Link key={c.label} href={c.href} className="flex items-center gap-2 rounded-lg border p-2 text-sm hover:bg-muted/50">
                {c.done ? <CircleCheck className="size-4 text-emerald-600" /> : <CircleDashed className="size-4 text-muted-foreground" />}
                <span className={c.done ? "text-muted-foreground line-through" : ""}>{c.label}</span>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Posts created" value={d.stats.createdInRange} hint="in the selected period" icon={Sparkles} href="/studio" />
        <Stat label="Published" value={d.stats.publishedInRange} hint={`${d.stats.published} all time`} icon={Send} href="/publishing" />
        <Stat label="Scheduled" value={d.stats.scheduled} icon={CalendarClock} href="/publishing" />
        <Stat label="Drafts" value={d.stats.drafts} hint={`${d.stats.approved} approved, ${d.stats.failed} failed`} icon={Sparkles} href="/studio" />
        <Stat label="Pending approvals" value={d.stats.pendingApprovals} icon={ShieldCheck} href="/approvals" />
        <Stat label="People" value={d.stats.leads} icon={Users} href="/engagement/people" />
        <Stat label="AI usage" value={`$${d.stats.ai.costUsd.toFixed(2)}`} hint={`${d.stats.ai.calls} calls · ${d.stats.ai.tokens.toLocaleString()} tokens`} icon={Sparkles} href="/settings/system" />
        <Stat label="Workflows active" value={`${d.workflows.enabled}/${d.workflows.total}`} hint={d.workflows.autoPublish ? `${d.workflows.autoPublish} with auto-publish` : "none auto-publish"} icon={Workflow} href="/automations" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Posts created per day</CardTitle>
          </CardHeader>
          <CardContent>
            {d.createdPerDay.length ? <ActivityChart data={d.createdPerDay} /> : <p className="text-sm text-muted-foreground">No posts in this period.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Engagement (imported data)</CardTitle>
            <CardDescription>From metrics you imported; LinkedIn post analytics need a permission this app doesn&apos;t have.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            {(["impressions", "reactions", "comments", "reposts"] as const).map((k) => (
              <div key={k}>
                <p className="text-muted-foreground capitalize">{k}</p>
                <p className="text-lg font-semibold tabular-nums">{d.engagement[k] === null ? <Unavailable /> : d.engagement[k]!.toLocaleString()}</p>
              </div>
            ))}
            <Button variant="link" asChild className="col-span-2 h-auto justify-start p-0">
              <Link href="/analytics">Open analytics</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upcoming scheduled tasks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {d.upcomingJobs.length === 0 && !d.workflows.next ? <p className="text-muted-foreground">Nothing scheduled.</p> : null}
            {d.upcomingJobs.map((j) => (
              <div key={j.id} className="flex items-center justify-between gap-2 border-b py-1 last:border-0">
                <span>
                  {j.type === "PUBLISH_POST" ? "Publish" : "Workflow run"}
                  {j.post ? (
                    <>
                      {": "}
                      <Link className="hover:underline" href={`/studio/posts/${j.post.id}`}>
                        {j.post.title}
                      </Link>
                    </>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground"><DateTime value={j.runAt} /></span>
              </div>
            ))}
            {d.workflows.next ? (
              <p className="text-xs text-muted-foreground">
                Next workflow: <Link className="underline" href={`/automations/${d.workflows.next.id}`}>{d.workflows.next.name}</Link> at <DateTime value={d.workflows.next.nextRunAt} />
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Publishing history</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {d.attempts.length === 0 ? <p className="text-muted-foreground">No publishing yet.</p> : null}
            {d.attempts.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 border-b py-1 last:border-0">
                <Link className="min-w-0 truncate hover:underline" href={`/studio/posts/${a.post.id}`}>
                  {a.post.title}
                </Link>
                <span className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={a.status} />
                  <span className="text-xs text-muted-foreground"><DateTime value={a.startedAt} format="date" /></span>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Workflow status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {d.workflows.recent.length === 0 ? <p className="text-muted-foreground">No workflow runs yet.</p> : null}
            {d.workflows.recent.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2 border-b py-1 last:border-0">
                <Link className="hover:underline" href={`/automations/${e.workflowId}`}>
                  {e.workflow.name}
                </Link>
                <span className="flex items-center gap-2">
                  <StatusBadge status={e.status} />
                  <span className="text-xs text-muted-foreground"><DateTime value={e.createdAt} /></span>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {d.activity.length === 0 ? <p className="text-muted-foreground">No activity yet.</p> : null}
            {d.activity.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2">
                <span>{ACTIVITY_LABELS[a.action] ?? humanizeEnum(a.action.replace(/\./g, "_"))}</span>
                <span className="text-xs text-muted-foreground"><DateTime value={a.createdAt} /></span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card id="notifications">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Notifications</CardTitle>
          {d.notifications.some((n) => !n.readAt) ? <MarkAllReadButton /> : null}
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {d.notifications.length === 0 ? <p className="text-muted-foreground">You&apos;re all caught up.</p> : null}
          {d.notifications.map((n) => (
            <div key={n.id} className={`flex items-start justify-between gap-3 rounded-lg border p-2 ${n.readAt ? "opacity-60" : ""}`}>
              <div>
                <p className="font-medium">
                  {n.link ? (
                    <Link href={n.link} className="hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    n.title
                  )}
                </p>
                {n.body ? <p className="text-xs text-muted-foreground">{n.body}</p> : null}
              </div>
              <span className="shrink-0 text-xs text-muted-foreground"><DateTime value={n.createdAt} /></span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
