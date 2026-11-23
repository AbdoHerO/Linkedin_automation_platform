import { EMPLOYMENT_TYPE_LABELS, type JobStageValue, type MatchAnalysisRecord } from "@/lib/jobs/shared";

/** A job as the board, the match cards and the list show it (serializable: dates are ISO strings). */
export interface JobCardView {
  id: string;
  source: "MANUAL" | "JSEARCH";
  title: string;
  company: string | null;
  location: string | null;
  workMode: string;
  employmentType: string | null;
  salary: string | null;
  postedAt: string | null;
  createdAt: string;
  appliedAt: string | null;
  stage: JobStageValue;
  matchScore: number | null;
  verdict: MatchAnalysisRecord["verdict"] | null;
  summary: string | null;
  /** First line of the owner's notes (board cards only). */
  note: string | null;
}

/** "Full-time" for JSearch's FULLTIME; free text (from a pasted ad) is shown as is. */
export function employmentLabel(value: string | null): string | null {
  if (!value) return null;
  return EMPLOYMENT_TYPE_LABELS[value.toUpperCase() as keyof typeof EMPLOYMENT_TYPE_LABELS] ?? value;
}
