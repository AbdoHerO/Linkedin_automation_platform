import { BookOpen, ChartColumn, CircleHelp, MessageSquare, PenLine, Puzzle, Quote, Repeat2, Scale, Zap, type LucideIcon } from "lucide-react";

import type { Tone } from "@/components/app/kit";
import { COMMENT_TYPE_INFO, type CommentTypeKey } from "@/lib/engagement/formats";

const META: Record<CommentTypeKey, { icon: LucideIcon; tone: Tone }> = {
  ADD_DATUM: { icon: ChartColumn, tone: "blue" },
  ADD_MISSING_CASE: { icon: Puzzle, tone: "teal" },
  RESPECTFUL_DISAGREE: { icon: Scale, tone: "orange" },
  EXTEND_ONE_LINE: { icon: Quote, tone: "blue" },
  ASK_REAL_QUESTION: { icon: CircleHelp, tone: "violet" },
  RECEIPT: { icon: BookOpen, tone: "orange" },
  CORRECTION: { icon: PenLine, tone: "amber" },
  REFRAME: { icon: Repeat2, tone: "pink" },
  ONE_LINER: { icon: Zap, tone: "green" },
};

/** The nine li-comment types as the cards show them: a short label, an icon and a tone. */
export function commentTypeMeta(type: string | null | undefined): { label: string; hint: string | null; icon: LucideIcon; tone: Tone } {
  const key = type && type in COMMENT_TYPE_INFO ? (type as CommentTypeKey) : null;
  if (!key) return { label: "Comment", hint: null, icon: MessageSquare, tone: "slate" };
  return { label: COMMENT_TYPE_INFO[key].label, hint: COMMENT_TYPE_INFO[key].hint, ...META[key] };
}
