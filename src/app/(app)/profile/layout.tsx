/**
 * Profile section (docs/REDESIGN_PLAN.md §4): Analyze · My voice · My career facts.
 * Each tab renders the shared ProfileHeader (title, tabs and that tab's actions).
 */
export default function ProfileLayout({ children }: LayoutProps<"/profile">) {
  return <div className="space-y-6">{children}</div>;
}
