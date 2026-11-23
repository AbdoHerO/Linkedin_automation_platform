import { PageTitle } from "@/components/app/kit";

import { EngagementTabs } from "./engagement-tabs";

/**
 * Engagement section: Comments · Replies · People · Messages. Every one is a draft you send yourself, and the
 * header says so once for the whole section.
 */
export default function EngagementLayout({ children }: LayoutProps<"/engagement">) {
  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageTitle title="Engagement" subtitle="Drafts you post yourself: LinkedIn does not let apps comment or message for you" />
        <EngagementTabs />
      </div>
      {children}
    </div>
  );
}
