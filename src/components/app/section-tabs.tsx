"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

export interface SectionTab {
  href: string;
  label: string;
  icon?: LucideIcon;
  /** Active only on this exact path (use it for the section's default tab). */
  exact?: boolean;
}

/** Which tab is active: the longest matching href wins; paths no tab claims fall back to `fallbackHref`. */
export function activeSectionTab(items: SectionTab[], pathname: string | null, fallbackHref?: string): string | null {
  if (pathname === null) return null;
  const matches = items
    .filter((item) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? fallbackHref ?? null;
}

function TabLinks({ items, label, active }: { items: SectionTab[]; label: string; active: string | null }) {
  return (
    <nav className="inline-flex max-w-full gap-1.5 overflow-x-auto rounded-2xl bg-card/80 p-1.5 shadow-card ring-1 ring-black/[0.035] [scrollbar-width:none] dark:ring-white/[0.07] [&::-webkit-scrollbar]:hidden" aria-label={label}>
      {items.map((item) => {
        const current = item.href === active;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-sm whitespace-nowrap transition",
              current ? "bg-primary/10 font-semibold text-primary" : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {Icon ? <Icon className="size-4" aria-hidden /> : null}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveTabLinks({ items, label, fallbackHref }: { items: SectionTab[]; label: string; fallbackHref?: string }) {
  return <TabLinks items={items} label={label} active={activeSectionTab(items, usePathname(), fallbackHref)} />;
}

/**
 * Simple link tabs for a section's sub-routes (Profile, Engagement). The pathname is unknown while
 * dynamic routes prerender, so the links render without a highlight until it resolves.
 */
export function SectionTabs({ items, label, fallbackHref }: { items: SectionTab[]; label: string; fallbackHref?: string }) {
  return (
    <Suspense fallback={<TabLinks items={items} label={label} active={null} />}>
      <ActiveTabLinks items={items} label={label} fallbackHref={fallbackHref} />
    </Suspense>
  );
}
