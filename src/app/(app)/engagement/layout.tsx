import { EngagementTabs } from "./engagement-tabs";

/** Engagement section (docs/REDESIGN_PLAN.md §4): Comments · Replies · People · Messages. Every one is a draft you send yourself. */
export default function EngagementLayout({ children }: LayoutProps<"/engagement">) {
  return (
    <div className="space-y-6">
      <EngagementTabs />
      {children}
    </div>
  );
}
