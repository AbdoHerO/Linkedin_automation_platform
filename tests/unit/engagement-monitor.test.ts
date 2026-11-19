import { describe, expect, it } from "vitest";

import {
  classifyThreadStage,
  engagersFromThread,
  parseCommentThread,
  parseEngagerLines,
  reconcileAnalysis,
  splitHeadline,
  threadStats,
} from "@/services/engagement-monitor";

describe("pasted engagers", () => {
  it("parses 'Name — Headline' lines with several separators, type prefixes and profile URLs", () => {
    const { engagers, skipped } = parseEngagerLines(
      [
        "Jane Doe — Head of Growth at Acme",
        "View Jane Doe’s profile",
        "• 2nd",
        "commenter: Omar Benali - CTO @ Souk Tech",
        "Jean-Pierre Martin | Founder, Studio JP",
        "liker: Sara Lee • 3rd+ — VP Sales at Northwind https://www.linkedin.com/in/sara-lee/",
        "Follow",
        "Jane Doe — Head of Growth at Acme",
        "Solo Name",
      ].join("\n"),
      "liker",
    );
    expect(engagers.map((e) => [e.index, e.type, e.name, e.headline])).toEqual([
      [1, "liker", "Jane Doe", "Head of Growth at Acme"],
      [2, "commenter", "Omar Benali", "CTO @ Souk Tech"],
      [3, "liker", "Jean-Pierre Martin", "Founder, Studio JP"],
      [4, "liker", "Sara Lee", "VP Sales at Northwind"],
      [5, "liker", "Solo Name", null],
    ]);
    expect(engagers[3].profileUrl).toBe("https://www.linkedin.com/in/sara-lee");
    expect(skipped).toEqual([{ line: 8, reason: "Duplicate of line 1" }]);
  });

  it("splits headlines into title and company only when the headline says so", () => {
    expect(splitHeadline("Director at Acme Corp | Speaker")).toEqual({ jobTitle: "Director", company: "Acme Corp" });
    expect(splitHeadline("Senior Advisor | Cloud · AI")).toEqual({ jobTitle: "Senior Advisor", company: null });
    expect(splitHeadline(null)).toEqual({ jobTitle: null, company: null });
  });
});

describe("comment threads (comment / reply organization)", () => {
  const thread = [
    "Jane Doe — Head of Growth at Acme",
    "We cut onboarding from 14 to 3 days with the same idea.",
    "",
    "> Sam Owner — Founder at You",
    "> What was the first step?",
    "",
    "Omar Benali — CTO at Souk Tech",
    "How do you measure activation?",
    "Like",
    "Reply",
    "",
    "> Jane Doe — Head of Growth at Acme",
    "> Same question here.",
    "",
    "Sam Owner — Founder at You",
    "Thanks everyone!",
  ].join("\n");

  it("nests replies, detects the owner and finds comments still waiting for a reply", () => {
    const { comments, skipped } = parseCommentThread(thread, "sam owner");
    expect(skipped).toEqual([]);
    expect(comments).toHaveLength(3);
    expect(comments[0].replies).toHaveLength(1);
    expect(comments[0].replies[0].isOwner).toBe(true);
    expect(comments[1].text).toBe("How do you measure activation?");
    expect(comments[2].isOwner).toBe(true);
    expect(threadStats(comments)).toEqual({ topLevel: 3, replies: 2, uniqueCommenters: 2, ownerReplies: 1, awaitingReply: [comments[1].index] });
    const people = engagersFromThread(comments);
    expect(people.map((p) => p.name)).toEqual(["Jane Doe", "Omar Benali"]);
    expect(people[0].comment).toMatch(/14 to 3 days/);
  });
});

describe("thread monitor timing matrix (linkedin-thread-monitor v2)", () => {
  const now = new Date("2026-11-19T12:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

  it("watches fresh comments and skips cold or dormant ones without a reply", () => {
    expect(classifyThreadStage({ commentedAt: hoursAgo(2), authorRepliedAt: null, hasAuthorReply: false }, now)).toMatchObject({
      stage: "WATCH",
      priority: "LOW",
      canReplyInThread: false,
      checkBackAt: "2026-11-19T15:00:00.000Z",
    });
    expect(classifyThreadStage({ commentedAt: hoursAgo(10), authorRepliedAt: null, hasAuthorReply: false }, now).stage).toBe("COLD");
    expect(classifyThreadStage({ commentedAt: hoursAgo(40), authorRepliedAt: null, hasAuthorReply: false }, now).stage).toBe("DORMANT");
  });

  it("maps author replies to hot / warm / cool windows", () => {
    expect(classifyThreadStage({ commentedAt: hoursAgo(10), authorRepliedAt: hoursAgo(1), hasAuthorReply: true }, now)).toMatchObject({
      stage: "HOT",
      priority: "HIGH",
      respondWithin: "90 minutes",
      canReplyInThread: true,
    });
    expect(classifyThreadStage({ commentedAt: hoursAgo(3), authorRepliedAt: hoursAgo(2.5), hasAuthorReply: true }, now).stage).toBe("HOT");
    expect(classifyThreadStage({ commentedAt: hoursAgo(20), authorRepliedAt: hoursAgo(8), hasAuthorReply: true }, now)).toMatchObject({ stage: "WARM", respondWithin: "2 hours" });
    expect(classifyThreadStage({ commentedAt: hoursAgo(20), authorRepliedAt: hoursAgo(15), hasAuthorReply: true }, now)).toMatchObject({ stage: "COOL", respondWithin: "4 hours" });
    expect(classifyThreadStage({ commentedAt: hoursAgo(48), authorRepliedAt: hoursAgo(30), hasAuthorReply: true }, now)).toMatchObject({ stage: "COOL", priority: "MEDIUM" });
  });

  it("never replies in-thread after 72h, after a deleted reply, or as a third chained reply", () => {
    const dormant = classifyThreadStage({ commentedAt: hoursAgo(100), authorRepliedAt: hoursAgo(90), hasAuthorReply: true }, now);
    expect(dormant).toMatchObject({ stage: "DORMANT", canReplyInThread: false, priority: "MEDIUM" });
    expect(dormant.guidance).toMatch(/write and send yourself/);
    expect(classifyThreadStage({ commentedAt: hoursAgo(10), authorRepliedAt: hoursAgo(1), hasAuthorReply: true, authorDeletedReply: true }, now).stage).toBe("CLOSED");
    expect(classifyThreadStage({ commentedAt: hoursAgo(10), authorRepliedAt: hoursAgo(1), hasAuthorReply: true, myRepliesInThread: 2 }, now)).toMatchObject({
      stage: "CLOSED",
      canReplyInThread: false,
    });
  });
});

describe("ICP analysis reconciliation (no invented or dropped engagers)", () => {
  it("drops unknown indexes and fills missing people as Other", () => {
    const { engagers } = parseEngagerLines("A One — CEO at X\nB Two — PM at Y\nC Three — Student");
    const result = reconcileAnalysis(engagers, {
      icpUsed: "B2B SaaS founders",
      engagers: [
        { index: 1, tier: "PROSPECT", reason: "CEO", seniority: "C_SUITE", signal: "UNKNOWN", followUp: "ADD_TO_CRM", followUpNote: "" },
        { index: 1, tier: "OTHER", reason: "dup", seniority: "UNKNOWN", signal: "UNKNOWN", followUp: "NONE", followUpNote: "" },
        { index: 9, tier: "PEER", reason: "invented", seniority: "FOUNDER", signal: "HIGH", followUp: "NONE", followUpNote: "" },
        { index: 2, tier: "PEER", reason: "PM", seniority: "MANAGER", signal: "UNKNOWN", followUp: "COMMENT_BACK", followUpNote: "" },
      ],
      commentThemes: [{ theme: "pricing", count: 2, exampleIndexes: [1, 9] }],
      summary: "s",
      warnings: [],
    });
    expect(result.engagers.map((e) => [e.index, e.tier])).toEqual([
      [1, "PROSPECT"],
      [2, "PEER"],
      [3, "OTHER"],
    ]);
    expect(result.tiers).toEqual({ PEER: 1, ASPIRATIONAL: 0, PROSPECT: 1, OTHER: 1 });
    expect(result.commentThemes[0].exampleIndexes).toEqual([1]);
    expect(result.warnings.join(" ")).toMatch(/not in the list/);
    expect(result.warnings.join(" ")).toMatch(/not classified/);
  });
});
