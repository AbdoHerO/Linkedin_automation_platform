import { describe, expect, it } from "vitest";

import { buildAuditPromptInput, sanitizeAuditOutput } from "@/agents/insights-agent";
import { aggregateEngagementRate, bucketKey, bucketKeys, flattenForCsv, reportToCsv, resolveRange, sumAvailable } from "@/services/analytics";
import {
  auditConfidence,
  commentRatio,
  computeAudit,
  confidenceNote,
  deriveMetrics,
  engagementRate,
  groupStats,
  lengthBucket,
  rankPosts,
  reachMultiple,
  saveSendRate,
  type AuditPostRow,
} from "@/services/content-audit";
import { mapHeaders, parseFlexibleDate, parseMetricNumber, parsePostAnalyticsCsv, POST_ANALYTICS_SYNONYMS } from "@/services/metrics-import";

const m = (impressions: number | null, reactions: number | null, comments: number | null, reposts: number | null, followerCount: number | null = null) => ({
  impressions,
  reactions,
  comments,
  reposts,
  followerCount,
});

describe("li-audit metric formulas (null = not available, never zero)", () => {
  it("engagement rate = (reactions + comments + reposts) / impressions", () => {
    expect(engagementRate(m(1000, 40, 8, 2))).toBeCloseTo(0.05);
    expect(engagementRate(m(1000, 0, 0, 0))).toBe(0); // a real zero stays zero
  });

  it("engagement rate is null when any input is missing or impressions are 0", () => {
    expect(engagementRate(m(null, 40, 8, 2))).toBeNull();
    expect(engagementRate(m(1000, null, 8, 2))).toBeNull();
    expect(engagementRate(m(1000, 40, null, 2))).toBeNull();
    expect(engagementRate(m(1000, 40, 8, null))).toBeNull();
    expect(engagementRate(m(0, 0, 0, 0))).toBeNull();
  });

  it("comment ratio = comments / reactions (null without reactions)", () => {
    expect(commentRatio({ comments: 10, reactions: 40 })).toBeCloseTo(0.25);
    expect(commentRatio({ comments: 0, reactions: 40 })).toBe(0);
    expect(commentRatio({ comments: 3, reactions: 0 })).toBeNull();
    expect(commentRatio({ comments: null, reactions: 40 })).toBeNull();
    expect(commentRatio({ comments: 3, reactions: null })).toBeNull();
  });

  it("reach multiple = impressions / followers (null without followers)", () => {
    expect(reachMultiple({ impressions: 5000, followerCount: 2000 })).toBeCloseTo(2.5);
    expect(reachMultiple({ impressions: 5000, followerCount: null })).toBeNull();
    expect(reachMultiple({ impressions: null, followerCount: 2000 })).toBeNull();
    expect(reachMultiple({ impressions: 5000, followerCount: 0 })).toBeNull();
  });

  it("save/send rate only when saves, sends and impressions are all known", () => {
    expect(saveSendRate({ impressions: 1000, saves: 5, sends: 5 })).toBeCloseTo(0.01);
    expect(saveSendRate({ impressions: 1000, saves: 5, sends: null })).toBeNull();
    expect(deriveMetrics(null)).toEqual({ engagementRate: null, commentRatio: null, reachMultiple: null, saveSendRate: null });
  });
});

function row(ref: string, metrics: ReturnType<typeof m> | null, extra: Partial<AuditPostRow> = {}): AuditPostRow {
  const full = metrics ? { ...metrics, membersReached: null, saves: null, sends: null, capturedAt: "2026-11-01T00:00:00.000Z", source: "MANUAL" } : null;
  return {
    ref,
    kind: "IMPORTED",
    id: ref,
    label: `Post ${ref}`,
    hook: `Hook ${ref}`,
    url: null,
    publishedAt: "2026-10-01T09:00:00.000Z",
    weekday: "Thursday",
    hour: 9,
    format: "TEXT",
    lengthChars: 900,
    lengthBucket: "MEDIUM",
    hookFormulaId: null,
    hookFormula: null,
    theme: null,
    metrics: full,
    ...deriveMetrics(full),
    ...extra,
  };
}

describe("ranking (engagement rate and reach multiple, not impressions)", () => {
  it("ranks the 900-impression / 40-comment post above the 12,000-impression / 6-comment post", () => {
    const small = row("P1", m(900, 30, 40, 2));
    const big = row("P2", m(12000, 50, 6, 1));
    const { ranked, top, bottom } = rankPosts([big, small]);
    expect(ranked.map((r) => r.ref)).toEqual(["P1", "P2"]);
    expect(top.map((r) => r.ref)).toEqual(["P1"]);
    expect(bottom.map((r) => r.ref)).toEqual(["P2"]);
  });

  it("excludes posts without a computable engagement rate and never overlaps top/bottom", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`P${i + 1}`, m(1000, 10 + i, 1, 0, 500)));
    rows.push(row("P13", m(null, 10, 1, 0)));
    rows.push(row("P14", null));
    const { ranked, top, bottom } = rankPosts(rows);
    expect(ranked).toHaveLength(12);
    expect(top).toHaveLength(5);
    expect(bottom).toHaveLength(5);
    expect(top[0].ref).toBe("P12");
    expect(bottom[0].ref).toBe("P1"); // worst first
    expect(top.some((t) => bottom.includes(t))).toBe(false);
  });

  it("splits small sets in half and breaks ties with reach multiple", () => {
    const rows = [row("P1", m(1000, 50, 0, 0, 2000)), row("P2", m(1000, 50, 0, 0, 500)), row("P3", m(1000, 10, 0, 0))];
    const { top, bottom, reachTop } = rankPosts(rows);
    expect(top.map((r) => r.ref)).toEqual(["P2", "P1"]);
    expect(bottom.map((r) => r.ref)).toEqual(["P3"]);
    expect(reachTop[0].ref).toBe("P2");
  });
});

describe("confidence", () => {
  it("says no conclusion can be drawn with about 6 posts", () => {
    expect(auditConfidence(6)).toBe("INSUFFICIENT");
    expect(confidenceNote("INSUFFICIENT", 6)).toMatch(/no conclusion can be drawn/i);
    expect(auditConfidence(10)).toBe("LOW");
    expect(auditConfidence(25)).toBe("MEDIUM");
    expect(auditConfidence(30)).toBe("HIGH");
  });

  it("computes groups over rankable posts only", () => {
    const rows = [
      row("P1", m(1000, 80, 10, 0), { hookFormula: "#3 Mistake Confession" }),
      row("P2", m(1000, 60, 10, 0), { hookFormula: "#3 Mistake Confession" }),
      row("P3", m(1000, 5, 0, 0), { hookFormula: "#7 List" }),
      row("P4", null, { hookFormula: "#7 List" }),
    ];
    const groups = groupStats(rows, (r) => r.hookFormula);
    expect(groups[0]).toMatchObject({ key: "#3 Mistake Confession", n: 2 });
    expect(groups[0].meanEngagementRate).toBeCloseTo(0.08);
    expect(groups[1]).toMatchObject({ key: "#7 List", n: 1 });
    expect(lengthBucket(null)).toBe("UNKNOWN");
    expect(lengthBucket(500)).toBe("SHORT");
    expect(lengthBucket(1000)).toBe("MEDIUM");
    expect(lengthBucket(1800)).toBe("LONG");
  });

  it("clamps the model's confidence to the data and drops unknown post refs", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`P${i + 1}`, m(1000, 10 + i, 1, 0)));
    const computation = computeAudit(rows);
    expect(computation.confidence).toBe("LOW");
    const ai = sanitizeAuditOutput(
      {
        headline: "x",
        findings: [{ claim: "c", evidence: "e", dimension: "HOOK_FORMULA", refs: ["P1", "P2", "P99"], n: 6, confidence: "HIGH" }],
        stop: "s",
        doMore: null,
        dayTime: "nothing",
        caveats: [],
        planHints: [],
      },
      computation,
      new Set(rows.map((r) => r.ref)),
    );
    expect(ai.findings[0].confidence).toBe("LOW");
    expect(ai.findings[0].refs).toEqual(["P1", "P2"]);
  });

  it("renders unavailable metrics as — in the prompt table, never as 0", () => {
    const rows = Array.from({ length: 10 }, (_, i) => row(`P${i + 1}`, m(1000, 10 + i, 1, 0)));
    rows.push(row("P11", m(500, null, 2, 0, 300)));
    const input = buildAuditPromptInput(rows, computeAudit(rows), "UTC");
    const p11 = input.postsTable.split("\n").find((l) => l.startsWith("P11 "))!;
    expect(p11).toContain("| — |");
    expect(p11).toContain("1.67x");
    expect(input.groupsTable).toContain("weekday (check LAST)");
  });
});

describe("CSV value parsing", () => {
  it("treats blank, '-' and N/A as not available and keeps real zeros", () => {
    for (const blank of ["", "  ", "-", "—", "N/A", "n/a", "null"]) expect(parseMetricNumber(blank)).toEqual({ value: null });
    expect(parseMetricNumber("0")).toEqual({ value: 0 });
    expect(parseMetricNumber("1,234")).toEqual({ value: 1234 });
    expect(parseMetricNumber("1 234")).toEqual({ value: 1234 });
    expect(parseMetricNumber("1.234")).toEqual({ value: 1234 });
  });

  it("rejects abbreviations, decimals and negatives instead of guessing", () => {
    expect(parseMetricNumber("1.2K").error).toMatch(/exact number/);
    expect(parseMetricNumber("12.5").error).toBeTruthy();
    expect(parseMetricNumber("-3").error).toBeTruthy();
    expect(parseMetricNumber("abc").error).toBeTruthy();
  });

  it("parses export dates", () => {
    expect(parseFlexibleDate("2026-11-03").value?.toISOString()).toBe("2026-11-03T12:00:00.000Z");
    expect(parseFlexibleDate("11/03/2026").value?.toISOString().slice(0, 10)).toBe("2026-11-03");
    expect(parseFlexibleDate("11/03/2026", "DMY").value?.toISOString().slice(0, 10)).toBe("2026-03-11");
    expect(parseFlexibleDate("25/03/2026").value?.toISOString().slice(0, 10)).toBe("2026-03-25");
    expect(parseFlexibleDate("Nov 3, 2026").value?.toISOString().slice(0, 10)).toBe("2026-11-03");
    expect(parseFlexibleDate("3 Sept 2026").value?.toISOString().slice(0, 10)).toBe("2026-09-03");
    expect(parseFlexibleDate("31/02/2026").error).toBeTruthy();
    expect(parseFlexibleDate("").value).toBeNull();
  });
});

describe("LinkedIn analytics export header mapping", () => {
  it("maps flexible headers and reports unmapped columns", () => {
    const mapping = mapHeaders(["Post URL", "Post publish date", "Impressions (organic)", "Likes", "Comments", "Shares", "Clicks", "Engagement rate"], POST_ANALYTICS_SYNONYMS);
    expect(Object.fromEntries(mapping.mapped.map((x) => [x.column, x.field]))).toEqual({
      "Post URL": "url",
      "Post publish date": "publishedAt",
      "Impressions (organic)": "impressions",
      Likes: "reactions",
      Comments: "comments",
      Shares: "reposts",
    });
    expect(mapping.unmapped).toEqual(["Clicks", "Engagement rate"]);
  });

  it("skips preamble rows, keeps blanks as null and reports bad rows with their row number", () => {
    const csv = [
      "Content analytics export,,,",
      "Note: data for the selected period,,,",
      "Post URL,Post publish date,Impressions,Reactions,Comments,Reposts,Clicks",
      "https://www.linkedin.com/feed/update/urn:li:activity:111/,11/03/2026,1200,40,8,,15",
      "https://www.linkedin.com/feed/update/urn:li:activity:222,11/05/2026,900,0,0,0,3",
      "https://example.com/post/3,11/06/2026,100,1,1,1,0",
      "https://www.linkedin.com/feed/update/urn:li:activity:444,11/07/2026,1.5K,3,1,0,0",
    ].join("\n");
    const preview = parsePostAnalyticsCsv(csv);
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[0]).toMatchObject({ url: "https://www.linkedin.com/feed/update/urn:li:activity:111", urn: "urn:li:activity:111" });
    expect(preview.rows[0].metrics).toMatchObject({ impressions: 1200, reactions: 40, comments: 8, reposts: null, saves: null });
    expect(preview.rows[1].metrics).toMatchObject({ reactions: 0, comments: 0, reposts: 0 });
    expect(preview.errors.map((e) => e.row)).toEqual([6, 7]);
    expect(preview.unmappedColumns).toEqual(["Clicks"]);
  });

  it("merges LinkedIn's side-by-side TOP POSTS tables by URL (never by row position)", () => {
    const csv = [
      "Post URL,Post publish date,Engagements,,Post URL,Post publish date,Impressions",
      "https://www.linkedin.com/posts/a,11/01/2026,50,,https://www.linkedin.com/posts/b,11/02/2026,9000",
      "https://www.linkedin.com/posts/b,11/02/2026,30,,https://www.linkedin.com/posts/a,11/01/2026,1500",
    ].join("\n");
    const preview = parsePostAnalyticsCsv(csv);
    const byUrl = Object.fromEntries(preview.rows.map((r) => [r.url, r.metrics.impressions]));
    expect(byUrl).toEqual({ "https://www.linkedin.com/posts/a": 1500, "https://www.linkedin.com/posts/b": 9000 });
    expect(preview.unmappedColumns).toContain("Engagements");
    expect(preview.warnings[0]).toMatch(/side-by-side/);
  });

  it("refuses files without an identifier or without metric columns", () => {
    expect(() => parsePostAnalyticsCsv("Impressions,Reactions\n100,4")).toThrow(/Post URL or post text/);
    expect(() => parsePostAnalyticsCsv("Post URL,Post publish date\nhttps://www.linkedin.com/posts/a,11/01/2026")).toThrow(/metric columns/);
  });
});

describe("analytics dashboard helpers", () => {
  const now = new Date("2026-11-19T15:30:00.000Z");

  it("resolves presets and custom ranges (UTC days, exclusive end)", () => {
    const today = resolveRange({ range: "today" }, now);
    expect([today.from.toISOString(), today.to.toISOString()]).toEqual(["2026-11-19T00:00:00.000Z", "2026-11-20T00:00:00.000Z"]);
    const week = resolveRange({ range: "7d" }, now);
    expect(week.from.toISOString()).toBe("2026-11-13T00:00:00.000Z");
    expect(resolveRange({}, now).key).toBe("30d");
    const custom = resolveRange({ range: "custom", from: "2026-10-01", to: "2026-10-31" }, now);
    expect(custom).toMatchObject({ key: "custom", days: 31, fromDay: "2026-10-01", toDay: "2026-10-31" });
    const bad = resolveRange({ range: "custom", from: "2026-10-31", to: "2026-10-01" }, now);
    expect(bad.key).toBe("30d");
    expect(bad.error).toMatch(/start date/);
  });

  it("buckets by UTC day or Monday-based week", () => {
    expect(bucketKey(new Date("2026-11-19T23:00:00Z"), "day")).toBe("2026-11-19");
    expect(bucketKey(new Date("2026-11-19T23:00:00Z"), "week")).toBe("2026-11-16");
    expect(bucketKeys(resolveRange({ range: "7d" }, now), "day")).toHaveLength(7);
  });

  it("never turns missing data into zero", () => {
    expect(sumAvailable([null, null])).toBeNull();
    expect(sumAvailable([null, 0])).toBe(0);
    expect(sumAvailable([3, null, 4])).toBe(7);
    expect(aggregateEngagementRate([{ impressions: 100, reactions: null, comments: 1, reposts: 0 }])).toBeNull();
    expect(aggregateEngagementRate([m(100, 5, 0, 0), m(300, 5, 5, 5), m(null, 9, 9, 9)])).toBeCloseTo(0.05);
  });

  it("exports reports as CSV with empty cells for unavailable values", () => {
    expect(flattenForCsv({ a: { b: 1, c: null }, list: [{ x: "y" }] })).toEqual([
      ["a.b", 1],
      ["a.c", null],
      ["list[1].x", "y"],
    ]);
    const csv = reportToCsv({
      title: "Performance",
      type: "WEEKLY_PERFORMANCE",
      periodStart: null,
      periodEnd: null,
      summary: "=HYPERLINK(\"http://evil\")",
      createdAt: new Date("2026-11-19T00:00:00Z"),
      data: { metrics: { impressions: null, reactions: 0 } },
    });
    expect(csv).toContain("metrics.impressions,\r\n");
    expect(csv).toContain("metrics.reactions,0\r\n");
    expect(csv).toContain(`Summary,"'=HYPERLINK(""http://evil"")"`);
  });
});
