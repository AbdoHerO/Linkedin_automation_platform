import { BellRing, BriefcaseBusiness, CalendarClock, CalendarDays, CircleAlert, ClipboardCheck, Send } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { DateTime } from "@/components/app/date-time";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/app/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { cn } from "@/lib/utils";
import { CONTENT_FILTERS, getToday, listContentFeed, parseContentFilter, type ContentFilter } from "@/services/content";

import { AutoPublishSwitch, DailySettingsButton } from "./auto-publish";
import { GenerateBox } from "./generate-box";
import { MarkNotificationsReadButton } from "./mark-read-button";
import { PostCard } from "./post-card";

export const metadata = { title: "Content" };
// Generation and image actions run from this page (Claude + images).
export const maxDuration = 300;

const FILTER_LABELS: Record<ContentFilter, string> = {
  review: "Needs review",
  ready: "Ready to publish",
  scheduled: "Scheduled",
  published: "Published",
  failed: "Failed",
  all: "All",
};

export default function ContentPage({ searchParams }: PageProps<"/content">) {
  return (
    <Suspense fallback={<PageSkeleton rows={5} />}>
      <ContentWorkspace searchParams={searchParams} />
    </Suspense>
  );
}

async function ContentWorkspace({ searchParams }: { searchParams: PageProps<"/content">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const requested = typeof sp.filter === "string" ? sp.filter : undefined;
  const today = await getToday(user.id);
  // Land on the most useful list: what needs you, else what's coming, else everything.
  const filter: ContentFilter = requested
    ? parseContentFilter(requested)
    : today.counts.review
      ? "review"
      : today.counts.ready
        ? "ready"
        : today.counts.scheduled
          ? "scheduled"
          : "all";
  const feed = await listContentFeed(user.id, filter);
  const aiImages = features.openaiImages();
  const { settings, counts, connection } = today;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content"
        description="Your LinkedIn posts in one place: generate them, review them, publish or schedule them."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DailySettingsButton settings={settings} aiImages={aiImages} />
            <AutoPublishSwitch settings={settings} canPublish={connection.canPublish} />
          </div>
        }
      />

      {!connection.canPublish ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>LinkedIn is not connected yet</AlertTitle>
          <AlertDescription>
            You can generate and approve posts now. To publish them, connect your profile in{" "}
            <Link href="/integrations" className="underline underline-offset-2">
              Settings → LinkedIn connection
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}

      <section aria-label="Today" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TodayTile href="/content?filter=review" icon={ClipboardCheck} label="Needs your review" value={String(counts.review)} hint={counts.ready ? `${counts.ready} approved, ready to publish` : "Approve, edit or rewrite them"} highlight={counts.review > 0} />
        <TodayTile
          href="/content?filter=scheduled"
          icon={CalendarClock}
          label="Next post"
          value={today.next?.scheduledAt ? <DateTime value={today.next.scheduledAt} format="datetime" /> : "Nothing scheduled"}
          hint={today.next?.title ?? (settings.dailyGeneration ? `Daily posts on, at ${settings.postingTime}` : "Turn on Daily posts to fill your week")}
        />
        <TodayTile href="/content?filter=published" icon={Send} label="Published this week" value={String(today.publishedWeek)} hint={counts.failed ? `${counts.failed} failed — open Failed` : "Results show on each post"} highlight={counts.failed > 0} />
        <TodayTile href="/jobs" icon={BriefcaseBusiness} label="New job matches" value={String(today.jobMatches)} hint="Jobs that fit your CV (70+)" />
      </section>

      {today.notifications.length ? (
        <Card id="notifications" className="gap-2 py-3">
          <CardContent className="space-y-1.5">
            {today.notifications.map((n) => (
              <div key={n.id} className="flex items-start gap-2 text-sm">
                <BellRing className={cn("mt-0.5 size-4 shrink-0", n.severity === "ERROR" ? "text-destructive" : "text-primary")} />
                <div className="min-w-0 flex-1">
                  {n.link ? (
                    <Link href={n.link} className="font-medium hover:underline">
                      {n.title}
                    </Link>
                  ) : (
                    <span className="font-medium">{n.title}</span>
                  )}
                  {n.body ? <span className="text-muted-foreground"> — {n.body}</span> : null}
                </div>
                <DateTime value={n.createdAt} format="date" className="shrink-0 text-xs text-muted-foreground" />
              </div>
            ))}
            <div className="flex justify-end">
              <MarkNotificationsReadButton />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <GenerateBox defaultLanguage={settings.defaultLanguage} defaultImageMode={settings.imageMode} aiImages={aiImages} aiReady={features.anthropic()} />

      <section aria-label="Posts" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {CONTENT_FILTERS.map((f) => (
            <Link
              key={f}
              href={`/content?filter=${f}`}
              className={cn("rounded-full border px-3.5 py-1.5 text-sm font-medium transition", f === filter ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/25" : "border-border/80 bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground")}
            >
              {FILTER_LABELS[f]}
              {f !== "all" && counts[f] ? <span className="ms-1.5 opacity-80">{counts[f]}</span> : null}
            </Link>
          ))}
          <Button asChild variant="ghost" size="sm" className="ms-auto">
            <Link href="/calendar">
              <CalendarDays /> Calendar view
            </Link>
          </Button>
        </div>
        {feed.length ? (
          <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {feed.map((post) => (
              <PostCard key={post.id} post={post} canPublish={connection.canPublish} aiImages={aiImages} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={filter === "review" ? "Nothing to review" : `No ${FILTER_LABELS[filter].toLowerCase()} posts`}
            description={filter === "review" ? "Generate a post above, or turn on Daily posts and the AI prepares one on each posting day." : "Posts move here as you approve, schedule and publish them."}
          />
        )}
      </section>
    </div>
  );
}

function TodayTile({ href, icon: Icon, label, value, hint, highlight }: { href: string; icon: typeof Send; label: string; value: React.ReactNode; hint: string; highlight?: boolean }) {
  return (
    <Link href={href} className="group rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <Card
        className={cn(
          "h-full gap-1 py-4 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-card-hover group-hover:ring-primary/30",
          highlight && "ring-amber-300 dark:ring-amber-800",
        )}
      >
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2.5 text-xs font-medium text-muted-foreground">
            <span className={cn("flex size-8 items-center justify-center rounded-xl", highlight ? "bg-amber-500/12 text-amber-600 dark:text-amber-400" : "bg-primary/10 text-primary")}>
              <Icon className="size-4" />
            </span>
            {label}
          </div>
          <div className="text-2xl font-semibold tracking-tight">{value}</div>
          <p className="truncate text-xs text-muted-foreground">{hint}</p>
        </CardContent>
      </Card>
    </Link>
  );
}
