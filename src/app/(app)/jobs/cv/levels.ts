import type { ExperienceLevel } from "@/lib/jobs/shared";

/** Short level names for tiles and subtitles (EXPERIENCE_LABELS keeps the long form for selects). */
export const LEVEL_SHORT: Record<ExperienceLevel, string> = {
  entry: "Entry level",
  junior: "Junior",
  mid: "Mid-level",
  senior: "Senior",
  lead: "Lead",
};
