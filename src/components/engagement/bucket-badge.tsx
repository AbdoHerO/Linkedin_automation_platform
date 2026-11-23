import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  LEAD: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  SUBSTANCE: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  PEER: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  SUPPORT: "bg-muted text-muted-foreground",
  NOISE: "bg-destructive/10 text-destructive",
  RECRUITER: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  ASK: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  SPAM: "bg-destructive/10 text-destructive",
};

/** What each bucket gets (li-reply / li-inbox tables), shown under bucket headings. */
export const BUCKET_GUIDANCE: Record<string, string> = {
  LEAD: "A real answer in full, then one sentence of open door. Reply today.",
  SUBSTANCE: "Adds data, disagrees or extends: the longest reply on the thread.",
  PEER: "A name worth being seen next to: give them something.",
  SUPPORT: "A like, and 3-8 words at most. Reply to the first three only.",
  NOISE: "Pitch, spam or bad faith: no reply. Replying gives it reach.",
  RECRUITER: "Reply if the role is real (ask comp band, level, in-office); one line if not.",
  ASK: "Do it if it is cheap and specific; otherwise decline in one warm sentence plus the one answer.",
  SPAM: "Archive, no reply. The tells show which script it came from.",
};

/**
 * Display names. The stored bucket keys stay as the skills define them; LEAD reads as OPPORTUNITY for
 * a career (someone who may hire, refer or work with the owner).
 */
export const BUCKET_LABELS: Record<string, string> = { LEAD: "OPPORTUNITY" };

export function BucketBadge({ bucket, count, className }: { bucket: string; count?: number; className?: string }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent font-semibold tracking-wide", TONES[bucket] ?? "bg-muted text-muted-foreground", className)}>
      {BUCKET_LABELS[bucket] ?? bucket}
      {count !== undefined ? <span className="tabular-nums">{count}</span> : null}
    </Badge>
  );
}

/** "17 comments · 1 LEAD, 3 SUBSTANCE, …" — counts first (li-reply / li-inbox output format). */
export function BucketCounts({ label, total, noun, order, counts }: { label: string; total: number; noun: string; order: readonly string[]; counts: Record<string, number | undefined> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold tracking-wide">{label}</span>
      <span className="text-sm text-muted-foreground">
        · {total} {noun}
        {total === 1 ? "" : "s"} ·
      </span>
      {order.map((bucket) => (
        <BucketBadge key={bucket} bucket={bucket} count={counts[bucket] ?? 0} />
      ))}
    </div>
  );
}
