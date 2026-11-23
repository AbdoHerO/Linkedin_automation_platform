/** Tiny animation toolkit for the code-rendered guide: everything is a pure function of time. */

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export const ease = {
  linear: (p: number) => p,
  outCubic: (p: number) => 1 - (1 - p) ** 3,
  inOutCubic: (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  outBack: (p: number) => {
    const c1 = 1.4;
    const c3 = c1 + 1;
    return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
  },
};

/** 0 → 1 between `start` and `start + duration`, eased. */
export function progress(t: number, start: number, duration: number, curve: (p: number) => number = ease.outCubic): number {
  if (duration <= 0) return t >= start ? 1 : 0;
  return curve(clamp((t - start) / duration));
}

/** Fades in at `start` and out at `end` (each over `fade` seconds). */
export function span(t: number, start: number, end: number, fade = 0.35): number {
  return Math.min(progress(t, start, fade), 1 - progress(t, end - fade, fade, ease.linear));
}

/** Rise-and-fade entrance: opacity and a translateY offset (px). */
export function enter(t: number, start: number, duration = 0.6, distance = 28): { opacity: number; transform: string } {
  const p = progress(t, start, duration);
  return { opacity: p, transform: `translateY(${(1 - p) * distance}px)` };
}
