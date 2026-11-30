import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AUDIT_CRITERIA } from "@/lib/content/audit-criteria";
import { readAssetData } from "@/lib/storage";
import { setAutoPublish, updateDailySettings } from "@/services/content";
import { generateWeeklyNewsNow, getWeeklyNewsSettings, runDueWeeklyNews, updateWeeklyNewsSettings } from "@/services/weekly-news";

import { mockClaude } from "../helpers/anthropic-mock";
import { connectLinkedIn, createUser } from "../helpers/db";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
});

// Monday 2030-01-07, 08:30 UTC; weekly post at 10:00 UTC → it is written from 08:00.
const MONDAY = new Date("2030-01-07T08:30:00Z");

const PG_URL = "https://www.postgresql.org/about/news/pg19/";
const DEV_URL = "https://dev.to/x/signals-1";
const THN_URL = "https://thehackernews.com/2030/01/geoserver.html";

const HN = {
  hits: [
    { objectID: "11", title: "PostgreSQL 19 Released", url: PG_URL, points: 900, num_comments: 300, created_at: "2030-01-05T10:00:00Z" },
    { objectID: "12", title: "A celebrity bought a castle", url: "https://news.example.com/castle", points: 1500, num_comments: 900, created_at: "2030-01-05T11:00:00Z" },
  ],
};
const DEV = [{ id: 7, title: "Angular signals in practice", description: "How we moved to signals.", url: DEV_URL, public_reactions_count: 80, comments_count: 12, published_at: "2030-01-04T10:00:00Z", tag_list: ["angular"] }];
const RSS = `<rss><channel><item><title>GeoServer flaws exploited</title><description><![CDATA[Two GeoServer flaws are exploited. Patch now.]]></description><link>${THN_URL}</link><pubDate>Sun, 06 Jan 2030 10:00:00 +0000</pubDate></item></channel></rss>`;

function newsFetch(opts: { failAll?: boolean } = {}) {
  return (async (url: string) => {
    if (opts.failAll) return new Response("down", { status: 503 });
    const host = new URL(url).host;
    if (host === "hn.algolia.com") return new Response(JSON.stringify(HN), { status: 200 });
    if (host === "dev.to") return new Response(JSON.stringify(DEV), { status: 200 });
    return new Response(RSS, { status: 200 });
  }) as unknown as typeof fetch;
}

const readArticle = async (url: string) => (url === PG_URL ? "PostgreSQL 19 adds REPACK CONCURRENTLY, which rebuilds a table without blocking reads or writes. ".repeat(5) : null);

const digest = (content: string) => ({
  title: "Tech news, week 2",
  content,
  card: {
    title: "This week in tech",
    items: [
      { headline: "PostgreSQL 19 is out", takeaway: "REPACK rebuilds tables online.", source: "Hacker News" },
      { headline: "Angular signals in practice", takeaway: "A real migration story.", source: "DEV Community" },
      { headline: "GeoServer flaws exploited", takeaway: "Patch now.", source: "The Hacker News" },
    ],
  },
  altText: "A card listing three tech stories of the week.",
});

const GOOD_POST = `PostgreSQL 19 can rebuild a bloated table without blocking writes. That was the most useful news of the week.

1. PostgreSQL 19 adds REPACK CONCURRENTLY.
${PG_URL}

2. A practical look at Angular signals.
${DEV_URL}

3. Two GeoServer flaws are being exploited. Patch now.
${THN_URL}

Which one affects your stack?

#PostgreSQL #Angular #CyberSecurity`;

function fakeClaude(opts: { content?: string; picks?: string[]; quality?: number } = {}) {
  const claude = mockClaude((p) => {
    const system = p.system.map((s) => s.text).join("\n");
    if (system.includes("You are the editor of a weekly tech-news post")) {
      return { parsed_output: { picks: (opts.picks ?? ["hn:11", "dev:7", `thn:${THN_URL}`, "hn:999"]).map((itemId) => ({ itemId, reason: "Useful" })), theme: "" } };
    }
    if (system.includes("You write the owner's weekly tech-news post")) return { parsed_output: digest(opts.content ?? GOOD_POST) };
    return {
      parsed_output: {
        criteria: AUDIT_CRITERIA.map((criterion) => ({ criterion, score: 9, finding: "ok" })),
        overallScore: opts.quality ?? 90,
        unsubstantiatedClaims: [],
        suggestions: [],
        summary: "Clear.",
      },
    };
  });
  restores.push(claude.restore);
  return claude;
}

async function owner(opts: { autoPublish?: boolean } = {}) {
  const user = await createUser();
  await connectLinkedIn(user.id);
  await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, timezone: "UTC" }, update: { timezone: "UTC" } });
  await updateWeeklyNewsSettings(user.id, { enabled: true, day: 1, time: "10:00", tags: ["postgres", "angular"] });
  await updateDailySettings(user.id, { autoPublishMinHuman: 0 });
  if (opts.autoPublish) await setAutoPublish(user.id, true);
  return user;
}

describe("Weekly tech news settings", () => {
  it("starts off on Monday 10:00 with the three sources, and validates changes", async () => {
    const user = await createUser();
    const s = await getWeeklyNewsSettings(user.id);
    expect(s).toMatchObject({ enabled: false, day: 1, time: "10:00", sources: ["HACKER_NEWS", "DEV_TO", "THE_HACKER_NEWS"] });
    await expect(updateWeeklyNewsSettings(user.id, { sources: [] })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(updateWeeklyNewsSettings(user.id, { time: "25:00" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(updateWeeklyNewsSettings(user.id, { day: 7 })).rejects.toMatchObject({ code: "VALIDATION" });
    const updated = await updateWeeklyNewsSettings(user.id, { enabled: true, tags: ["Spring Boot", "#Java", "java"], sources: ["DEV_TO", "NOPE"] });
    expect(updated.tags).toEqual(["springboot", "java"]);
    expect(updated.sources).toEqual(["DEV_TO"]);
  });
});

describe("Weekly tech news post", () => {
  it("writes a draft from the picked stories, with the image card, and only the stories' own links", async () => {
    const user = await owner();
    const claude = fakeClaude({ content: `${GOOD_POST}\n\nMore: https://evil.example.com/promo` });
    const res = await generateWeeklyNewsNow(user.id, { now: MONDAY, fetch: newsFetch(), readArticle });
    expect(res.stories).toBe(3); // the unknown id from Claude is ignored
    expect(res.issues).toEqual(["link not from the sources removed (1)"]);

    const post = await db.post.findUniqueOrThrow({ where: { id: res.postId }, include: { currentVersion: true, assets: { where: { deletedAt: null } } } });
    expect(post.status).toBe("DRAFT");
    expect(post.origin).toBe("WORKFLOW");
    expect(post.format).toBe("IMAGE");
    expect(post.sourceRef).toBe("Week of 7 Jan 2030");
    expect(post.currentVersion!.content).not.toContain("evil.example.com");
    expect(post.currentVersion!.content).toContain(PG_URL);
    const png = await readAssetData(post.assets[0]!);
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");

    // headlines and articles reach Claude as untrusted data; the article excerpt is used
    expect(claude.calls[0]!.user).toContain('<untrusted_input source="news_candidates">');
    expect(claude.calls[0]!.user).toContain("A celebrity bought a castle");
    expect(claude.calls[1]!.user).toContain("REPACK CONCURRENTLY, which rebuilds");
    expect(await db.aIUsage.count({ where: { userId: user.id, feature: "NEWS_DIGEST" } })).toBe(2);

    // the same stories are not picked again next time
    const settings = await db.userSettings.findUniqueOrThrow({ where: { userId: user.id } });
    expect(settings.weeklyNewsRecentUrls).toEqual(expect.arrayContaining([PG_URL, DEV_URL, THN_URL]));
  });

  it("on the chosen day, publishes through Auto Publish at the weekly time, once a week", async () => {
    const user = await owner({ autoPublish: true });
    fakeClaude();
    expect(await runDueWeeklyNews(MONDAY, { fetch: newsFetch(), readArticle })).toBe(1);
    const post = await db.post.findFirstOrThrow({ where: { userId: user.id }, include: { approvals: true } });
    expect(post.status).toBe("SCHEDULED");
    expect(post.scheduledAt?.toISOString()).toBe("2030-01-07T10:00:00.000Z");
    expect(post.approvals.find((a) => a.status === "APPROVED")?.decisionNote).toMatch(/Auto Publish/);
    const job = await db.scheduledJob.findFirstOrThrow({ where: { postId: post.id, status: "PENDING" } });
    expect((job.payload as { scheduledBy: string }).scheduledBy).toBe("AUTO_PUBLISH");
    // claimed for the day: a second dispatcher run does nothing
    expect(await runDueWeeklyNews(new Date(MONDAY.getTime() + 60_000), { fetch: newsFetch(), readArticle })).toBe(0);
  });

  it("waits for review when a link check fails or Auto Publish is off, and says why", async () => {
    const user = await owner({ autoPublish: true });
    fakeClaude({ content: GOOD_POST.replace(`${DEV_URL}\n`, "") });
    await runDueWeeklyNews(MONDAY, { fetch: newsFetch(), readArticle });
    const post = await db.post.findFirstOrThrow({ where: { userId: user.id } });
    expect(post.status).toBe("PENDING_APPROVAL");
    const note = await db.notification.findFirstOrThrow({ where: { userId: user.id, type: "APPROVAL_REQUIRED" } });
    expect(note.title).toBe("This week's tech news is ready for your review");
    expect(note.body).toMatch(/1 story without its source link/);
  });

  it("does nothing on other days or too early, and reports a week without readable news", async () => {
    const user = await owner();
    const claude = fakeClaude();
    expect(await runDueWeeklyNews(new Date("2030-01-08T09:00:00Z"), { fetch: newsFetch(), readArticle })).toBe(0); // Tuesday
    expect(await runDueWeeklyNews(new Date("2030-01-07T07:00:00Z"), { fetch: newsFetch(), readArticle })).toBe(0); // too early
    expect(claude.calls.length).toBe(0);

    // A failure is retried 30 minutes later, up to 3 attempts, then reported as an error.
    const down = { fetch: newsFetch({ failAll: true }), readArticle };
    expect(await runDueWeeklyNews(MONDAY, down)).toBe(0);
    const warning = await db.notification.findFirstOrThrow({ where: { userId: user.id, severity: "WARNING" } });
    expect(warning.title).toMatch(/failed, retrying at 09:00/);
    expect(warning.body).toMatch(/Attempt 1 of 3: Not enough news/);
    expect(await runDueWeeklyNews(new Date(MONDAY.getTime() + 10 * 60_000), down)).toBe(0); // not due yet
    expect(await db.notification.count({ where: { userId: user.id } })).toBe(1);
    expect(await runDueWeeklyNews(new Date(MONDAY.getTime() + 30 * 60_000), down)).toBe(0); // attempt 2
    expect(await runDueWeeklyNews(new Date(MONDAY.getTime() + 60 * 60_000), down)).toBe(0); // attempt 3
    const error = await db.notification.findFirstOrThrow({ where: { userId: user.id, severity: "ERROR" } });
    expect(error.title).toBe("This week's tech news could not be written");
    expect(error.body).toMatch(/Not enough news.*\(after 3 attempts\)/);
    expect(await runDueWeeklyNews(new Date(MONDAY.getTime() + 120 * 60_000), down)).toBe(0); // no 4th attempt
    expect(await db.notification.count({ where: { userId: user.id } })).toBe(3);
    expect(await db.post.count({ where: { userId: user.id } })).toBe(0);
  });

  it("succeeds on a retry and publishes soon after the weekly time has passed", async () => {
    const user = await owner({ autoPublish: true });
    fakeClaude();
    expect(await runDueWeeklyNews(MONDAY, { fetch: newsFetch({ failAll: true }), readArticle })).toBe(0);
    const late = new Date("2030-01-07T10:30:00Z"); // after the 10:00 posting time
    expect(await runDueWeeklyNews(late, { fetch: newsFetch(), readArticle })).toBe(1);
    const post = await db.post.findFirstOrThrow({ where: { userId: user.id } });
    expect(post.status).toBe("SCHEDULED");
    expect(post.scheduledAt!.getTime()).toBeGreaterThan(Date.now());
  });
});
