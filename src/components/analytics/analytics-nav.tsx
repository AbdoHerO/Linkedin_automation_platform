import { Info } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

const LINKS = [
  { key: "dashboard", href: "/analytics", label: "Dashboard" },
  { key: "metrics", href: "/analytics/metrics", label: "Metrics & imports" },
  { key: "audit", href: "/analytics/audit", label: "Content audit" },
  { key: "reports", href: "/analytics/reports", label: "Reports" },
] as const;

export type AnalyticsSection = (typeof LINKS)[number]["key"];

export function AnalyticsNav({ active }: { active: AnalyticsSection }) {
  return (
    <nav aria-label="Analytics sections" className="flex flex-wrap gap-1 border-b">
      {LINKS.map((l) => (
        <Link
          key={l.key}
          href={l.href}
          aria-current={l.key === active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm transition-colors",
            l.key === active ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

/** The permission note required on every analytics page. */
export function AnalyticsSourceNote() {
  return (
    <Alert>
      <Info />
      <AlertDescription>
        LinkedIn post analytics require the r_member_postAnalytics permission, which this app has not been granted. Impressions, reactions, comments and
        reposts therefore come only from what you import (manual entry or your LinkedIn analytics export). A dash (—) means not available from an authorized
        source — it is never a zero.
      </AlertDescription>
    </Alert>
  );
}
