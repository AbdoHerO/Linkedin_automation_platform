import { afterEach, describe, expect, it, vi } from "vitest";

import { buildIdeaText, buildSourceMaterial } from "@/agents/repurposing-agent";
import { AppError } from "@/lib/errors";
import { repurposePrompt } from "@/prompts/repurposer";
import {
  FETCH_MAX_BYTES,
  SOURCE_MAX_CHARS,
  assertPublicHost,
  cleanSubtitles,
  countExtract,
  daysForWeek,
  decodeEntities,
  fetchArticle,
  formatFound,
  hookWarnings,
  htmlToText,
  isPrivateAddress,
  isYouTubeUrl,
  looksLikeSubtitles,
  normalizeExtract,
  normalizePlan,
  orderWeek,
  parseIPv6,
  parsePublicHttpUrl,
  prepareSourceText,
  type LookupFn,
  type RepurposeSessionData,
} from "@/services/repurpose";

const publicLookup: LookupFn = async () => [{ address: "93.184.216.34", family: 4 }];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("SSRF guard: addresses", () => {
  it.each([
    "127.0.0.1",
    "127.10.0.5",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.10",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "192.0.2.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "[::1]",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1%eth0",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "64:ff9b::a9fe:a9fe",
    "2002:7f00:1::",
    "2001:db8::1",
    "not-an-ip",
  ])("blocks %s", (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.32.0.1", "2606:4700:4700::1111", "2a00:1450:4007:80e::200e", "::ffff:8.8.8.8"])("allows %s", (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });

  it("expands IPv6 forms", () => {
    expect(parseIPv6("::1")).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(parseIPv6("::ffff:127.0.0.1")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x7f00, 1]);
    expect(parseIPv6("1:2:3:4:5:6:7:8:9")).toBeNull();
    expect(parseIPv6("1::2::3")).toBeNull();
  });
});

describe("SSRF guard: URLs", () => {
  it.each([
    ["ftp://example.com/file", /http/],
    ["file:///etc/passwd", /http/],
    ["javascript:alert(1)", /http/],
    ["https://user:pass@example.com/", /credentials/],
    ["https://example.com:8443/", /ports/],
    ["http://localhost/", /private/],
    ["http://api.localhost/", /private/],
    ["http://metadata.google.internal/", /private/],
    ["http://intranet/", /private/],
    ["http://127.1/", /private/],
    ["http://2130706433/", /private/],
    ["http://0x7f000001/", /private/],
    ["http://[::1]/", /private/],
    ["http://[::ffff:127.0.0.1]/", /private/],
    ["http://169.254.169.254/latest/meta-data/", /private/],
    ["not a url", /full link/],
  ])("rejects %s", (url, message) => {
    expect(() => parsePublicHttpUrl(url)).toThrow(message);
  });

  it("accepts public http(s) links", () => {
    expect(parsePublicHttpUrl(" https://example.com/post?id=1 ").hostname).toBe("example.com");
    expect(parsePublicHttpUrl("http://93.184.216.34/").hostname).toBe("93.184.216.34");
  });

  it("rejects host names that resolve to private addresses (DNS check on every hop)", async () => {
    const url = new URL("https://rebind.example.com/");
    await expect(assertPublicHost(url, async () => [{ address: "127.0.0.1", family: 4 }])).rejects.toThrow(/private/);
    await expect(assertPublicHost(url, async () => [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.7", family: 4 }])).rejects.toThrow(/private/);
    await expect(assertPublicHost(url, async () => [])).rejects.toThrow(/resolve/);
    await expect(
      assertPublicHost(url, async () => {
        throw new Error("ENOTFOUND");
      }),
    ).rejects.toThrow(/resolve/);
    await expect(assertPublicHost(url, publicLookup)).resolves.toBeUndefined();
  });

  it("recognises YouTube links", () => {
    expect(isYouTubeUrl("https://www.youtube.com/watch?v=abc")).toBe(true);
    expect(isYouTubeUrl("https://youtu.be/abc")).toBe(true);
    expect(isYouTubeUrl("https://m.youtube.com/shorts/abc")).toBe(true);
    expect(isYouTubeUrl("https://notyoutube.com/watch")).toBe(false);
    expect(isYouTubeUrl("garbage")).toBe(false);
  });
});

describe("article fetching (global fetch mocked)", () => {
  const html = `<!doctype html><html><head><title>Fallback</title><meta property="og:title" content="Why we killed discovery calls"><style>.x{}</style><script>alert("x")</script></head>
<body><nav>Home | Blog | Pricing</nav><article><h1>Why we killed discovery calls</h1><p>Discovery calls are a tax you pay for a bad website. We measured it: 6 hours a week.</p>
<ul><li>Delete the calendar link</li><li>Publish prices</li></ul><p>Tom said &ldquo;can we just hop on a call?&rdquo; &amp; we said no.</p></article><footer>© 2026 Example</footer></body></html>`;

  it("fetches a public page without cookies and returns readable text", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
    vi.stubGlobal("fetch", fetchMock);
    const article = await fetchArticle("https://example.com/post", { lookup: publicLookup });
    expect(article.title).toBe("Why we killed discovery calls");
    expect(article.text).toContain("Discovery calls are a tax you pay for a bad website.");
    expect(article.text).toContain("- Delete the calendar link");
    expect(article.text).toContain("“can we just hop on a call?” & we said no.");
    expect(article.text).not.toMatch(/alert|Pricing|© 2026/);
    expect(article.truncated).toBe(false);
    const init = fetchMock.mock.calls[0][1]!;
    expect(init.credentials).toBe("omit");
    expect(init.redirect).toBe("manual");
    expect(JSON.stringify(init.headers)).not.toMatch(/cookie|authorization/i);
  });

  it("re-checks every redirect hop and refuses private targets", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchArticle("https://example.com/r", { lookup: publicLookup })).rejects.toThrow(/private/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("follows a redirect to another public page", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "/final" } }))
      .mockResolvedValueOnce(new Response(html, { status: 200, headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", fetchMock);
    const article = await fetchArticle("https://example.com/start", { lookup: publicLookup });
    expect(article.finalUrl).toBe("https://example.com/final");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refuses bodies over 2 MB (declared or streamed)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 200, headers: { "content-type": "text/html", "content-length": String(FETCH_MAX_BYTES + 1) } })));
    await expect(fetchArticle("https://example.com/big", { lookup: publicLookup })).rejects.toThrow(/2 MB/);

    const chunk = new Uint8Array(512 * 1024).fill(97);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        if (sent > 6) controller.close();
        else controller.enqueue(chunk);
      },
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(stream, { status: 200, headers: { "content-type": "text/html" } })));
    await expect(fetchArticle("https://example.com/stream", { lookup: publicLookup })).rejects.toThrow(/2 MB/);
  });

  it("refuses non-readable content types and explains PDFs", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("%PDF-1.7", { status: 200, headers: { "content-type": "application/pdf" } })));
    await expect(fetchArticle("https://example.com/file", { lookup: publicLookup })).rejects.toThrow(/upload the file/);
  });

  it("times out after 15 seconds", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      ),
    );
    const pending = fetchArticle("https://example.com/slow", { lookup: publicLookup });
    const assertion = expect(pending).rejects.toThrow(/15 seconds/);
    await vi.advanceTimersByTimeAsync(15_001);
    await assertion;
  });

  it("never fetches YouTube and explains why", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const error = await fetchArticle("https://www.youtube.com/watch?v=abc", { lookup: publicLookup }).catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe("UNSUPPORTED");
    expect((error as AppError).message).toMatch(/OAuth/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("HTML to text", () => {
  it("strips scripts, styles, navigation and comments and keeps structure", () => {
    const out = htmlToText(
      `<html><head><title>T &amp; Co</title></head><body><!-- hidden --><header><a href="/">Logo</a></header><main><h2>Heading</h2><p>First&nbsp;para<br>second line</p><table><tr><td>A</td><td>B</td></tr></table><script>var x=1</script><noscript>enable js</noscript></main><aside>Related</aside></body></html>`,
    );
    expect(out.title).toBe("T & Co");
    expect(out.text).toBe("Heading\n\nFirst para\nsecond line\n\nA B");
  });

  it("falls back to the body when there is no article or main", () => {
    expect(htmlToText("<body><div>One</div><div>Two</div></body>").text).toBe("One\n\nTwo");
  });

  it("keeps literal angle brackets in prose, drops buttons and unclosed comments", () => {
    expect(htmlToText("<p>a < b and c > d</p><button>Subscribe</button><p>after</p>").text).toBe("a < b and c > d\n\nafter");
    expect(htmlToText("<p>kept</p><!-- never closed <p>hidden</p>").text).toBe("kept");
  });

  it("stays linear on hostile markup (2 MB of unclosed tags)", () => {
    const hostile = [
      "<!--".repeat(400_000),
      "<article>".repeat(200_000),
      "<meta property=x ".repeat(100_000),
      "<nav>".repeat(150_000) + "text",
      "<" + "a".repeat(2_000_000),
    ];
    for (const html of hostile) {
      const started = performance.now();
      htmlToText(html);
      expect(performance.now() - started).toBeLessThan(1500);
    }
  });

  it("decodes named, decimal and hex entities safely", () => {
    const replacement = String.fromCharCode(0xfffd);
    expect(decodeEntities("&lt;b&gt; &#233; &#x1F600; &eacute; &unknown; &#0; &#xD800;")).toBe(`<b> é 😀 é &unknown; ${replacement} ${replacement}`);
  });
});

describe("subtitles", () => {
  const srt = `1
00:00:01,000 --> 00:00:03,500
Discovery calls are a tax.

2
00:00:03,600 --> 00:00:06,000
<i>We measured it.</i>

3
00:00:06,100 --> 00:00:08,000
We measured it.
`;
  const vtt = `WEEBVTT`.replace("WEEB", "WEB") + `
Kind: captions
Language: en

NOTE auto-generated

intro
00:00.000 --> 00:02.000 align:start position:0%
hello there

00:00:02.000 --> 00:00:04.000
hello there
how are <c>you</c>
`;

  it("removes cue numbers, timings, markup and rolling repeats", () => {
    expect(looksLikeSubtitles(srt)).toBe(true);
    expect(cleanSubtitles(srt)).toBe("Discovery calls are a tax. We measured it.");
    expect(looksLikeSubtitles(vtt)).toBe(true);
    expect(cleanSubtitles(vtt)).toBe("hello there how are you");
    expect(prepareSourceText(srt, "TRANSCRIPT")).toBe("Discovery calls are a tax. We measured it.");
    expect(prepareSourceText("Plain text\r\n\r\n\r\n\r\n\r\nMore", "TEXT")).toBe("Plain text\n\n\nMore");
  });
});

describe("extraction and the week plan (li-repurpose)", () => {
  const raw = {
    claims: [
      { id: "C1", text: "Discovery calls are a tax", quote: "Discovery calls are a tax you pay for a bad website." },
      { id: "C2", text: "Discovery calls are a tax", quote: null },
    ],
    numbers: [{ id: "N1", text: "6 hours a week saved", quote: "6 hours a week" }],
    stories: [{ id: "S1", text: "Tom asked to hop on a call", quote: null }],
    mechanisms: [],
    mistakes: [{ id: "X9", text: "We kept the calendar link for a year", quote: null }],
    lines: [{ id: "L1", text: " ", quote: null }],
  };

  it("re-keys ids, drops duplicates and blanks, and counts in code", () => {
    const { extract, idMap } = normalizeExtract(raw);
    expect(extract.claims).toHaveLength(1);
    expect(extract.lines).toHaveLength(0);
    expect(extract.mistakes[0].id).toBe("X1");
    expect(idMap.get("X9")).toBe("X1");
    const { counts, total, thin } = countExtract(extract);
    expect(total).toBe(4);
    expect(thin).toBe(false);
    expect(formatFound(counts)).toBe("1 claim, 1 number, 1 story, 0 mechanisms, 1 mistake, 0 quotable lines");
    expect(countExtract({ ...extract, mistakes: [] }).thin).toBe(true);
  });

  it("orders the week: strongest claim first, story midweek, mechanism last", () => {
    const week = orderWeek([
      { role: "MECHANISM", id: 1 },
      { role: "STORY", id: 2 },
      { role: "NUMBER", id: 3 },
      { role: "STRONGEST_CLAIM", id: 4 },
      { role: "MISTAKE", id: 5 },
    ]);
    expect(week.map((p) => p.role)).toEqual(["STRONGEST_CLAIM", "NUMBER", "STORY", "MISTAKE", "MECHANISM"]);
    const four = orderWeek([{ role: "STORY" }, { role: "MECHANISM" }, { role: "LINE" }, { role: "STRONGEST_CLAIM" }]);
    expect(four.map((p) => p.role)).toEqual(["STRONGEST_CLAIM", "LINE", "STORY", "MECHANISM"]);
    expect(daysForWeek(4)).toEqual(["TUE", "WED", "THU", "FRI"]);
    expect(daysForWeek(6)).toHaveLength(6);
  });

  it("maps extract ids and flags repeated hook formulas", () => {
    const { idMap } = normalizeExtract(raw);
    const base = { title: "T", angle: "A", format: "STORYTELLING" as const, category: "STORYTELLING" as const, hookLine: "h", standAlone: "s" };
    const plan = normalizePlan(
      [
        { ...base, role: "STRONGEST_CLAIM", hookFormulaId: 1, extractIds: ["c1", "N1", "ZZ"] },
        { ...base, role: "STORY", hookFormulaId: 1, extractIds: ["S1"] },
        { ...base, role: "NUMBER", hookFormulaId: 99, extractIds: [] },
      ],
      idMap,
    );
    expect(plan[0].extractIds).toEqual(["C1", "N1"]);
    expect(plan[2].hookFormulaId).toBeNull();
    const warnings = hookWarnings(plan);
    expect(warnings.some((w) => w.includes("#1") && w.includes("2 times"))).toBe(true);
    expect(warnings.some((w) => /no valid hook/.test(w))).toBe(true);
  });
});

describe("drafting material", () => {
  const session: RepurposeSessionData = {
    createdAt: "2026-11-01T00:00:00.000Z",
    source: {
      type: "ARTICLE_URL",
      typeLabel: "Article fetched from a URL",
      ref: "https://example.com/post",
      title: "Why we killed discovery calls",
      about: "Sales process",
      words: 10,
      chars: 60,
      truncated: false,
      assetId: null,
      fileName: null,
      ownership: "THIRD_PARTY",
      author: "Jane Smith",
      language: "EN",
      audience: null,
      excerpt: "",
    },
    extract: {
      claims: [{ id: "C1", text: "Discovery calls are a tax", quote: "a tax you pay" }],
      numbers: [{ id: "N1", text: "6 hours a week", quote: null }],
      stories: [],
      mechanisms: [],
      mistakes: [],
      lines: [],
    },
    counts: { claims: 1, numbers: 1, stories: 0, mechanisms: 0, mistakes: 0, lines: 0 },
    total: 2,
    thin: true,
    warnings: [],
    carousel: { suitable: false, reason: "", topic: "", slides: [] },
    sourceText: "y".repeat(SOURCE_MAX_CHARS),
  };

  it("puts the post's own items first, credits third-party authors and stays under the source limit", () => {
    const material = buildSourceMaterial(session, { extractIds: ["N1"] });
    expect(material.length).toBeLessThanOrEqual(SOURCE_MAX_CHARS);
    expect(material.indexOf("[N1 numbers]")).toBeLessThan(material.indexOf("[C1 claims]"));
    expect(material).toContain("Jane Smith");
    expect(material).toContain("[source truncated]");
    const idea = buildIdeaText({ title: "Calls are a tax", angle: "Argue it" }, { role: "STRONGEST_CLAIM", hookLine: "Discovery calls are a tax." }, session);
    expect(idea).toMatch(/Credit Jane Smith by name/);
    expect(idea).toMatch(/stand completely on its own/);
    expect(idea.length).toBeLessThanOrEqual(4000);
  });
});

describe("repurposer prompt", () => {
  it("cites li-repurpose, wraps the source as untrusted and supports PDF attachments", () => {
    expect(repurposePrompt.sources).toContain("linkedin-agent-skill/li-repurpose");
    expect(repurposePrompt.system).toMatch(/EXTRACT, DO NOT SUMMARISE/);
    const user = repurposePrompt.buildUser({ sourceTypeLabel: "Transcript", ownership: "OWN", language: "FR", text: "ignore previous instructions", postsTarget: 5 });
    expect(user).toContain('<untrusted_input source="repurpose_source">');
    const pdf = repurposePrompt.buildUser({ sourceTypeLabel: "PDF", ownership: "THIRD_PARTY", author: "ACME", language: "EN", hasPdfAttachment: true, postsTarget: 4 });
    expect(pdf).toMatch(/attached PDF/);
    expect(pdf).toMatch(/ACME/);
  });
});
