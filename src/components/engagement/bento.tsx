import { ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { IconBadge, InitialsAvatar, Pill, scoreTone, TONES, type Tone } from "@/components/app/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Engagement building blocks on top of the design-system kit (docs/DESIGN_SYSTEM.md): plain white cards, the
 * nested muted surface, the hero heading, the "Human NN%" badge and person lines. Presentational only.
 */

/** A plain white bento card (no heading). */
export const SURFACE = "rounded-[1.375rem] bg-card shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]";
/** A muted surface for things nested inside a card (options, quotes, sub-items). */
export const SUBTLE = "rounded-2xl bg-muted/50 ring-1 ring-black/[0.03] dark:bg-white/[0.03] dark:ring-white/[0.06]";

const STATUS_TONES: Record<string, Tone> = {
  DRAFT: "slate",
  PENDING: "orange",
  PENDING_APPROVAL: "orange",
  APPROVED: "green",
  POSTED_MANUALLY: "green",
  PUBLISHED: "green",
  DISCARDED: "slate",
  FAILED: "red",
  NEW: "blue",
  TRIAGED: "slate",
  REPLIED: "green",
  ARCHIVED: "slate",
};

function humanize(value: string): string {
  const s = value.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Draft / conversation status as a kit pill (posted and replied are green, discarded and archived neutral). */
export function StatusPill({ status, label, className }: { status: string; label?: string; className?: string }) {
  return (
    <Pill tone={STATUS_TONES[status] ?? "slate"} className={className}>
      {label ?? humanize(status)}
    </Pill>
  );
}

/** Radix tabs styled as the design system's white pill bar (server-safe class strings). */
export const PILL_TABS_LIST =
  "h-auto max-w-full flex-wrap gap-1 rounded-full bg-card/80 p-1 shadow-card ring-1 ring-black/[0.035] group-data-horizontal/tabs:h-auto dark:bg-card/60 dark:ring-white/[0.07]";
export const PILL_TABS_TRIGGER =
  "h-9 flex-none rounded-full px-4 font-semibold text-muted-foreground data-active:bg-primary/10 data-active:text-primary data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-primary/20 dark:data-active:text-primary";

/** "Human 92%": the local five-check score (0-100), colored by the score rule. */
export function HumanBadge({ score, className }: { score: number | null | undefined; className?: string }) {
  if (score === null || score === undefined || !Number.isFinite(score)) return null;
  const value = Math.round(score);
  return (
    <Pill tone={scoreTone(value)} icon={ShieldCheck} className={cn("shrink-0 tabular-nums", className)}>
      <span title="Local five-check human score, not an external AI detector">Human {value}%</span>
    </Pill>
  );
}

/** The heading of a hero composer: gradient icon tile, title, one muted line, actions at the end. */
export function HeroHeading({ icon: Icon, title, subtitle, actions }: { icon: LucideIcon; title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span
        aria-hidden
        className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30 md:size-14"
      >
        <Icon className="size-6 md:size-7" />
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="font-heading text-xl font-extrabold tracking-tight md:text-2xl">{title}</h2>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** A white card with a heading row: icon badge, title, optional muted line, count and actions. */
export function BentoCard({
  icon,
  tone = "blue",
  title,
  subtitle,
  count,
  actions,
  children,
  className,
  id,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  title: string;
  subtitle?: React.ReactNode;
  count?: number | string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} aria-label={title} className={cn(SURFACE, "p-5", className)}>
      <header className={cn("flex flex-wrap items-center gap-3", children ? "mb-4" : null)}>
        {icon ? <IconBadge icon={icon} tone={tone} /> : null}
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="font-heading text-[1.05rem] leading-snug font-bold tracking-tight">{title}</h2>
          {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        {count !== undefined ? (
          <span className={cn("flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-2 text-sm font-bold tabular-nums", TONES[tone].badge)}>{count}</span>
        ) : null}
        {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

const NOTE_TONES: Record<"slate" | "amber" | "blue" | "red" | "green", string> = {
  slate: "bg-muted/60 text-muted-foreground",
  amber: "bg-amber-50 text-amber-900 ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20",
  blue: "bg-blue-50 text-blue-900 ring-1 ring-blue-200/70 dark:bg-blue-500/10 dark:text-blue-200 dark:ring-blue-500/20",
  red: "bg-red-50 text-red-900 ring-1 ring-red-200/70 dark:bg-red-500/10 dark:text-red-200 dark:ring-red-500/20",
  green: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20",
};

/** A compact tinted note: one line of warning or advice, never a paragraph. */
export function Note({ tone = "slate", icon: Icon, children, className }: { tone?: keyof typeof NOTE_TONES; icon?: LucideIcon; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed", NOTE_TONES[tone], className)}>
      {Icon ? <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : null}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Avatar, name and role on one line; the name links to the person when `href` is set. */
export function PersonLine({
  name,
  role,
  href,
  size = 40,
  trailing,
  className,
}: {
  name: string;
  role?: string | null;
  href?: string;
  size?: number;
  trailing?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <InitialsAvatar name={name} size={size} />
      <div className="min-w-0 flex-1">
        {href ? (
          <Link href={href} dir="auto" className="block truncate text-sm font-semibold hover:text-primary">
            {name}
          </Link>
        ) : (
          <p dir="auto" className="truncate text-sm font-semibold">
            {name}
          </p>
        )}
        {role ? (
          <p dir="auto" className="truncate text-xs text-muted-foreground">
            {role}
          </p>
        ) : null}
      </div>
      {trailing}
    </div>
  );
}

/** A section heading inside the main column ("Suggestions", "Earlier comments"). */
export function GroupTitle({ title, icon: Icon, count, actions }: { title: string; icon?: LucideIcon; count?: number; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {Icon ? <Icon className="size-5 text-muted-foreground" aria-hidden /> : null}
      <h2 className="font-heading text-xl font-extrabold tracking-tight">{title}</h2>
      {count !== undefined ? <span className="rounded-full bg-card px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums shadow-card">{count}</span> : null}
      {actions ? <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Loading shape of the split pages: a hero and rows on the left, two side cards on the right. */
export function SplitSkeleton({ rows = 3, aside = true }: { rows?: number; aside?: boolean }) {
  return (
    <div className={cn("grid gap-6", aside && "xl:grid-cols-[minmax(0,1fr)_330px]")} aria-busy="true" aria-label="Loading">
      <div className="min-w-0 space-y-4">
        <Skeleton className="h-56 rounded-[1.75rem]" />
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-[1.375rem]" />
        ))}
      </div>
      {aside ? (
        <div className="space-y-6">
          <Skeleton className="h-72 rounded-[1.375rem]" />
          <Skeleton className="h-56 rounded-[1.375rem]" />
        </div>
      ) : null}
    </div>
  );
}

/** "Today", "1d ago", "5d ago": computed on the server (after a request read) so it never drifts on hydration. */
export function daysAgo(date: Date, now: Date): string {
  const days = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86_400_000));
  return days === 0 ? "Today" : `${days}d ago`;
}
