import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Design-system kit ("Bento", docs/DESIGN_SYSTEM.md): the building blocks every page uses so the app looks like one
 * product. Pure presentational components (server or client).
 */
export type Tone = "blue" | "green" | "violet" | "orange" | "pink" | "amber" | "red" | "slate" | "teal";

export const TONES: Record<Tone, { badge: string; soft: string; text: string; ring: string; column: string }> = {
  blue: { badge: "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300", soft: "bg-blue-50 dark:bg-blue-500/10", text: "text-blue-600 dark:text-blue-300", ring: "stroke-blue-500", column: "from-blue-100/80 to-blue-50/40 dark:from-blue-500/15 dark:to-transparent" },
  green: { badge: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", soft: "bg-emerald-50 dark:bg-emerald-500/10", text: "text-emerald-600 dark:text-emerald-300", ring: "stroke-emerald-500", column: "from-emerald-100/80 to-emerald-50/40 dark:from-emerald-500/15 dark:to-transparent" },
  violet: { badge: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300", soft: "bg-violet-50 dark:bg-violet-500/10", text: "text-violet-600 dark:text-violet-300", ring: "stroke-violet-500", column: "from-violet-100/80 to-violet-50/40 dark:from-violet-500/15 dark:to-transparent" },
  orange: { badge: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300", soft: "bg-orange-50 dark:bg-orange-500/10", text: "text-orange-600 dark:text-orange-300", ring: "stroke-orange-500", column: "from-orange-100/80 to-orange-50/40 dark:from-orange-500/15 dark:to-transparent" },
  pink: { badge: "bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300", soft: "bg-pink-50 dark:bg-pink-500/10", text: "text-pink-600 dark:text-pink-300", ring: "stroke-pink-500", column: "from-pink-100/80 to-pink-50/40 dark:from-pink-500/15 dark:to-transparent" },
  amber: { badge: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", soft: "bg-amber-50 dark:bg-amber-500/10", text: "text-amber-600 dark:text-amber-300", ring: "stroke-amber-500", column: "from-amber-100/80 to-amber-50/40 dark:from-amber-500/15 dark:to-transparent" },
  red: { badge: "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300", soft: "bg-red-50 dark:bg-red-500/10", text: "text-red-600 dark:text-red-300", ring: "stroke-red-500", column: "from-red-100/80 to-red-50/40 dark:from-red-500/15 dark:to-transparent" },
  slate: { badge: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300", soft: "bg-slate-50 dark:bg-slate-500/10", text: "text-slate-600 dark:text-slate-300", ring: "stroke-slate-400", column: "from-slate-100/80 to-slate-50/40 dark:from-slate-500/15 dark:to-transparent" },
  teal: { badge: "bg-teal-100 text-teal-600 dark:bg-teal-500/15 dark:text-teal-300", soft: "bg-teal-50 dark:bg-teal-500/10", text: "text-teal-600 dark:text-teal-300", ring: "stroke-teal-500", column: "from-teal-100/80 to-teal-50/40 dark:from-teal-500/15 dark:to-transparent" },
};

/** Score colors used everywhere (match scores, quality, profile score). */
export function scoreTone(score: number | null | undefined): Tone {
  if (score === null || score === undefined) return "slate";
  if (score >= 75) return "green";
  if (score >= 55) return "amber";
  return "red";
}

export function IconBadge({ icon: Icon, tone = "blue", size = "md", className }: { icon: LucideIcon; tone?: Tone; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "sm" ? "size-8 rounded-xl [&>svg]:size-4" : size === "lg" ? "size-12 rounded-2xl [&>svg]:size-6" : "size-10 rounded-xl [&>svg]:size-5";
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", box, TONES[tone].badge, className)} aria-hidden>
      <Icon />
    </span>
  );
}

/** A big friendly page header: title, a one-line status (may contain highlighted parts), actions on the right. */
export function PageTitle({ title, subtitle, actions, icon, tone = "blue", className }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; icon?: LucideIcon; tone?: Tone; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="flex min-w-0 items-center gap-4">
        {icon ? <IconBadge icon={icon} tone={tone} size="lg" /> : null}
        <div className="min-w-0">
          <h1 className="font-heading text-[2rem] leading-tight font-extrabold tracking-tight md:text-[2.5rem]">{title}</h1>
          {subtitle ? <p className="mt-1 text-base text-muted-foreground md:text-lg">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Highlighted fragment inside a subtitle ("1 interview this week"). */
export function Em({ children, tone = "blue" }: { children: React.ReactNode; tone?: Tone }) {
  return <span className={cn("font-semibold", TONES[tone].text)}>{children}</span>;
}

export function SectionTitle({ icon, title, tone = "blue", actions, className }: { icon?: LucideIcon; title: string; tone?: Tone; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      {icon ? <IconBadge icon={icon} tone={tone} size="sm" /> : null}
      <h2 className="font-heading text-lg font-bold tracking-tight">{title}</h2>
      {actions ? <div className="ms-auto flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Clickable stat tile: colored icon badge, label, big value, chevron. */
export function StatTile({ href, icon, tone, label, value, hint, active }: { href?: string; icon: LucideIcon; tone: Tone; label: string; value: React.ReactNode; hint?: string; active?: boolean }) {
  const body = (
    <div
      className={cn(
        "group flex h-full items-center gap-4 rounded-[1.375rem] bg-card p-4 shadow-card ring-1 ring-black/[0.035] transition duration-200 dark:ring-white/[0.07]",
        href && "hover:-translate-y-0.5 hover:shadow-card-hover",
        active && "ring-2 ring-primary/40",
      )}
    >
      <IconBadge icon={icon} tone={tone} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
        <p className="font-heading text-2xl font-extrabold tracking-tight">{value}</p>
        {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {href ? <ChevronRight className="size-5 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180" /> : null}
    </div>
  );
  return href ? (
    <Link href={href} className="rounded-[1.375rem] outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Circular score ring (0-100), colored by score. */
export function ScoreRing({ value, size = 56, stroke = 6, label, className }: { value: number | null; size?: number; stroke?: number; label?: string; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  const tone = scoreTone(value);
  return (
    <div className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }} role="img" aria-label={value === null ? "Not scored" : `${label ?? "Score"} ${value} out of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        {value !== null ? <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} className={TONES[tone].ring} /> : null}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={cn("font-heading font-extrabold", size >= 96 ? "text-3xl" : size >= 64 ? "text-xl" : "text-sm")}>{value ?? "–"}</span>
        {label && size >= 64 ? <span className="mt-0.5 text-[10px] font-medium text-muted-foreground">{label}</span> : null}
      </span>
    </div>
  );
}

/** Semicircle gauge for big scores (profile analysis). */
export function Gauge({ value, max = 100, caption, tone, size = 200 }: { value: number; max?: number; caption?: React.ReactNode; tone?: Tone; size?: number }) {
  const stroke = 16;
  const r = (size - stroke) / 2;
  const half = Math.PI * r;
  const p = Math.max(0, Math.min(1, value / max));
  const t = tone ?? scoreTone((value / max) * 100);
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <svg width={size} height={size / 2 + stroke / 2} viewBox={`0 0 ${size} ${size / 2 + stroke / 2}`} role="img" aria-label={`${value} out of ${max}`}>
        <path d={`M ${stroke / 2} ${size / 2} A ${r} ${r} 0 0 1 ${size - stroke / 2} ${size / 2}`} fill="none" strokeWidth={stroke} strokeLinecap="round" className="stroke-muted" />
        <path d={`M ${stroke / 2} ${size / 2} A ${r} ${r} 0 0 1 ${size - stroke / 2} ${size / 2}`} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={half} strokeDashoffset={half * (1 - p)} className={TONES[t].ring} />
      </svg>
      <p className="-mt-10 font-heading text-4xl font-extrabold tracking-tight">
        {value}
        <span className="text-xl font-bold text-muted-foreground"> / {max}</span>
      </p>
      {caption ? <p className="mt-1 text-sm text-muted-foreground">{caption}</p> : null}
    </div>
  );
}

/** A board column (posts by status, jobs by stage): tinted header with icon and count, then a stack of cards. */
export function BoardColumn({ title, count, icon: Icon, tone, children, empty, footer, className }: { title: string; count: number; icon: LucideIcon; tone: Tone; children?: React.ReactNode; empty?: React.ReactNode; footer?: React.ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col rounded-[1.375rem] bg-muted/50 ring-1 ring-black/[0.03] dark:bg-white/[0.03] dark:ring-white/[0.06]", className)}>
      <header className={cn("flex items-center gap-2 rounded-t-[1.375rem] bg-gradient-to-b px-4 py-3", TONES[tone].column)}>
        <Icon className={cn("size-5", TONES[tone].text)} aria-hidden />
        <h3 className="font-heading text-[0.95rem] font-bold">{title}</h3>
        <span className="ms-auto rounded-full bg-card/80 px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">{count}</span>
      </header>
      <div className="flex flex-1 flex-col gap-2.5 p-2.5">{count === 0 && empty ? <div className="flex flex-1 items-center justify-center p-4 text-center text-sm text-muted-foreground">{empty}</div> : children}</div>
      {footer ? <div className="px-3 pb-3">{footer}</div> : null}
    </section>
  );
}

/** The pastel gradient "hero" card (one per page at most). */
export function HeroCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(115deg,oklch(0.93_0.05_255),oklch(0.94_0.04_295)_55%,oklch(0.95_0.04_175))] p-5 shadow-card ring-1 ring-white/60 md:p-6 dark:bg-[linear-gradient(115deg,oklch(0.27_0.07_262),oklch(0.26_0.07_295)_55%,oklch(0.25_0.05_190))] dark:ring-white/10",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/40 blur-3xl dark:bg-white/5" />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Small rounded tag (language, keyword, status…). */
export function Pill({ children, tone = "slate", className, icon: Icon }: { children: React.ReactNode; tone?: Tone; className?: string; icon?: LucideIcon }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[tone].badge, className)}>
      {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Initials avatar with a stable pastel color (companies, people). */
export function InitialsAvatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const tones: Tone[] = ["blue", "green", "violet", "orange", "pink", "teal"];
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  const tone = tones[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % tones.length];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-bold", TONES[tone].badge, className)} style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>
      {initials}
    </span>
  );
}
