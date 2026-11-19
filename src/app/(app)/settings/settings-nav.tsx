"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/settings", label: "General" },
  { href: "/settings/voice", label: "Voice profile" },
  { href: "/settings/story-bank", label: "Story bank" },
  { href: "/settings/policies", label: "Policies" },
  { href: "/settings/advocacy", label: "Team advocacy" },
  { href: "/settings/system", label: "System & audit" },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-1 border-b pb-2" aria-label="Settings sections">
      {ITEMS.map((item) => {
        const active = item.href === "/settings" ? pathname === "/settings" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn("rounded-md px-3 py-1.5 text-sm transition", active ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
