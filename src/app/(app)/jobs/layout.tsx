import { JobsNav } from "./jobs-nav";

export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <JobsNav />
      {children}
    </div>
  );
}
