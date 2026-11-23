import { Pill, TONES, type Tone } from "@/components/app/kit";
import { cn } from "@/lib/utils";

/** Bucket colors follow the design-system meanings: opportunity green, needs attention orange, noise red. */
export const BUCKET_TONES: Record<string, Tone> = {
  LEAD: "green",
  SUBSTANCE: "blue",
  PEER: "teal",
  SUPPORT: "slate",
  NOISE: "red",
  RECRUITER: "violet",
  ASK: "orange",
  SPAM: "red",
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
export const BUCKET_LABELS: Record<string, string> = { LEAD: "Opportunity", SUBSTANCE: "Substance", PEER: "Peer", SUPPORT: "Support", NOISE: "Noise", RECRUITER: "Recruiter", ASK: "Ask", SPAM: "Spam" };

export function bucketLabel(bucket: string): string {
  return BUCKET_LABELS[bucket] ?? bucket;
}

export function BucketBadge({ bucket, count, className }: { bucket: string; count?: number; className?: string }) {
  return (
    <Pill tone={BUCKET_TONES[bucket] ?? "slate"} className={className}>
      {bucketLabel(bucket)}
      {count !== undefined ? <span className="tabular-nums opacity-80">{count}</span> : null}
    </Pill>
  );
}

/** One tile per bucket, counts first (li-reply / li-inbox output format). */
export function BucketCounts({ order, counts }: { order: readonly string[]; counts: Record<string, number | undefined> }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {order.map((bucket) => {
        const tone = BUCKET_TONES[bucket] ?? "slate";
        const n = counts[bucket] ?? 0;
        return (
          <div key={bucket} className={cn("rounded-2xl px-3 py-2.5", TONES[tone].soft, !n && "opacity-60")}>
            <p className={cn("text-xs font-semibold", TONES[tone].text)}>{bucketLabel(bucket)}</p>
            <p className="font-heading text-2xl font-extrabold tracking-tight tabular-nums">{n}</p>
          </div>
        );
      })}
    </div>
  );
}
