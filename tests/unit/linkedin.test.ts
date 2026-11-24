import { afterEach, describe, expect, it } from "vitest";

import { DEFAULT_SCOPES, getApiVersion, postUrlFromUrn, versionHealth } from "@/lib/linkedin/config";
import { classifyLinkedInError } from "@/lib/linkedin/errors";
import { escapeLittleText, toLittleTextCommentary } from "@/lib/linkedin/little-text";
import { buildAuthorizationUrl } from "@/lib/linkedin/oauth";

afterEach(() => {
  delete process.env.LINKEDIN_API_VERSION;
  delete process.env.LINKEDIN_SCOPES;
});

describe("little text format", () => {
  it("escapes every reserved character", () => {
    expect(escapeLittleText("|{}@[]()<>#\\*_~")).toBe("\\|\\{\\}\\@\\[\\]\\(\\)\\<\\>\\#\\\\\\*\\_\\~");
    expect(escapeLittleText("plain text, no reserved chars.")).toBe("plain text, no reserved chars.");
  });

  it("keeps hashtags clickable with the documented template", () => {
    expect(toLittleTextCommentary("Hello (world)\n\n#AI #sales_ops")).toBe(
      "Hello \\(world\\)\n\n{hashtag|\\#|AI} {hashtag|\\#|sales\\_ops}",
    );
  });

  it("supports Arabic hashtags and text", () => {
    expect(toLittleTextCommentary("مرحبا بكم #تسويق")).toBe("مرحبا بكم {hashtag|\\#|تسويق}");
  });

  it("does not treat mid-word # as a hashtag", () => {
    expect(toLittleTextCommentary("C#is great")).toBe("C\\#is great");
  });
});

describe("OAuth authorization URL", () => {
  it("requests exactly the authorized scopes and never extra ones", () => {
    const url = new URL(buildAuthorizationUrl({ clientId: "test-client-id", clientSecret: "test-client-secret" }, "state123"));
    expect(url.searchParams.get("scope")).toBe(DEFAULT_SCOPES.join(" "));
    expect(url.searchParams.get("client_id")).toBe("test-client-id");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/integrations/linkedin/callback");
    expect(url.searchParams.get("response_type")).toBe("code");
  });
});

describe("API versioning", () => {
  it("defaults to a verified active version and validates overrides", () => {
    expect(getApiVersion()).toBe("202611");
    process.env.LINKEDIN_API_VERSION = "202605";
    expect(getApiVersion()).toBe("202605");
    process.env.LINKEDIN_API_VERSION = "bad";
    expect(getApiVersion()).toBe("202611");
  });

  it("warns before sunset and flags expired or unknown versions", () => {
    expect(versionHealth("202611", new Date("2026-11-19")).level).toBe("ok");
    expect(versionHealth("202601", new Date("2026-12-01")).level).toBe("warning");
    expect(versionHealth("202601", new Date("2027-02-01")).level).toBe("expired");
    expect(versionHealth("209912").level).toBe("unknown");
  });

  it("builds feed URLs from post URNs", () => {
    expect(postUrlFromUrn("urn:li:ugcPost:123")).toBe("https://www.linkedin.com/feed/update/urn:li:ugcPost:123/");
  });
});

describe("LinkedIn error classification", () => {
  it("maps statuses to safe, actionable errors", () => {
    expect(classifyLinkedInError(401, {}, true).kind).toBe("UNAUTHORIZED");
    expect(classifyLinkedInError(403, { message: "Not enough permissions" }, true).kind).toBe("PERMISSION_DENIED");
    expect(classifyLinkedInError(426, { code: "NONEXISTENT_VERSION" }, false).kind).toBe("VERSION_INVALID");
    expect(classifyLinkedInError(422, { message: "Content is a duplicate of urn:li:share:1" }, true).kind).toBe("DUPLICATE");
    const limited = classifyLinkedInError(429, {}, true);
    expect(limited.kind).toBe("RATE_LIMITED");
    expect(limited.retryable).toBe(true);
    const server = classifyLinkedInError(503, {}, true);
    expect(server.ambiguous).toBe(true);
    expect(server.retryable).toBe(false);
    expect(classifyLinkedInError(503, {}, false).retryable).toBe(true);
  });
});
