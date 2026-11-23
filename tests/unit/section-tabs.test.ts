import { describe, expect, it } from "vitest";

import { activeSectionTab, type SectionTab } from "@/components/app/section-tabs";

const ENGAGEMENT: SectionTab[] = [
  { href: "/engagement", label: "Comments", exact: true },
  { href: "/engagement/replies", label: "Replies" },
  { href: "/engagement/people", label: "People" },
  { href: "/engagement/messages", label: "Messages" },
];

describe("section tabs (Engagement)", () => {
  it("lights up the tab of the current route, sub-pages included", () => {
    expect(activeSectionTab(ENGAGEMENT, "/engagement", "/engagement/people")).toBe("/engagement");
    expect(activeSectionTab(ENGAGEMENT, "/engagement/replies", "/engagement/people")).toBe("/engagement/replies");
    expect(activeSectionTab(ENGAGEMENT, "/engagement/people/cl0abc", "/engagement/people")).toBe("/engagement/people");
    expect(activeSectionTab(ENGAGEMENT, "/engagement/messages", "/engagement/people")).toBe("/engagement/messages");
  });

  it("puts engagement imports (/engagement/[id]) under People", () => {
    expect(activeSectionTab(ENGAGEMENT, "/engagement/cl0import123", "/engagement/people")).toBe("/engagement/people");
  });

  it("highlights nothing while the pathname is unknown", () => {
    expect(activeSectionTab(ENGAGEMENT, null, "/engagement/people")).toBeNull();
  });
});
