import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  // posts / approvals / generic
  DRAFT: "bg-muted text-muted-foreground",
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  PENDING_APPROVAL: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  SCHEDULED: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  PUBLISHING: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  PUBLISHED: "bg-[#0A66C2]/15 text-[#0A66C2] dark:text-sky-300",
  FAILED: "bg-destructive/15 text-destructive",
  REJECTED: "bg-destructive/10 text-destructive",
  INVALIDATED: "bg-muted text-muted-foreground line-through",
  ARCHIVED: "bg-muted text-muted-foreground",
  UNKNOWN: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
  SUCCEEDED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  IN_PROGRESS: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  // executions / jobs
  QUEUED: "bg-muted text-muted-foreground",
  RUNNING: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  CANCELLED: "bg-muted text-muted-foreground",
  COMPLETED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  // connection / integrations
  CONNECTED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  OPERATIONAL: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  EXPIRED: "bg-destructive/15 text-destructive",
  REVOKED: "bg-destructive/15 text-destructive",
  DISCONNECTED: "bg-muted text-muted-foreground",
  NOT_CONFIGURED: "bg-muted text-muted-foreground",
  CREDENTIALS_MISSING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  AUTHORIZATION_REQUIRED: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  PERMISSION_RESTRICTED: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
  TEMPORARILY_UNAVAILABLE: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
  ERROR: "bg-destructive/15 text-destructive",
  // verdicts
  PASS: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  REVIEW: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  FLAGGED: "bg-destructive/15 text-destructive",
  // leads
  NEW: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  QUALIFIED: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  CONTACTED: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  REPLIED: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-400",
  INTERESTED: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  CONVERTED: "bg-emerald-600/20 text-emerald-800 dark:text-emerald-300",
  NOT_INTERESTED: "bg-muted text-muted-foreground",
};

export function humanizeEnum(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((w, i) => (i === 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent font-medium", TONES[status] ?? "bg-muted text-muted-foreground", className)}>
      {label ?? humanizeEnum(status)}
    </Badge>
  );
}
