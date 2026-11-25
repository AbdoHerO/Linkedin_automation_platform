import { describe, expect, it, vi } from "vitest";

import { removeLinks, unknownLinks } from "@/lib/news/links";
import { collectNews, fetchDevTo, fetchHackerNews, fetchTheHackerNews, normalizeDevTag, parseRss } from "@/lib/news/sources";

const NOW = new Date("2026-11-30T08:00:00Z");
const SINCE = new Date("2026-11-23T08:00:00Z");

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>The Hacker News</title>
<item><title>GeoServer Flaws Exploited &amp; Patched</title><description><![CDATA[Threat actors are exploiting <b>two</b> flaws in GeoServer.<br/>Patch now.]]></description><link>https://thehackernews.com/2026/11/geoserver.html</link><pubDate>Wed, 25 Nov 2026 18:18:54 +0530</pubDate></item>
<item><title>Old story</title><description>Too old</description><link>https://thehackernews.com/2026/10/old.html</link><pubDate>Mon, 12 Oct 2026 10:00:00 +0000</pubDate></item>
<item><title></title><link>https://thehackernews.com/no-title</link></item>
</channel></rss>`;

const HN = {
  hits: [
    { objectID: "1", title: "PostgreSQL 19 Released", url: "https://www.postgresql.org/about/news/pg19/", points: 900, num_comments: 300, created_at: "2026-11-25T10:00:00Z" },
    { objectID: "2", title: "Ask HN: How do you test migrations?", url: null, points: 200, num_comments: 150, created_at: "2026-11-26T10:00:00Z", story_text: "<p>We use <i>Flyway</i>&#x2F;Liquibase</p>" },
    { objectID: "3", title: null, url: "https://example.com", points: 10, created_at: "2026-11-26T10:00:00Z" },
  ],
};

function devArticle(id: number, tag: string, reactions: number) {
  return { id, title: `Article ${id}`, description: `About ${tag}`, url: `https://dev.to/x/article-${id}`, public_reactions_count: reactions, comments_count: 2, published_at: "2026-11-27T10:00:00Z", tag_list: [tag, "webdev"] };
}

function respond(body: unknown, init: { status?: number; type?: string } = {}) {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status: init.status ?? 200, headers: { "content-type": init.type ?? "application/json" } });
}

describe("news sources", () => {
  it("reads RSS items with CDATA and entities, and skips items without a title or link", () => {
    const items = parseRss(RSS);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: "GeoServer Flaws Exploited & Patched", link: "https://thehackernews.com/2026/11/geoserver.html" });
    expect(items[0]!.description).toContain("exploiting  two  flaws");
    expect(items[0]!.description).not.toContain("<b>");
  });

  it("keeps only this week's The Hacker News stories", async () => {
    const fetchMock = vi.fn(async () => respond(RSS, { type: "application/rss+xml" }));
    const items = await fetchTheHackerNews({ since: SINCE, fetch: fetchMock as unknown as typeof fetch });
    expect(items.map((i) => i.title)).toEqual(["GeoServer Flaws Exploited & Patched"]);
    expect(items[0]!.source).toBe("THE_HACKER_NEWS");
  });

  it("maps Hacker News hits (Ask HN links to its discussion) and asks Algolia for the week's popular stories", async () => {
    const fetchMock = vi.fn(async (_url: string) => respond(HN));
    const items = await fetchHackerNews({ since: SINCE, fetch: fetchMock as unknown as typeof fetch });
    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.host).toBe("hn.algolia.com");
    expect(url.searchParams.get("numericFilters")).toBe(`created_at_i>${Math.floor(SINCE.getTime() / 1000)},points>100`);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: "hn:1", url: "https://www.postgresql.org/about/news/pg19/", discussionUrl: "https://news.ycombinator.com/item?id=1", score: 900 });
    expect(items[1]).toMatchObject({ url: "https://news.ycombinator.com/item?id=2", summary: "We use Flyway /Liquibase" });
  });

  it("reads DEV articles per tag with the Forem v1 header, without duplicates", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).Accept).toBe("application/vnd.forem.api-v1+json");
      const tag = new URL(url).searchParams.get("tag");
      return respond(tag === "java" ? [devArticle(1, "java", 5), devArticle(2, "java", 40)] : [devArticle(2, "java", 40), devArticle(3, "angular", 12)]);
    });
    const items = await fetchDevTo({ tags: ["Java", "#Angular!"], fetch: fetchMock as unknown as typeof fetch });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(fetchMock.mock.calls[1]![0]).searchParams.get("tag")).toBe("angular");
    expect(items.map((i) => i.id)).toEqual(["dev:2", "dev:3", "dev:1"]);
    expect(normalizeDevTag("Spring Boot")).toBe("springboot");
  });

  it("keeps the other sources when one fails, and drops stories already used", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const host = new URL(url).host;
      if (host === "hn.algolia.com") return respond(HN);
      if (host === "dev.to") return respond({ error: "down" }, { status: 503 });
      return respond(RSS, { type: "application/rss+xml" });
    });
    const res = await collectNews({
      sources: ["HACKER_NEWS", "DEV_TO", "THE_HACKER_NEWS"],
      tags: ["java"],
      now: NOW,
      exclude: ["https://www.postgresql.org/about/news/pg19/"],
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(res.items.map((i) => i.id)).toEqual(["hn:2", "thn:https://thehackernews.com/2026/11/geoserver.html"]);
    expect(res.errors).toEqual([{ source: "DEV_TO", message: "HTTP 503 from dev.to" }]);
  });
});

describe("weekly news link checks", () => {
  it("finds links that are not from the chosen stories and removes them", () => {
    const content = "1. PG 19 is out.\nhttps://www.postgresql.org/about/news/pg19/\n\n2. Read more: https://evil.example.com/x.\n\nWhat do you think?";
    const strange = unknownLinks(content, ["https://www.postgresql.org/about/news/pg19"]);
    expect(strange).toEqual(["https://evil.example.com/x"]);
    const cleaned = removeLinks(content, strange);
    expect(cleaned).not.toContain("evil");
    expect(cleaned).toContain("https://www.postgresql.org/about/news/pg19/");
  });
});
