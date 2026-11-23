"use client";

import { toDate, useHydrated, type DateInput } from "@/components/app/date-time";

/**
 * "14 Nov" (the year only when it is not the current one). Hydration-safe like DateTime: a stable UTC text on the
 * server, the viewer's locale and timezone once interactive.
 */
export function ShortDate({ value, className }: { value: DateInput; className?: string }) {
  const hydrated = useHydrated();
  const date = toDate(value);
  if (!date) return null;
  const sameYear = hydrated ? date.getFullYear() === new Date().getFullYear() : date.getUTCFullYear() === new Date().getUTCFullYear();
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) };
  const text = hydrated ? new Intl.DateTimeFormat(undefined, options).format(date) : new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(date);
  return (
    <time dateTime={date.toISOString()} className={className}>
      {text}
    </time>
  );
}
