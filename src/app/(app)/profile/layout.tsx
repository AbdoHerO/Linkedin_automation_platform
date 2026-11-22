import { ProfileTabs } from "./profile-tabs";

/** Profile section (docs/REDESIGN_PLAN.md §4): Analyze · My voice · My career facts. */
export default function ProfileLayout({ children }: LayoutProps<"/profile">) {
  return (
    <div className="space-y-6">
      <ProfileTabs />
      {children}
    </div>
  );
}
