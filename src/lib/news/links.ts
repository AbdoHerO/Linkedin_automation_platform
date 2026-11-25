/** Link checks for the weekly news post (pure functions, unit-tested). */

/** Links in the post that are not links of the chosen stories (they are removed and block Auto Publish). */
export function unknownLinks(content: string, allowed: string[]): string[] {
  const ok = new Set(allowed.map((u) => u.replace(/\/+$/, "").toLowerCase()));
  const found = content.match(/https?:\/\/[^\s<>()"']+/g) ?? [];
  return [...new Set(found.map((u) => u.replace(/[.,;:!?]+$/, "")).filter((u) => !ok.has(u.replace(/\/+$/, "").toLowerCase())))];
}

/** Removes the given links and tidies the blank lines they leave. */
export function removeLinks(content: string, links: string[]): string {
  let out = content;
  for (const link of links) out = out.split(link).join("");
  return out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
