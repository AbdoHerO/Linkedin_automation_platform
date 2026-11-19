import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The adapter reads its Integration row from the database; unit tests use an in-memory fake.
const integrationRow = vi.hoisted(() => ({
  current: null as null | { id: string; enabled: boolean; complianceReviewedAt: Date | null; complianceNotes: string | null; lastCheckedAt: Date | null; lastError: string | null },
}));

vi.mock("@/lib/db", () => ({
  db: {
    integration: {
      findUnique: vi.fn(async () => integrationRow.current),
      update: vi.fn(async () => integrationRow.current),
      upsert: vi.fn(async (args: { create: Record<string, unknown>; update: Record<string, unknown> }) => {
        integrationRow.current = { ...(integrationRow.current ?? { id: "int_1", complianceNotes: null, lastCheckedAt: null, lastError: null }), ...(integrationRow.current ? args.update : args.create) } as typeof integrationRow.current;
        return integrationRow.current;
      }),
    },
  },
}));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => {}) }));

import {
  apifyIntegrationStatus,
  evaluateApifyGate,
  fetchPost,
  fetchPostComments,
  fetchPostEngagers,
  getApifyStatus,
  recordApifyComplianceReview,
  setApifyEnabled,
} from "@/lib/integrations/apify";

const TOKEN = "apify_api_TESTTOKEN_never_real_0123456789";
const POST = "https://www.linkedin.com/feed/update/urn:li:activity:7300000000000000000/";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  integrationRow.current = null;
  process.env.APIFY_TOKEN = TOKEN;
  fetchMock = vi.fn(async () => json([]));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.APIFY_TOKEN;
});

const enable = () => {
  integrationRow.current = { id: "int_1", enabled: true, complianceReviewedAt: new Date("2026-11-01T00:00:00Z"), complianceNotes: "Reviewed", lastCheckedAt: null, lastError: null };
};

describe("Apify gate (pure)", () => {
  it("is usable only when token, compliance review and enabled flag all hold", () => {
    const reviewed = new Date();
    expect(evaluateApifyGate({ tokenConfigured: true, integration: { enabled: true, complianceReviewedAt: reviewed } })).toEqual({ usable: true, reasons: [] });
    expect(evaluateApifyGate({ tokenConfigured: false, integration: { enabled: true, complianceReviewedAt: reviewed } }).usable).toBe(false);
    expect(evaluateApifyGate({ tokenConfigured: true, integration: { enabled: true, complianceReviewedAt: null } }).usable).toBe(false);
    expect(evaluateApifyGate({ tokenConfigured: true, integration: { enabled: false, complianceReviewedAt: reviewed } }).usable).toBe(false);
    expect(evaluateApifyGate({ tokenConfigured: true, integration: null }).reasons).toHaveLength(2);
    expect(apifyIntegrationStatus({ tokenConfigured: false, integration: null })).toBe("CREDENTIALS_MISSING");
    expect(apifyIntegrationStatus({ tokenConfigured: true, integration: null })).toBe("PERMISSION_RESTRICTED");
    expect(apifyIntegrationStatus({ tokenConfigured: true, integration: { enabled: true, complianceReviewedAt: reviewed } })).toBe("OPERATIONAL");
  });
});

describe("Apify adapter gating (mocked fetch — never calls Apify)", () => {
  it("is disabled by default: no row, no call", async () => {
    await expect(fetchPostEngagers("u1", POST)).rejects.toMatchObject({ code: "PERMISSION_RESTRICTED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses without APIFY_TOKEN even when enabled and reviewed", async () => {
    enable();
    delete process.env.APIFY_TOKEN;
    await expect(fetchPostEngagers("u1", POST)).rejects.toMatchObject({ code: "PERMISSION_RESTRICTED", message: expect.stringContaining("APIFY_TOKEN") });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses when the compliance review is missing or the integration is disabled", async () => {
    integrationRow.current = { id: "int_1", enabled: true, complianceReviewedAt: null, complianceNotes: null, lastCheckedAt: null, lastError: null };
    await expect(fetchPostComments("u1", POST)).rejects.toMatchObject({ message: expect.stringContaining("compliance review") });
    integrationRow.current = { id: "int_1", enabled: false, complianceReviewedAt: new Date(), complianceNotes: "ok", lastCheckedAt: null, lastError: null };
    await expect(fetchPost("u1", POST)).rejects.toMatchObject({ message: expect.stringContaining("disabled") });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls the documented no-cookie actor with a Bearer header (never ?token=) and minimises the data", async () => {
    enable();
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { type: string };
      return json(
        body.type === "likers"
          ? [{ type: "likers", name: "Jane Doe", subtitle: "Head of Growth at Acme", url_profile: "https://www.linkedin.com/in/jane", profile_picture: "https://media.licdn.com/x.jpg" }]
          : [{ name: "Omar Benali", subtitle: "CTO", url_profile: "https://www.linkedin.com/in/omar", content: "How do you measure activation?" }],
      );
    });
    const result = await fetchPostEngagers("u1", POST, { maxItems: 40 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.apify.com/v2/acts/scraping_solutions~linkedin-posts-engagers-likers-and-commenters-no-cookies/run-sync-get-dataset-items");
    expect(url).not.toContain("token");
    expect(url).not.toContain(TOKEN);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(init.redirect).toBe("error");
    expect(JSON.parse(String(init.body))).toEqual({ urls: [POST], resultsLimit: 20, type: "likers" });
    expect(JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body))).toMatchObject({ type: "commenters", resultsLimit: 20 });
    expect(result.engagers).toEqual([
      { type: "liker", name: "Jane Doe", headline: "Head of Growth at Acme", profileUrl: "https://www.linkedin.com/in/jane", comment: null },
      { type: "commenter", name: "Omar Benali", headline: "CTO", profileUrl: "https://www.linkedin.com/in/omar", comment: "How do you measure activation?" },
    ]);
    expect(JSON.stringify(result)).not.toContain("profile_picture");
    expect(result.estimatedCostUsd).toBe(0.01);
  });

  it("refuses zero budgets and non-LinkedIn URLs before any call", async () => {
    enable();
    await expect(fetchPostEngagers("u1", POST, { maxItems: 0 })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(fetchPostEngagers("u1", "https://example.com/post")).rejects.toMatchObject({ code: "VALIDATION" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps provider errors without leaking the token and never retries", async () => {
    enable();
    fetchMock.mockResolvedValue(json({ error: { message: `invalid token ${TOKEN}` } }, 401));
    const error = (await fetchPostComments("u1", POST).catch((e: unknown) => e)) as Error & { code: string };
    expect(error).toMatchObject({ code: "CONFIG_MISSING" });
    expect(error.message).not.toContain(TOKEN);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValue(json({ error: "actor failed" }));
    await expect(fetchPostComments("u1", POST)).rejects.toMatchObject({ code: "PROVIDER_ERROR" });
  });

  it("drops the actor's summary row and keeps reply threads", async () => {
    enable();
    fetchMock.mockResolvedValue(
      json([
        { text: "Great point", author: { name: "Jim P", headline: "Engineer", profile_url: "https://www.linkedin.com/in/jim", profile_picture: "x" }, posted_at: { timestamp: 1763000000000 }, replies: [{ text: "Thanks", author: { name: "Owner" } }] },
        { summary: { total: 1 } },
      ]),
    );
    const { comments } = await fetchPostComments("u1", POST, { limit: 10 });
    expect(comments).toHaveLength(1);
    expect(comments[0].replies).toHaveLength(1);
    expect(JSON.stringify(comments)).not.toContain("profile_picture");
  });

  it("treats an empty post result as unreadable instead of guessing", async () => {
    enable();
    fetchMock.mockResolvedValue(json([{ post: { text: null }, author: {} }]));
    await expect(fetchPost("u1", POST)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("Apify settings", () => {
  it("cannot be enabled before a compliance review, and status never exposes the token", async () => {
    await expect(setApifyEnabled("u1", true)).rejects.toMatchObject({ code: "PERMISSION_RESTRICTED" });
    await expect(recordApifyComplianceReview("u1", { reviewed: true, notes: "too short" })).rejects.toMatchObject({ code: "VALIDATION" });
    await recordApifyComplianceReview("u1", { reviewed: true, notes: "Reviewed data access, $5/1,000 results cost, GDPR exposure; own posts only." });
    await setApifyEnabled("u1", true);
    const status = await getApifyStatus("u1");
    expect(status).toMatchObject({ tokenConfigured: true, enabled: true, usable: true, status: "OPERATIONAL" });
    expect(JSON.stringify(status)).not.toContain(TOKEN);
    expect(status.dataLabel).toMatch(/not official LinkedIn API/);

    // Withdrawing the review disables the integration again.
    await recordApifyComplianceReview("u1", { reviewed: false, notes: "" });
    expect(await getApifyStatus("u1")).toMatchObject({ enabled: false, usable: false });
  });
});
