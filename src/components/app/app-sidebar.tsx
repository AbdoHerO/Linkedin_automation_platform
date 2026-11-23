"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { LinkedInIcon } from "@/components/icons/linkedin-icon";
import { useDirection } from "@/components/ui/direction";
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
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { FOOTER_NAV, MAIN_NAV, isNavItemActive, type NavItem } from "@/config/navigation";

/** White sidebar: logo, the four sections, then Settings, the video guide and the account card. */
export function AppSidebar({ account }: { account?: React.ReactNode }) {
  const dir = useDirection();

  return (
    <Sidebar collapsible="icon" side={dir === "rtl" ? "right" : "left"} className="border-e-0">
      <SidebarHeader className="px-3 pt-5 pb-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="h-auto py-1.5 hover:bg-transparent">
              <Link href="/content">
                <div className="flex aspect-square size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:rounded-xl">
                  <LinkedInIcon className="size-5 group-data-[collapsible=icon]:size-4" />
                </div>
                <div className="grid flex-1 text-start leading-tight">
                  <span className="truncate font-heading text-base font-extrabold tracking-tight">LinkedIn</span>
                  <span className="truncate font-heading text-base font-extrabold tracking-tight">AI Assistant</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="px-1">
        {/* The pathname is URL data on dynamic routes: prerender the menu without highlighting, then stream it in. */}
        <Suspense fallback={<NavGroups pathname={null} />}>
          <ActiveNavGroups />
        </Suspense>
      </SidebarContent>
      <SidebarFooter className="gap-2 px-3 pb-4">
        <Suspense fallback={<NavList items={FOOTER_NAV} pathname={null} />}>
          <ActiveNavList items={FOOTER_NAV} />
        </Suspense>
        <SidebarSeparator className="mx-0 my-1" />
        {account}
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

function NavList({ items, pathname }: { items: NavItem[]; pathname: string | null }) {
  return (
    <SidebarMenu className="gap-1">
      {items.map((item) => (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton
            asChild
            isActive={isNavItemActive(item, pathname)}
            tooltip={item.title}
            className="h-11 rounded-xl px-3 text-[0.95rem] font-medium text-sidebar-foreground/80 [&>svg]:size-5 data-active:bg-primary/10 data-active:text-primary"
          >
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
