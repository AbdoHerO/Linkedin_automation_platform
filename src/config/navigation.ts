import { BriefcaseBusiness, CirclePlay, IdCard, MessagesSquare, Settings, Sparkles, type LucideIcon } from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
  /** Path prefixes that light this item up (pages that now live inside the section). */
  match?: string[];
}

/**
 * The four sections of the personal career assistant (docs/REDESIGN_PLAN.md). Content is the landing page.
 * Older pages that were merged into a section keep their routes and light up that section's entry.
 */
export const MAIN_NAV: NavItem[] = [
  {
    title: "Content",
    href: "/content",
    icon: Sparkles,
    description: "Your posts in one place, from idea to publication",
    match: ["/content", "/studio", "/carousels", "/repurpose", "/planner", "/calendar", "/approvals", "/publishing", "/overview"],
  },
  { title: "Jobs", href: "/jobs", icon: BriefcaseBusiness, description: "Jobs that match your CV, applications and cover letters", match: ["/jobs"] },
  {
    title: "Engagement",
    href: "/engagement",
    icon: MessagesSquare,
    description: "Comments, replies, people and messages, drafted for you",
    match: ["/engagement", "/engagement-assistant", "/inbox", "/leads"],
  },
  { title: "Profile", href: "/profile", icon: IdCard, description: "Analyze and improve your LinkedIn profile", match: ["/profile"] },
];

/** Bottom of the sidebar: minimal settings and help. */
export const FOOTER_NAV: NavItem[] = [
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
    description: "LinkedIn connection, language, AI budget",
    match: ["/settings", "/integrations", "/analytics", "/automations"],
  },
  { title: "Video guide", href: "/guide", icon: CirclePlay, description: "Every page explained, step by step", match: ["/guide"] },
];

export const ALL_NAV_ITEMS = [...MAIN_NAV, ...FOOTER_NAV];

export function isNavItemActive(item: NavItem, pathname: string | null): boolean {
  if (pathname === null) return false;
  return (item.match ?? [item.href]).some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
