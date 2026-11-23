"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { LinkedInIcon } from "@/components/icons/linkedin-icon";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useDirection } from "@/components/ui/direction";
import { FOOTER_NAV, MAIN_NAV, isNavItemActive, type NavItem } from "@/config/navigation";

export function AppSidebar() {
  const dir = useDirection();

  return (
    <Sidebar collapsible="icon" side={dir === "rtl" ? "right" : "left"}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/content">
                <div className="flex aspect-square size-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0A66C2] to-[oklch(0.55_0.22_280)] text-white shadow-md shadow-[#0A66C2]/30">
                  <LinkedInIcon className="size-[18px]" />
                </div>
                <div className="grid flex-1 text-start text-sm leading-tight">
                  <span className="truncate font-semibold tracking-tight">LinkedIn AI Assistant</span>
                  <span className="truncate text-xs text-muted-foreground">Your career assistant</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {/* The pathname is URL data on dynamic routes: prerender the menu without highlighting, then stream it in. */}
        <Suspense fallback={<NavGroups pathname={null} />}>
          <ActiveNavGroups />
        </Suspense>
      </SidebarContent>
      <SidebarFooter>
        <Suspense fallback={<NavList items={FOOTER_NAV} pathname={null} />}>
          <ActiveNavList items={FOOTER_NAV} />
        </Suspense>
        <p className="mx-1 mb-1 flex items-start gap-2 rounded-xl border border-sidebar-border bg-background/60 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground group-data-[collapsible=icon]:hidden">
          <ShieldCheck className="mt-px size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Nothing is published without your approval.
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function ActiveNavGroups() {
  return <NavGroups pathname={usePathname()} />;
}

function NavGroups({ pathname }: { pathname: string | null }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">Workspace</SidebarGroupLabel>
      <SidebarGroupContent>
        <NavList items={MAIN_NAV} pathname={pathname} />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function ActiveNavList({ items }: { items: NavItem[] }) {
  return <NavList items={items} pathname={usePathname()} />;
}

function NavList({ items, pathname, size }: { items: NavItem[]; pathname: string | null; size?: "lg" }) {
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton asChild size={size} isActive={isNavItemActive(item, pathname)} tooltip={item.title}>
            <Link href={item.href}>
              <item.icon />
              <span>{item.title}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}
