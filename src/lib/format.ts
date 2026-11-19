/**
 * Locale-stable number formatting. Server-rendered client components must produce the same text in
 * the browser, so counts use a fixed locale instead of `toLocaleString()` (which follows the server's
 * or the viewer's locale and can cause hydration mismatches).
 */
const COUNT = new Intl.NumberFormat("en-US");

export function formatCount(value: number): string {
  return COUNT.format(value);
}
