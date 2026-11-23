import { Bell } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export async function NotificationBell() {
  const user = await requireUser();
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  return (
    <Button variant="ghost" size="icon" asChild aria-label={`Notifications (${unread} unread)`}>
      <Link href="/content#notifications" className="relative">
        <Bell />
        {unread > 0 ? (
          <span className="absolute end-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-[#F43F5E] px-1 text-[10px] font-bold leading-4 text-white ring-2 ring-card">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
