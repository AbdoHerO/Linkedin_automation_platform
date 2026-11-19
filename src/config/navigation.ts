import {
  Activity,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  CirclePlay,
  GalleryHorizontalEnd,
  IdCard,
  Inbox,
  LayoutDashboard,
  MessagesSquare,
  Plug,
  Repeat2,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { title: "Overview", href: "/overview", icon: LayoutDashboard, description: "Dashboard and activity" },
      { title: "AI Content Studio", href: "/studio", icon: Sparkles, description: "Generate, edit and humanize posts" },
      { title: "Content Planner", href: "/planner", icon: CalendarRange, description: "Weekly and monthly strategy" },
      { title: "Calendar", href: "/calendar", icon: CalendarDays, description: "Drag-and-drop schedule" },
      { title: "Approval Center", href: "/approvals", icon: ShieldCheck, description: "Review before anything goes out" },
      { title: "Publishing", href: "/publishing", icon: Send, description: "History, retries and scheduled posts" },
    ],
  },
  {
    label: "Engagement",
    items: [
      { title: "Comments & Replies", href: "/engagement-assistant", icon: MessagesSquare, description: "Comment drafts and reply triage" },
      { title: "Profile Optimizer", href: "/profile", icon: IdCard, description: "12-part profile score and rewrites" },
      { title: "Carousel Studio", href: "/carousels", icon: GalleryHorizontalEnd, description: "Document posts and PDF export" },
      { title: "Repurposing", href: "/repurpose", icon: Repeat2, description: "Turn long content into a week of posts" },
      { title: "Leads & CRM", href: "/leads", icon: Users, description: "Leads, tags and follow-ups" },
      { title: "Inbox Assistant", href: "/inbox", icon: Inbox, description: "Triage imported conversations and DMs" },
      { title: "Engagement Monitor", href: "/engagement", icon: Activity, description: "Engagers, threads and follow-ups" },
    ],
  },
  {
    label: "Operations",
    items: [
      { title: "Analytics", href: "/analytics", icon: ChartColumn, description: "Available metrics and reports" },
      { title: "Automations", href: "/automations", icon: Workflow, description: "Workflows, schedules and history" },
      { title: "Integrations", href: "/integrations", icon: Plug, description: "LinkedIn, Claude and optional providers" },
      { title: "Settings", href: "/settings", icon: Settings, description: "Voice profile, policies and preferences" },
    ],
  },
  {
    label: "Help",
    items: [{ title: "Video guide", href: "/guide", icon: CirclePlay, description: "Every page explained, step by step" }],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);
