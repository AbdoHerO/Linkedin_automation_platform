import {
  ArrowLeft,
  BellRing,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  ClipboardCheck,
  Newspaper,
  Send,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { DateTime } from "@/components/app/date-time";
import {
  BoardColumn,
  Em,
  IconBadge,
  InitialsAvatar,
  PageTitle,
  Pill,
  ScoreRing,
  StatTile,
} from "@/components/app/kit";
import { EmptyState, PageSkeleton } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { listJobs } from "@/services/career";
import {
  CONTENT_FILTERS,
  getToday,
  listContentFeed,
  parseContentFilter,
  type ContentCard,
  type ContentFilter,
} from "@/services/content";
import { nextWeeklyNewsAt } from "@/lib/news/schedule";
import { getWeeklyNewsSettings } from "@/services/weekly-news";

import { AutoPublishSwitch, DailySettingsButton } from "./auto-publish";
import { GenerateBox } from "./generate-box";
import { MarkNotificationsReadButton } from "./mark-read-button";
import { PostCard } from "./post-card";
import { PostTile } from "./post-tile";
import { WeeklyNewsButton } from "./weekly-news";
import { configured } from "@/lib/config/credentials";

export const metadata = { title: "Content" };
// Generation (text + image) runs inside Server Actions on this page.
export const maxDuration = 300;

const FILTER_LABELS: Record<ContentFilter, string> = {
  review: "Needs review",
  ready: "Ready to publish",
  scheduled: "Scheduled",
  published: "Published",
  failed: "Failed",
  all: "All",
};
const COLUMN_LIMIT = 6;

export default function ContentPage({ searchParams }: PageProps<"/content">) {
  return (
    <Suspense fallback={<PageSkeleton rows={5} />}>
      <ContentWorkspace searchParams={searchParams} />
    </Suspense>
  );
}

function greeting(timezone: string): string {
  let hour = new Date().getUTCHours();
  try {
    hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        hour: "numeric",
        hourCycle: "h23",
        timeZone: timezone,
      }).format(new Date()),
    );
  } catch {
    /* unknown timezone: UTC */
  }
  return hour < 12
    ? "Good morning"
    : hour < 18
      ? "Good afternoon"
      : "Good evening";
}

async function ContentWorkspace({
  searchParams,
}: {
  searchParams: PageProps<"/content">["searchParams"];
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const requested = typeof sp.filter === "string" ? sp.filter : undefined;
  // No filter (or "all") = the board; a status filter = the detailed view of that status.
  const focus: ContentFilter | null =
    requested && requested !== "all" ? parseContentFilter(requested) : null;
  const [today, feed, matches, weeklyNews] = await Promise.all([
    getToday(user.id),
    listContentFeed(user.id, focus ?? "all", focus ? 60 : 150),
    listJobs(user.id, { stage: "NEW", sort: "score" }),
    getWeeklyNewsSettings(user.id),
  ]);
  const aiImages = (await configured.openaiImages(user.id));
  const nextNews = nextWeeklyNewsAt(weeklyNews);
  const { settings, counts, connection } = today;
  const firstName = user.name.split(/\s+/)[0] || user.name;
  const topMatches = matches
    .filter((j) => (j.matchScore ?? 0) >= 70)
    .slice(0, 3);
  const upNext = (focus ? [] : feed)
    .filter((p) => p.status === "SCHEDULED" && p.scheduledAt)
    .sort((a, b) => a.scheduledAt!.getTime() - b.scheduledAt!.getTime())
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <PageTitle
        title={`${greeting(settings.timezone)}, ${firstName}`}
        subtitle={
          <>
            {counts.review ? (
              <Em>
                {counts.review === 1
                  ? "1 post needs"
                  : `${counts.review} posts need`}{" "}
                your review
              </Em>
            ) : (
              "Nothing waits for your review"
            )}
            {" · "}
            {today.next?.scheduledAt ? (
              <>
                next post{" "}
                <DateTime value={today.next.scheduledAt} format="datetime" />
              </>
            ) : (
              "nothing scheduled yet"
            )}
          </>
        }
      />

      {!connection.canPublish ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20">
          <CircleAlert className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">
              LinkedIn is not connected yet.
            </span>{" "}
            You can generate and approve posts now; connect your profile to
            publish them.
          </span>
          <Button asChild size="sm" variant="outline">
            <Link href="/integrations">Connect LinkedIn</Link>
          </Button>
        </div>
      ) : null}

      <GenerateBox
        defaultLanguage={settings.defaultLanguage}
        defaultImageMode={settings.imageMode}
        aiImages={aiImages}
        aiReady={(await configured.anthropic(user.id))}
      />

      <section
        aria-label="Today"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatTile
          href="/content?filter=review"
          icon={ClipboardCheck}
          tone="orange"
          label="Needs review"
          value={counts.review}
          active={focus === "review"}
        />
        <StatTile
          href="/content?filter=ready"
          icon={CircleCheck}
          tone="green"
          label="Ready"
          value={counts.ready}
          active={focus === "ready"}
        />
        <StatTile
          href="/content?filter=scheduled"
          icon={CalendarClock}
          tone="violet"
          label="Scheduled"
          value={counts.scheduled}
          active={focus === "scheduled"}
        />
        <StatTile
          href="/content?filter=published"
          icon={Send}
          tone="blue"
          label="Published this week"
          value={today.publishedWeek}
          hint={counts.failed ? `${counts.failed} failed` : undefined}
          active={focus === "published"}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-6">
          {focus ? (
            <FocusList
              focus={focus}
              feed={feed}
              counts={counts}
              canPublish={connection.canPublish}
              aiImages={aiImages}
            />
          ) : (
            <Board
              feed={feed}
              canPublish={connection.canPublish}
              aiImages={aiImages}
            />
          )}
        </div>

        <aside className="space-y-6">
          <Card className="gap-4">
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <h2 className="font-heading text-lg font-bold">Up next</h2>
                <Link
                  href="/calendar"
                  className="ms-auto text-xs font-semibold text-primary hover:underline"
                >
                  Calendar
                </Link>
              </div>
              <AutoPublishSwitch
                settings={settings}
                canPublish={connection.canPublish}
              />
              <div className="flex items-center gap-2.5 rounded-lg border border-dashed px-3 py-2">
                <Newspaper className="size-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 leading-tight">
                  <p className="text-sm font-medium">Weekly tech news</p>
                  <p className="text-xs text-muted-foreground">
                    {nextNews ? (
                      <>
                        Next: <DateTime value={nextNews} format="datetime" />
                        {settings.autoPublish ? " · published automatically" : " · waits for your review"}
                      </>
                    ) : (
                      "Off. Turn it on with the Weekly tech news button below."
                    )}
                  </p>
                </div>
              </div>
              {upNext.length ? (
                <ol className="relative space-y-4 border-s-2 border-dashed border-border ps-5">
                  {upNext.map((p) => (
                    <li key={p.id} className="relative">
                      <span
                        className="absolute top-1 -start-[27px] size-3 rounded-full bg-primary ring-4 ring-card"
                        aria-hidden
                      />
                      <p className="text-xs font-semibold text-muted-foreground">
                        <DateTime value={p.scheduledAt!} format="datetime" />
                      </p>
                      <div className="mt-1.5 flex items-center gap-2.5">
                        {p.image ? (
                          // eslint-disable-next-line @next/next/no-img-element -- owner-only asset stream
                          <img
                            src={`/api/assets/${p.image.assetId}`}
                            alt=""
                            className="size-11 shrink-0 rounded-lg object-cover"
                            loading="lazy"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p
                            dir="auto"
                            className="line-clamp-2 text-sm font-semibold leading-snug"
                          >
                            {p.title}
                          </p>
                          <Pill tone="blue" className="mt-1">
                            {p.language}
                          </Pill>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
                  Nothing scheduled. Approve a post and schedule it, or turn on
                  daily posts.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <DailySettingsButton settings={settings} aiImages={aiImages} />
                <WeeklyNewsButton
                  settings={{
                    ...weeklyNews,
                    lastRunAt: weeklyNews.lastRunAt?.toISOString() ?? null,
                    autoPublish: settings.autoPublish,
                  }}
                />
              </div>
            </CardContent>
          </Card>

          {topMatches.length ? (
            <Card className="gap-3">
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <IconBadge icon={BriefcaseBusiness} tone="green" size="sm" />
                  <h2 className="font-heading text-base font-bold">
                    New job matches
                  </h2>
                  <Link
                    href="/jobs"
                    className="ms-auto text-xs font-semibold text-primary hover:underline"
                  >
                    All jobs
                  </Link>
                </div>
                <ul className="space-y-2.5">
                  {topMatches.map((j) => (
                    <li key={j.id}>
                      <Link
                        href={`/jobs/${j.id}`}
                        className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-muted/60"
                      >
                        <InitialsAvatar name={j.company ?? j.title} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {j.title}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[j.company, j.location]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <ScoreRing value={j.matchScore} size={40} stroke={4} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {today.notifications.length ? (
            <Card id="notifications" className="scroll-mt-24 gap-3">
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <IconBadge icon={BellRing} tone="pink" size="sm" />
                  <h2 className="font-heading text-base font-bold">
                    Notifications
                  </h2>
                </div>
                <ul className="space-y-2">
                  {today.notifications.map((n) => (
                    <li key={n.id} className="text-sm">
                      {n.link ? (
                        <Link
                          href={n.link}
                          className={cn(
                            "font-semibold hover:underline",
                            n.severity === "ERROR" && "text-destructive",
                          )}
                        >
                          {n.title}
                        </Link>
                      ) : (
                        <span className="font-semibold">{n.title}</span>
                      )}
                      {n.body ? (
                        <span className="line-clamp-2 text-xs text-muted-foreground">
                          {n.body}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="flex justify-end">
                  <MarkNotificationsReadButton />
                </div>
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Board({
  feed,
  canPublish,
  aiImages,
}: {
  feed: ContentCard[];
  canPublish: boolean;
  aiImages: boolean;
}) {
  const columns = [
    {
      key: "review",
      title: "Needs review",
      icon: ClipboardCheck,
      tone: "orange" as const,
      statuses: ["DRAFT", "PENDING_APPROVAL", "REJECTED"],
      empty: "Nothing to review.",
    },
    {
      key: "ready",
      title: "Ready",
      icon: CircleCheck,
      tone: "green" as const,
      statuses: ["APPROVED", "FAILED"],
      empty: "Approved posts land here.",
    },
    {
      key: "scheduled",
      title: "Scheduled",
      icon: CalendarClock,
      tone: "violet" as const,
      statuses: ["SCHEDULED", "PUBLISHING"],
      empty: "Nothing scheduled.",
    },
    {
      key: "published",
      title: "Published",
      icon: Send,
      tone: "blue" as const,
      statuses: ["PUBLISHED"],
      empty: "Your published posts.",
    },
  ];
  if (!feed.length) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No posts yet"
        description="Describe an idea above and click Generate post, or write one yourself."
      />
    );
  }
  return (
    <section
      aria-label="Posts"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4"
    >
      {columns.map((col) => {
        const posts = feed.filter((p) => col.statuses.includes(p.status));
        const extra = posts.length - COLUMN_LIMIT;
        return (
          <BoardColumn
            key={col.key}
            title={col.title}
            count={posts.length}
            icon={col.icon}
            tone={col.tone}
            empty={col.empty}
            footer={
              extra > 0 ? (
                <Link
                  href={`/content?filter=${col.key}`}
                  className="block rounded-xl py-1.5 text-center text-xs font-semibold text-muted-foreground hover:bg-card hover:text-primary"
                >
                  + {extra} more
                </Link>
              ) : null
            }
          >
            {posts.slice(0, COLUMN_LIMIT).map((p) => (
              <PostTile
                key={p.id}
                post={p}
                canPublish={canPublish}
                aiImages={aiImages}
              />
            ))}
          </BoardColumn>
        );
      })}
    </section>
  );
}

/** One status in detail (full cards with every action): from the stat tiles, notifications and links. */
function FocusList({
  focus,
  feed,
  counts,
  canPublish,
  aiImages,
}: {
  focus: ContentFilter;
  feed: ContentCard[];
  counts: Record<ContentFilter, number>;
  canPublish: boolean;
  aiImages: boolean;
}) {
  return (
    <section aria-label="Posts" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/content">
            <ArrowLeft className="rtl:rotate-180" /> Board
          </Link>
        </Button>
        {CONTENT_FILTERS.filter((f) => f !== "all").map((f) => (
          <Link
            key={f}
            href={`/content?filter=${f}`}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
              f === focus
                ? "bg-primary text-primary-foreground shadow-md shadow-primary/25"
                : "bg-card text-muted-foreground shadow-card ring-1 ring-black/[0.035] hover:text-foreground dark:ring-white/[0.07]",
            )}
          >
            {FILTER_LABELS[f]}
            {counts[f] ? (
              <span className="ms-1.5 opacity-80">{counts[f]}</span>
            ) : null}
          </Link>
        ))}
      </div>
      {feed.length === 0 ? (
        <EmptyState
          icon={
            focus === "review"
              ? ClipboardCheck
              : focus === "ready"
                ? CircleCheck
                : focus === "scheduled"
                  ? CalendarClock
                  : Send
          }
          title={
            focus === "review"
              ? "Nothing to review"
              : focus === "ready"
                ? "Nothing ready to publish"
                : focus === "scheduled"
                  ? "Nothing scheduled"
                  : focus === "published"
                    ? "Nothing published yet"
                    : "No failed posts"
          }
          description="Generate a post above, or open another status."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {feed.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              canPublish={canPublish}
              aiImages={aiImages}
            />
          ))}
        </div>
      )}
    </section>
  );
}
