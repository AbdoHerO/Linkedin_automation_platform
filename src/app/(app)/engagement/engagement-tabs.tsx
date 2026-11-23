"use client";

import { Mail, MessageSquare, MessagesSquare, Users } from "lucide-react";

import { SectionTabs, type SectionTab } from "@/components/app/section-tabs";

const TABS: SectionTab[] = [
  { href: "/engagement", label: "Comments", icon: MessageSquare, exact: true },
  { href: "/engagement/replies", label: "Replies", icon: MessagesSquare },
  { href: "/engagement/people", label: "People", icon: Users },
  { href: "/engagement/messages", label: "Messages", icon: Mail },
];

/** Engagement imports (/engagement/[id]) belong to People: who engaged with one of your posts. */
export function EngagementTabs() {
  return <SectionTabs items={TABS} label="Engagement sections" fallbackHref="/engagement/people" />;
}
