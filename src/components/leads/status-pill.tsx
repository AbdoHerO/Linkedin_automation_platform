import { CalendarClock } from "lucide-react";

import { Pill } from "@/components/app/kit";

import { formatDay, statusLabel, statusTone } from "./constants";

/** A person's status as a kit pill ("Opportunity" green, "In conversation" violet…). */
export function LeadStatusPill({ status, className }: { status: string; className?: string }) {
  return (
    <Pill tone={statusTone(status)} className={className}>
      {statusLabel(status)}
    </Pill>
  );
}

/** Follow-up date: orange "Follow-up due" when it is today or past, a quiet date otherwise. */
export function FollowUpPill({ date, due, className }: { date: Date | string | null | undefined; due: boolean; className?: string }) {
  const day = formatDay(date);
  if (!day) return null;
  return (
    <Pill tone={due ? "orange" : "slate"} icon={CalendarClock} className={className}>
      <span className="tabular-nums" title={due ? "Follow-up due" : "Follow-up"}>
        {due ? `Due ${day}` : day}
      </span>
    </Pill>
  );
}
