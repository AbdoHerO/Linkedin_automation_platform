import { UserRound } from "lucide-react";

import { PageTitle } from "@/components/app/kit";

import { ProfileTabs } from "./profile-tabs";

/** Section header shared by the three Profile tabs: icon, "Your LinkedIn profile", the tabs, the tab's actions on the end. */
export function ProfileHeader({ subtitle, actions }: { subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <PageTitle icon={UserRound} title="Your LinkedIn profile" subtitle={subtitle} actions={actions} />
      <ProfileTabs />
    </div>
  );
}
