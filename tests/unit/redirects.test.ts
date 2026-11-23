import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

/** Old pages merged into the four sections (docs/REDESIGN_PLAN.md §3) keep working from bookmarks. */
describe("redirects for merged pages", () => {
  it("sends every old route to its new home, temporarily (307)", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    const plain = Object.fromEntries(redirects.filter((r) => !r.has).map((r) => [r.source, r.destination]));
    expect(plain).toMatchObject({
      "/settings/voice": "/profile/voice",
      "/settings/story-bank": "/profile/facts",
      "/engagement-assistant": "/engagement",
      "/leads": "/engagement/people",
      "/leads/:id": "/engagement/people/:id",
      "/inbox": "/engagement/messages",
    });
    expect(redirects.every((r) => r.permanent === false)).toBe(true);
  });

  it("opens the Replies tab for /engagement-assistant?tab=replies (checked before the plain rule)", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    const withTab = redirects.findIndex((r) => r.source === "/engagement-assistant" && r.has?.some((h) => h.type === "query" && h.key === "tab" && h.value === "replies"));
    const plain = redirects.findIndex((r) => r.source === "/engagement-assistant" && !r.has);
    expect(withTab).toBeGreaterThanOrEqual(0);
    expect(redirects[withTab].destination).toBe("/engagement/replies");
    expect(withTab).toBeLessThan(plain);
  });

  it("never redirects a route that still exists in the Engagement section", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    expect(redirects.some((r) => r.source.startsWith("/engagement/") || r.source === "/engagement")).toBe(false);
  });
});
