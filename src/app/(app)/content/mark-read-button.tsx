"use client";

import { CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";

import { markNotificationsReadAction } from "./actions";

export function MarkNotificationsReadButton() {
  const markRead = useServerAction(markNotificationsReadAction);
  return (
    <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={markRead.pending} onClick={() => markRead.run()}>
      <CheckCheck /> Mark all read
    </Button>
  );
}
