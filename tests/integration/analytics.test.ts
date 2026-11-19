import { afterEach, describe, expect, it } from "vitest";

import { runContentAudit } from "@/agents/insights-agent";
import { db } from "@/lib/db";
import { generateReportNow, getAnalyticsDashboard, getReport, listReports, reportToCsv, reportToJson, resolveRange } from "@/services/analytics";
import type { ContentAuditReportData } from "@/services/content-audit";
import { createImportedPost, importPostAnalyticsCsv, listMetricTargets, recordMetricSnapshot } from "@/services/metrics-import";
import { setPolicyMode } from "@/services/policies";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";
import { makeApprovedPost } from "../helpers/posts";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
});

const daysAgo = (n: number) => {
  const d = new Date(Date.now() - n * 86_400_000);
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}/${d.getUTCFullYear()}`;
};

/** n posts with complete metrics; even-numbered posts are "mistake" stories that do better. */
function analyticsCsv(n: number) {
  const lines = ["Post URL,Post publish date,Post text,Post type,Hook formula,Impressions,Reactions,Comments,Reposts,Followers,Clicks"];
  for (let i = 1; i <= n; i++) {
    const story = i % 2 === 0;
    const impressions = story ? 900 + i * 10 : 12000 + i * 100;
    const reactions = story ? 45 + i : 50 + i;
    const comments = story ? 20 : 3;
    lines.push(
      [
        `https://www.linkedin.com/feed/update/urn:li:activity:${7000000000000000000n + BigInt(i)}/`,
        daysAgo(i),
        `"${story ? `I lost $${i}000 by skipping a contract.` : `${i} tools every founder needs`}\nMore text here."`,
        story ? "Text" : "Image",
        story ? "3" : "7",
        impressions,
        reactions,
        comments,
        i === 1 ? "" : 2,
        2000,
        15,
      ].join(","),
    );
  }
  return lines.join("\n");
}

describe("metrics import (Module 19)", () => {
  it("imports LinkedIn's analytics CSV into ImportedPost + PostMetricSnapshot with null for blanks", async () => {
    const user = await createUser();
    const result = await importPostAnalyticsCsv(user.id, analyticsCsv(4), { fileName: "export.csv" });
    expect(result).toMatchObject({ postsInFile: 4, createdImportedPosts: 4, snapshotsCreated: 4, matchedAppPosts: 0, errors: [] });
    expect(result.unmappedColumns).toEqual(["Clicks"]);
    const first = await db.importedPost.findFirstOrThrow({ where: { userId: user.id, externalUrl: { endsWith: "7000000000000000001" } }, include: { metrics: true } });
    expect(first).toMatchObject({ source: "CSV_IMPORT", format: "IMAGE", hookFormulaId: 7 });
    expect(first.text).toContain("tools every founder needs");
    expect(first.metrics[0]).toMatchObject({ source: "CSV_IMPORT", impressions: 12100, reactions: 51, comments: 3, reposts: null, saves: null, sends: null, followerCount: 2000 });

    // A second export adds a new snapshot to the same imported post instead of duplicating it.
    const again = await importPostAnalyticsCsv(user.id, analyticsCsv(2));
    expect(again).toMatchObject({ createdImportedPosts: 0, updatedImportedPosts: 2, snapshotsCreated: 2 });
    expect(await db.importedPost.count({ where: { userId: user.id } })).toBe(4);
    expect(await db.postMetricSnapshot.count({ where: { userId: user.id } })).toBe(6);
  });

  it("attaches metrics to the app's own published post when the URL matches", async () => {
    const user = await createUser();
    const { post } = await makeApprovedPost(user.id);
    await db.post.update({
      where: { id: post.id },
      data: { status: "PUBLISHED", publishedAt: new Date(), linkedinPostUrn: "urn:li:share:123", linkedinPostUrl: "https://www.linkedin.com/feed/update/urn:li:share:123/" },
    });
    const csv = "Post URL,Impressions,Reactions\nhttps://www.linkedin.com/feed/update/urn:li:share:123,500,12";
    const result = await importPostAnalyticsCsv(user.id, csv);
    expect(result).toMatchObject({ matchedAppPosts: 1, createdImportedPosts: 0, snapshotsCreated: 1 });
    const snap = await db.postMetricSnapshot.findFirstOrThrow({ where: { postId: post.id } });
    expect(snap).toMatchObject({ impressions: 500, reactions: 12, comments: null });
    const targets = await listMetricTargets(user.id);
    expect(targets.posts[0]).toMatchObject({ id: post.id, snapshotCount: 1 });
  });

  it("records manual metrics: blank stays null, zero stays zero, published posts only, owner only", async () => {
    const user = await createUser();
    const intruder = await createUser();
    const imported = await createImportedPost(user.id, { text: "My old post about pricing", externalUrl: "https://www.linkedin.com/posts/me_pricing" });
    const snap = await recordMetricSnapshot(user.id, { target: { kind: "imported", id: imported.id }, values: { impressions: 800, reactions: 0, comments: null } });
    expect(snap).toMatchObject({ impressions: 800, reactions: 0, comments: null, reposts: null, source: "MANUAL" });
    await expect(recordMetricSnapshot(user.id, { target: { kind: "imported", id: imported.id }, values: {} })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(recordMetricSnapshot(user.id, { target: { kind: "imported", id: imported.id }, values: { impressions: -1 } })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(recordMetricSnapshot(intruder.id, { target: { kind: "imported", id: imported.id }, values: { impressions: 1 } })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const { post } = await makeApprovedPost(user.id);
    await expect(recordMetricSnapshot(user.id, { target: { kind: "post", id: post.id }, values: { impressions: 5 } })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createImportedPost(user.id, { text: "dup", externalUrl: "https://www.linkedin.com/posts/me_pricing/" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("content audit (li-audit) with mocked Claude", () => {
  const aiOutput = {
    headline: "Posts where you paid a cost beat tool lists on engagement rate.",
    findings: [
      {
        claim: "Mistake stories (#3) earn far more engagement per impression than tool listicles (#7).",
        evidence: "Mean engagement rate #3 vs #7 from the group table.",
        dimension: "HOOK_FORMULA",
        refs: ["P2", "P4", "P6", "P999"],
        n: 6,
        confidence: "HIGH",
      },
    ],
    stop: "Listicles about tools.",
    doMore: "Posts with a cost you paid, and a number.",
    dayTime: "Day of week shows nothing beyond noise.",
    caveats: ["Reposts missing for one post."],
    planHints: ["Plan two mistake stories next week."],
  };

  it("computes metrics in code, ranks top/bottom, asks Claude for findings and saves a CONTENT_AUDIT report", async () => {
    const user = await createUser();
    await importPostAnalyticsCsv(user.id, analyticsCsv(12));
    const claude = mockClaude(() => ({ parsed_output: aiOutput }));
    restores.push(claude.restore);

    const report = await runContentAudit({ userId: user.id });
    expect(claude.calls).toHaveLength(1);
    expect(report.type).toBe("CONTENT_AUDIT");
    const data = report.data as unknown as ContentAuditReportData;
    expect(data.computation).toMatchObject({ totalPosts: 12, rankable: 11, confidence: "LOW" });
    expect(data.computation.top).toHaveLength(5);
    expect(data.computation.bottom).toHaveLength(5);
    // Top posts are the low-impression "mistake" stories, not the high-impression listicles.
    const byRef = new Map(data.posts.map((p) => [p.ref, p]));
    for (const ref of data.computation.top) expect(byRef.get(ref)!.hookFormulaId).toBe(3);
    // The post with blank reposts has no engagement rate (not available, not zero).
    const missing = data.posts.find((p) => p.metrics?.reposts === null)!;
    expect(missing.engagementRate).toBeNull();
    expect(missing.commentRatio).not.toBeNull();
    // Claude's output is clamped to the data: unknown refs dropped, confidence capped at LOW.
    expect(data.ai!.findings[0].refs).not.toContain("P999");
    expect(data.ai!.findings[0].confidence).toBe("LOW");
    expect(report.summary).toContain("STOP: Listicles about tools.");
    expect(report.summary).toContain("DO MORE:");
    // The prompt carries the deterministic table and the li-audit rules.
    expect(claude.calls[0].user).toContain("TOP by engagement rate:");
    expect(claude.calls[0].user).toContain(" | — | ");
    expect(claude.calls[0].system).toContain("Check day and time LAST");

    const csv = reportToCsv(await getReport(user.id, report.id));
    expect(csv).toContain("Engagement rate (%)");
    expect(csv).toContain("STOP,Listicles about tools.");
    expect(JSON.parse(reportToJson(report)).data.kind).toBe("CONTENT_AUDIT");
  });

  it("does not call Claude with about 6 posts and says no conclusion can be drawn", async () => {
    const user = await createUser();
    await importPostAnalyticsCsv(user.id, analyticsCsv(6));
    const claude = mockClaude(() => ({ parsed_output: aiOutput }));
    restores.push(claude.restore);
    const report = await runContentAudit({ userId: user.id });
    expect(claude.calls).toHaveLength(0);
    const data = report.data as unknown as ContentAuditReportData;
    expect(data.ai).toBeNull();
    expect(data.computation.confidence).toBe("INSUFFICIENT");
    expect(report.summary).toMatch(/no conclusion can be drawn/i);
  });

  it("refuses an audit without any posts and respects the GENERATE_ANALYTICS policy", async () => {
    const user = await createUser();
    await expect(runContentAudit({ userId: user.id })).rejects.toMatchObject({ code: "VALIDATION" });
    await setPolicyMode(user.id, "GENERATE_ANALYTICS", "DISABLED");
    await expect(runContentAudit({ userId: user.id })).rejects.toMatchObject({ code: "POLICY_BLOCKED" });
  });
});

describe("analytics dashboard and reports", () => {
  it("aggregates available data only and keeps missing engagement metrics null", async () => {
    const user = await createUser();
    await makeApprovedPost(user.id);
    let dashboard = await getAnalyticsDashboard(user.id, resolveRange({ range: "30d" }));
    expect(dashboard.posts.created).toBe(1);
    expect(dashboard.engagement.totals).toEqual({ impressions: null, reactions: null, comments: null, reposts: null, engagementRate: null });
    expect(dashboard.publishing.successRate).toBeNull();
    expect(dashboard.categories[0]).toMatchObject({ category: "OTHER", created: 1 });

    await importPostAnalyticsCsv(user.id, analyticsCsv(3));
    dashboard = await getAnalyticsDashboard(user.id, resolveRange({ range: "30d" }));
    expect(dashboard.engagement.postsWithMetrics).toBe(3);
    expect(dashboard.engagement.totals.impressions).toBe(12100 + 920 + 12300);
    expect(dashboard.engagement.totals.reposts).toBe(4); // only the known values
    expect(dashboard.engagement.best[0].format).toBe("TEXT");
    const today = await getAnalyticsDashboard(user.id, resolveRange({ range: "today" }));
    expect(today.engagement.postsWithMetrics).toBe(0);
  });

  it("generates weekly/monthly reports through the shared builder and lists them with audits", async () => {
    const user = await createUser();
    const weekly = await generateReportNow(user.id, 7);
    expect(weekly.type).toBe("WEEKLY_PERFORMANCE");
    const monthly = await generateReportNow(user.id, 30);
    expect(monthly.type).toBe("MONTHLY_PERFORMANCE");
    const reports = await listReports(user.id);
    expect(reports.map((r) => r.type).sort()).toEqual(["MONTHLY_PERFORMANCE", "WEEKLY_PERFORMANCE"]);
    const csv = reportToCsv(weekly);
    expect(csv).toContain("Metric,Value");
    expect(csv).toContain("metrics.impressions,\r\n");
    const intruder = await createUser();
    await expect(getReport(intruder.id, weekly.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
