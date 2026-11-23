import { ClipboardPaste, Unplug } from "lucide-react";

import { Pill, type Tone } from "@/components/app/kit";

/** Thread stages (linkedin-thread-monitor): hot needs attention now (orange), dormant and closed are neutral. */
const STAGE_TONES: Record<string, Tone> = {
  HOT: "orange",
  WARM: "amber",
  COOL: "blue",
  WATCH: "violet",
  COLD: "slate",
  DORMANT: "slate",
  CLOSED: "slate",
};

/** Fit with who you want to reach: opportunity green, peer blue, senior / mentor violet. */
export const TIER_TONES: Record<string, Tone> = {
  PROSPECT: "green",
  PEER: "blue",
  ASPIRATIONAL: "violet",
  OTHER: "slate",
};

// The enum values stay as stored; PROSPECT means "matches who you want to reach" (recruiters, hiring managers…).
export const TIER_LABELS: Record<string, string> = { PROSPECT: "Opportunity", PEER: "Peer", ASPIRATIONAL: "Senior / mentor", OTHER: "Other" };

export function StageBadge({ stage }: { stage: string }) {
  return (
    <Pill tone={STAGE_TONES[stage] ?? "slate"} className={stage === "CLOSED" ? "line-through" : undefined}>
      {stage[0] + stage.slice(1).toLowerCase()}
    </Pill>
  );
}

export function TierBadge({ tier }: { tier: string }) {
  return <Pill tone={TIER_TONES[tier] ?? "slate"}>{TIER_LABELS[tier] ?? tier}</Pill>;
}

export function SourceBadge({ source }: { source: string }) {
  return source === "APIFY" ? (
    <Pill tone="amber" icon={Unplug}>
      <span title="Third-party data (Apify), not official LinkedIn API">Third-party (Apify)</span>
    </Pill>
  ) : (
    <Pill tone="slate" icon={ClipboardPaste}>
      Pasted by you
    </Pill>
  );
}
