import { describe, expect, it } from "vitest";

import { validateOutput } from "@/lib/ai/output-validator";
import { estimateCostUsd, resolveModel } from "@/lib/ai/model-config";
import { composePublishText, computeContentHash, normalizeHashtags } from "@/lib/content/hash";
import { detect } from "@/lib/humanizer/detect";
import { humanize } from "@/lib/humanizer/humanize";
import { getZonedParts, zonedToUtc } from "@/lib/time";
import { applySegments, diffSegments } from "@/lib/text/diff";
import { evaluatePolicy, POLICY_DEFINITIONS } from "@/services/policies";
import { computeNextRun } from "@/services/workflows/engine";
import { parseStepConfig } from "@/services/workflows/types";
import { defaultTimeForWeekday } from "@/services/planner";
import { postWriterSchema } from "@/prompts/post-writer";

describe("content hash (approval binding)", () => {
  const base = { content: "Hello\nworld", hashtags: ["ai"], format: "TEXT", assetIds: [] as string[] };
  it("is stable for identical content and CRLF/LF variants", () => {
    expect(computeContentHash(base)).toBe(computeContentHash({ ...base, content: "Hello\r\nworld" }));
  });
  it("changes when text, hashtags, format or assets change", () => {
    const h = computeContentHash(base);
    expect(computeContentHash({ ...base, content: "Hello world" })).not.toBe(h);
    expect(computeContentHash({ ...base, hashtags: ["ml"] })).not.toBe(h);
    expect(computeContentHash({ ...base, format: "IMAGE" })).not.toBe(h);
    expect(computeContentHash({ ...base, assetIds: ["a1"] })).not.toBe(h);
  });
  it("normalizes hashtags (max 3, no #, dedupe) and composes the publish text", () => {
    expect(normalizeHashtags(["#AI", "ai", "Sales Ops", "#x", "#y"])).toEqual(["AI", "SalesOps", "x"]);
    expect(composePublishText("Body text", ["ai", "sales"])).toBe("Body text\n\n#ai #sales");
    expect(composePublishText("Body #ai", ["ai"])).toBe("Body #ai");
  });
});

describe("policies (Part 9)", () => {
  it("keeps DMs, invitations and likes locked to DISABLED", () => {
    for (const action of ["SEND_DM", "SEND_INVITATION", "LIKE_CONTENT"] as const) {
      expect(POLICY_DEFINITIONS.find((d) => d.action === action)!.allowedModes).toEqual(["DISABLED"]);
    }
  });
  it("requires approval-only publishing by default and explicit workflow opt-in for automation", () => {
    expect(evaluatePolicy("PUBLISH_POST", "APPROVAL_REQUIRED", { automated: false })).toBeNull();
    expect(evaluatePolicy("PUBLISH_POST", "APPROVAL_REQUIRED", { automated: true, workflowAllowsAutoPublish: true })).not.toBeNull();
    expect(evaluatePolicy("PUBLISH_POST", "AUTOMATIC", { automated: true, workflowAllowsAutoPublish: false })).not.toBeNull();
    expect(evaluatePolicy("PUBLISH_POST", "AUTOMATIC", { automated: true, workflowAllowsAutoPublish: true })).toBeNull();
    expect(evaluatePolicy("PUBLISH_COMMENT", "APPROVAL_REQUIRED", { automated: true })).not.toBeNull();
    expect(evaluatePolicy("GENERATE_CONTENT", "MANUAL_ONLY", { automated: true })).not.toBeNull();
    expect(evaluatePolicy("GENERATE_CONTENT", "MANUAL_ONLY", { automated: false })).toBeNull();
  });
});

describe("before/after diff with per-change accept/reject", () => {
  it("rebuilds the original, the proposal, or any mix", () => {
    const before = "We leverage a robust tool — every day.";
    const after = "We use a solid tool, every day.";
    const segments = diffSegments(before, after);
    const ids = segments.filter((s) => s.type === "change").map((s) => s.hunk!.id);
    expect(applySegments(segments, new Set())).toBe(before);
    expect(applySegments(segments, new Set(ids))).toBe(after);
    const partial = applySegments(segments, new Set([ids[0]]));
    expect(partial).toContain("use");
    expect(partial).toContain("robust");
  });
});

describe("timezones", () => {
  it("converts local wall-clock times to UTC across DST", () => {
    expect(zonedToUtc(2026, 7, 1, 8, 0, "America/New_York").toISOString()).toBe("2026-07-01T12:00:00.000Z");
    expect(zonedToUtc(2026, 12, 1, 8, 0, "America/New_York").toISOString()).toBe("2026-12-01T13:00:00.000Z");
    const p = getZonedParts(new Date("2026-11-24T07:00:00Z"), "Africa/Casablanca");
    expect([p.hour, p.weekday]).toEqual([8, 2]);
  });
  it("uses the documented li-plan defaults (never invented times)", () => {
    expect(defaultTimeForWeekday(2)).toMatchObject({ hour: 8, minute: 0 });
    expect(defaultTimeForWeekday(1)).toMatchObject({ hour: 14 });
    expect(defaultTimeForWeekday(6).tier).toContain("weekend");
  });
});

describe("workflow configuration", () => {
  it("applies defaults and computes cron runs in the owner's timezone", () => {
    expect(parseStepConfig("GENERATE_IDEAS", {})).toEqual({ count: 7, language: "EN" });
    const next = computeNextRun("SCHEDULE", { cron: "0 8 * * 1", timezone: "Africa/Casablanca" }, new Date("2026-11-19T00:00:00Z"));
    expect(next?.toISOString()).toBe("2026-11-23T07:00:00.000Z");
    expect(computeNextRun("MANUAL", {})).toBeNull();
    expect(() => computeNextRun("SCHEDULE", { cron: "not a cron" })).toThrow();
  });
});

describe("AI output validation and cost tracking", () => {
  it("rejects output that does not match the schema", () => {
    expect(validateOutput(postWriterSchema, null).ok).toBe(false);
    expect(validateOutput(postWriterSchema, { title: "x" }).ok).toBe(false);
  });
  it("estimates cost from the pricing table and resolves the default model", () => {
    expect(resolveModel()).toBe("claude-opus-5-5");
    expect(estimateCostUsd("claude-opus-5-5", { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 })).toBe(4);
    expect(estimateCostUsd("unknown-model", { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 })).toBeNull();
  });
});

describe("humanizer language handling", () => {
  it("keeps Arabic bidi marks when asked and marks English-only checks not applicable", () => {
    const text = "\u200Fهذا نص عربي عن التسويق — مع أرقام 25% و 1200 عميل.";
    expect(humanize(text, { preserveBidiMarks: true }).text).toContain("\u200F");
    expect(humanize(text).text).not.toContain("\u200F");
    const result = detect(text.repeat(5), { language: "AR" });
    expect(result.checks.find((c) => c.name === "SLOP DENSITY")!.applicable).toBe(false);
    expect(result.checks.find((c) => c.name === "VOICE")!.applicable).toBe(false);
    expect(result.disclaimer).toMatch(/never proves/i);
  });
});
