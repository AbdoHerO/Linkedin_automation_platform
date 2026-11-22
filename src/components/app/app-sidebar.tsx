"use client";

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
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-[#0A66C2] text-white">
                  <LinkedInIcon className="size-4" />
                </div>
                <div className="grid flex-1 text-start text-sm leading-tight">
                  <span className="truncate font-semibold">LinkedIn AI Assistant</span>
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
        <p className="px-2 pb-1 text-[11px] leading-snug text-muted-foreground group-data-[collapsible=icon]:hidden">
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
