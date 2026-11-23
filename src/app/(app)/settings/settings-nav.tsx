"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

// Minimal settings (docs/REDESIGN_PLAN.md): voice and career facts moved to Profile; team advocacy is out of scope.
const ITEMS = [
  { href: "/settings", label: "General" },
  { href: "/integrations", label: "LinkedIn connection" },
  { href: "/settings/agents", label: "AI agents (MCP)" },
  { href: "/settings/users", label: "Users" },
  { href: "/settings/policies", label: "Advanced: policies" },
  { href: "/settings/system", label: "Advanced: system & audit" },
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
