import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STAGE_TONES: Record<string, string> = {
  HOT: "bg-red-500/15 text-red-700 dark:text-red-300",
  WARM: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  COOL: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  WATCH: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  COLD: "bg-muted text-muted-foreground",
  DORMANT: "bg-muted text-muted-foreground",
  CLOSED: "bg-muted text-muted-foreground line-through",
};

const TIER_TONES: Record<string, string> = {
  PROSPECT: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  PEER: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  ASPIRATIONAL: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  OTHER: "bg-muted text-muted-foreground",
};

// The enum values stay as stored; PROSPECT means "matches who you want to reach" (recruiters, hiring managers…).
export const TIER_LABELS: Record<string, string> = { PROSPECT: "Opportunity", PEER: "Peer", ASPIRATIONAL: "Senior / mentor", OTHER: "Other" };

export function StageBadge({ stage }: { stage: string }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent font-medium", STAGE_TONES[stage] ?? "bg-muted")}>
      {stage[0] + stage.slice(1).toLowerCase()}
    </Badge>
  );
}

export function TierBadge({ tier }: { tier: string }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent font-medium", TIER_TONES[tier] ?? "bg-muted")}>
      {TIER_LABELS[tier] ?? tier}
    </Badge>
  );
}

export function SourceBadge({ source }: { source: string }) {
  return source === "APIFY" ? (
    <Badge variant="outline" title="Third-party data (Apify), not official LinkedIn API">
      Third-party (Apify)
    </Badge>
  ) : (
    <Badge variant="outline">Pasted by you</Badge>
  );
}
