import Link from "next/link";

import { cn } from "@/lib/utils";

const ITEMS = [
  { key: "pipeline", href: "/jobs", label: "Pipeline" },
  { key: "cv", href: "/jobs/cv", label: "My CV" },
] as const;

/** The Pipeline | My CV switch, on the right of each Jobs page title. Each page says which one it is. */
export function JobsNav({ active }: { active: (typeof ITEMS)[number]["key"] }) {
  return (
    <nav aria-label="Jobs sections" className="inline-flex rounded-full bg-card p-1 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]">
      {ITEMS.map((item) => {
        const current = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "rounded-full px-5 py-2 text-sm font-semibold transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              current ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
