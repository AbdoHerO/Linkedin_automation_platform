"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/jobs", label: "Jobs and applications" },
  { href: "/jobs/cv", label: "My CV" },
];

export function JobsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 border-b pb-2" aria-label="Jobs sections">
      {ITEMS.map((item) => {
        const active = item.href === "/jobs" ? pathname !== "/jobs/cv" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-sm transition", active ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
