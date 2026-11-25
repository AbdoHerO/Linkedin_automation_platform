import { getZonedParts, zonedToUtc } from "@/lib/time";

/**
 * When the next weekly tech news post goes out: the next chosen weekday at the chosen local time that is still
 * ahead and whose day has not been claimed by a run yet. Null when the feature is off.
 */
export function nextWeeklyNewsAt(
  w: { enabled: boolean; day: number; time: string; timezone: string; lastRunAt: Date | null },
  now = new Date(),
): Date | null {
  if (!w.enabled) return null;
  const [h = 10, m = 0] = w.time.split(":").map(Number);
  const today = getZonedParts(now, w.timezone);
  // Noon of the local day avoids any daylight-saving edge when stepping a day at a time.
  const noon = zonedToUtc(today.year, today.month, today.day, 12, 0, w.timezone).getTime();
  for (let i = 0; i <= 14; i++) {
    const p = getZonedParts(new Date(noon + i * 86_400_000), w.timezone);
    if (p.weekday !== w.day) continue;
    const at = zonedToUtc(p.year, p.month, p.day, h, m, w.timezone);
    const startOfDay = zonedToUtc(p.year, p.month, p.day, 0, 0, w.timezone);
    const alreadyRun = w.lastRunAt !== null && w.lastRunAt >= startOfDay;
    if (at > now && !alreadyRun) return at;
  }
  return null;
}
