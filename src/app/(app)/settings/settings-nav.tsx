"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

// Minimal settings (docs/REDESIGN_PLAN.md): voice and career facts moved to Profile; team advocacy is out of scope.
const ITEMS = [
  { href: "/settings", label: "General" },
  { href: "/settings/keys", label: "API keys" },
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
    <nav className={"inline-flex max-w-full gap-1.5 overflow-x-auto rounded-2xl bg-card/80 p-1.5 shadow-card ring-1 ring-black/[0.035] [scrollbar-width:none] dark:ring-white/[0.07] [&::-webkit-scrollbar]:hidden"} aria-label="Settings sections">
      {ITEMS.map((item) => {
        const active = item.href === "/settings" ? pathname === "/settings" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn("shrink-0 rounded-xl px-4 py-2 text-sm whitespace-nowrap transition", active ? "bg-primary/10 font-semibold text-primary" : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground")}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
