"use client";

import { useSyncExternalStore } from "react";

export type DateInput = string | number | Date | null | undefined;
export type DateTimeFormat = "datetime" | "date" | "time" | "time-seconds";

const OPTIONS: Record<DateTimeFormat, Intl.DateTimeFormatOptions> = {
  datetime: { dateStyle: "medium", timeStyle: "short" },
  date: { dateStyle: "medium" },
  time: { timeStyle: "short" },
  "time-seconds": { hour: "2-digit", minute: "2-digit", second: "2-digit" },
};

const subscribe = () => () => {};

/** `false` on the server and during hydration, `true` afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Deterministic text (fixed locale, UTC) — identical on the server and in the browser. */
export function formatStable(date: Date, format: DateTimeFormat = "datetime"): string {
  const text = new Intl.DateTimeFormat("en-GB", { ...OPTIONS[format], timeZone: "UTC" }).format(date);
  return format === "date" ? text : `${text} UTC`;
}

/** The viewer's own locale and timezone. Only call after hydration (or in event handlers). */
export function formatLocal(date: Date, format: DateTimeFormat = "datetime"): string {
  return new Intl.DateTimeFormat(undefined, OPTIONS[format]).format(date);
}

/**
 * Hydration-safe date display. Server-rendered HTML uses a stable UTC format; once the page is
 * interactive it switches to the viewer's locale and timezone. Server and client never disagree.
 */
export function DateTime({ value, format = "datetime", className }: { value: DateInput; format?: DateTimeFormat; className?: string }) {
  const hydrated = useHydrated();
  const date = toDate(value);
  if (!date) return null;
  return (
    <time dateTime={date.toISOString()} className={className}>
      {hydrated ? formatLocal(date, format) : formatStable(date, format)}
    </time>
  );
}
