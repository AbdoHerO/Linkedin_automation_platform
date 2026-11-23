import { Ban, Bookmark, CalendarDays, CircleX, Send, Sparkles, Trophy, type LucideIcon } from "lucide-react";

import { Pill, type Tone } from "@/components/app/kit";
import { STAGE_LABELS, type JobStageValue } from "@/lib/jobs/shared";

/** One tone and icon per stage, used by the board, the list, the job page and its journey. */
export const STAGE_TONE: Record<JobStageValue, Tone> = {
  NEW: "teal",
  SAVED: "blue",
  APPLIED: "green",
  INTERVIEW: "violet",
  OFFER: "orange",
  REJECTED: "red",
  DISMISSED: "slate",
};

export const STAGE_ICON: Record<JobStageValue, LucideIcon> = {
  NEW: Sparkles,
  SAVED: Bookmark,
  APPLIED: Send,
  INTERVIEW: CalendarDays,
  OFFER: Trophy,
  REJECTED: CircleX,
  DISMISSED: Ban,
};

export function StagePill({ stage, className }: { stage: JobStageValue; className?: string }) {
  return (
    <Pill tone={STAGE_TONE[stage]} icon={STAGE_ICON[stage]} className={className}>
      {STAGE_LABELS[stage]}
    </Pill>
  );
}

/** Toast after a stage change (board, list and job page). */
export function stageChangedMessage(stage: string): string {
  return stage === "DISMISSED" ? "Dismissed. Find it again under “Dismissed” in the list." : `Moved to ${STAGE_LABELS[stage as JobStageValue] ?? stage}.`;
}
