"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

// Minimal settings (docs/REDESIGN_PLAN.md): voice and career facts moved to Profile; team advocacy is out of scope.
const ITEMS = [
  { href: "/settings", label: "General" },
  { href: "/integrations", label: "LinkedIn connection" },
  { href: "/settings/email", label: "Email (Gmail)" },
  { href: "/settings/agents", label: "AI agents (MCP)" },
  { href: "/settings/users", label: "Users" },
  { href: "/settings/policies", label: "Advanced: policies" },
  { href: "/settings/system", label: "Advanced: system & audit" },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className={"inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-border/70 bg-muted/60 p-1"} aria-label="Settings sections">
      {ITEMS.map((item) => {
        const active = item.href === "/settings" ? pathname === "/settings" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn("rounded-lg px-3.5 py-1.5 text-sm transition", active ? "bg-card font-medium text-foreground shadow-sm ring-1 ring-border/60" : "text-muted-foreground hover:bg-background/70 hover:text-foreground")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
