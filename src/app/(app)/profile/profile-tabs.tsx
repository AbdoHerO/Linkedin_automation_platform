"use client";

import { BookUser, Gauge, PenLine } from "lucide-react";

import { SectionTabs, type SectionTab } from "@/components/app/section-tabs";

const TABS: SectionTab[] = [
  { href: "/profile", label: "Analyze", icon: Gauge, exact: true },
  { href: "/profile/voice", label: "My voice", icon: PenLine },
  { href: "/profile/facts", label: "My career facts", icon: BookUser },
];

export function ProfileTabs() {
  return <SectionTabs items={TABS} label="Profile sections" />;
}
