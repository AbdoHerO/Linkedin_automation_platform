import { Suspense } from "react";

import { AppSidebar } from "@/components/app/app-sidebar";
import { NotificationBell } from "@/components/app/notification-bell";
import { TopBar } from "@/components/app/top-bar";
import { UserMenu } from "@/components/app/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar
        account={
          <Suspense fallback={<Skeleton className="h-14 w-full rounded-2xl" />}>
            <UserMenu />
          </Suspense>
        }
      />
      <SidebarInset className="min-w-0">
        <TopBar>
          <Suspense fallback={<Skeleton className="size-10 rounded-xl" />}>
            <NotificationBell />
          </Suspense>
        </TopBar>
        <div className="min-w-0 flex-1 px-4 pt-2 pb-10 md:px-8 lg:px-10">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
