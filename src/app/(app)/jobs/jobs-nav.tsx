"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/jobs", label: "Jobs and applications" },
  { href: "/jobs/cv", label: "My CV" },
];

/** Reads the URL: render inside <Suspense> (the URL is request data on the dynamic /jobs/[id] route). */
export function ActiveJobsNav() {
  return <JobsNav pathname={usePathname()} />;
}

export function JobsNav({ pathname }: { pathname: string | null }) {
  return (
    <nav className={"inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-border/70 bg-muted/60 p-1"} aria-label="Jobs sections">
      {ITEMS.map((item) => {
        const active = pathname === null ? false : item.href === "/jobs" ? pathname !== "/jobs/cv" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-lg px-3.5 py-1.5 text-sm transition", active ? "bg-card font-medium text-foreground shadow-sm ring-1 ring-border/60" : "text-muted-foreground hover:bg-background/70 hover:text-foreground")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
