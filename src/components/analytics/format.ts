/**
 * Client-safe formatting for analytics. Every formatter returns null for a missing value so the
 * caller renders <Unavailable /> ("—", not available from an authorized source) — never "0".
 */

export const UNAVAILABLE_REASON = "Not available from an authorized source";

const intFmt = new Intl.NumberFormat("en-US");
const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function fmtInt(v: number | null | undefined): string | null {
  return typeof v === "number" && Number.isFinite(v) ? intFmt.format(v) : null;
}

export function fmtCompact(v: number | null | undefined): string | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.abs(v) < 10_000 ? intFmt.format(v) : compactFmt.format(v);
}

/** A ratio (0.0423) as a percentage ("4.23%"). */
export function fmtRatioPct(v: number | null | undefined, digits = 2): string | null {
  return typeof v === "number" && Number.isFinite(v) ? `${(v * 100).toFixed(digits)}%` : null;
}

/** An already-computed percentage (97.5) as "97.5%". */
export function fmtPct(v: number | null | undefined, digits = 1): string | null {
  return typeof v === "number" && Number.isFinite(v) ? `${v.toFixed(digits)}%` : null;
}

export function fmtMultiple(v: number | null | undefined): string | null {
  return typeof v === "number" && Number.isFinite(v) ? `${v.toFixed(2)}×` : null;
}

export function fmtUsd(v: number | null | undefined): string | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return v > 0 && v < 0.01 ? "< $0.01" : `$${v.toFixed(2)}`;
}

export function fmtDuration(seconds: number | null | undefined): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return null;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

export function humanizeKey(value: string): string {
  const lower = value.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** "2026-11-16" -> "Nov 16" (UTC, deterministic on server and client). */
export function shortDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
