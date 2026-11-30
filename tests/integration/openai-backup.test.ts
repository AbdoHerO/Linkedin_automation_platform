import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { generateStructured } from "@/lib/ai/anthropic-client";
import { pickTextModel } from "@/lib/ai/openai-text";
import { db } from "@/lib/db";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
  vi.unstubAllGlobals();
  delete process.env.OPENAI_API_KEY;
});

const schema = z.object({ title: z.string(), tags: z.array(z.string()).max(3) });

function claudeFails(status: 400 | 402, message: string) {
  const claude = mockClaude(() => {
    const body = { type: "error", error: { type: status === 402 ? "billing_error" : "invalid_request_error", message } };
    throw status === 400 ? new Anthropic.BadRequestError(400, body, message, new Headers()) : new Anthropic.APIError(402, body, message, new Headers());
  });
  restores.push(claude.restore);
}

function openai(content: string) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    void _init;
    if (url.endsWith("/v1/models")) return new Response(JSON.stringify({ data: [{ id: "gpt-4o" }, { id: "gpt-5.2" }, { id: "gpt-5.2-audio" }, { id: "gpt-image-2" }] }), { status: 200 });
    return new Response(JSON.stringify({ model: "gpt-5.2", choices: [{ message: { content } }], usage: { prompt_tokens: 120, completion_tokens: 30 } }), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const request = (userId: string) => ({ userId, feature: "NEWS_DIGEST" as const, promptKey: "test", promptVersion: "1", system: "You write titles.", user: "Write one.", schema });

describe("OpenAI backup writer", () => {
  it("answers with OpenAI when Claude refuses for a billing reason, and records both calls", async () => {
    const user = await createUser();
    process.env.OPENAI_API_KEY = "sk-test-openai-key-0000000000";
    claudeFails(400, "Your credit balance is too low to access the Anthropic API.");
    const fetchMock = openai(JSON.stringify({ title: "Hello", tags: ["a"] }));

    const res = await generateStructured(request(user.id));
    expect(res.data).toEqual({ title: "Hello", tags: ["a"] });
    expect(res.model).toBe("gpt-5.2");
    const chat = fetchMock.mock.calls.find((c) => String(c[0]).endsWith("/chat/completions"))!;
    const body = JSON.parse(String((chat[1] as RequestInit).body));
    expect(body.model).toBe("gpt-5.2");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0].content).toContain("JSON Schema");

    const rows = await db.aIUsage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    expect(rows.map((r) => [r.model.startsWith("claude") ? "claude" : r.model, r.status])).toEqual([
      ["claude", "ERROR"],
      ["gpt-5.2", "SUCCESS"],
    ]);
  });

  it("also covers a 402, but not a request problem, and explains Claude's own error", async () => {
    const user = await createUser();
    process.env.OPENAI_API_KEY = "sk-test-openai-key-0000000000";
    claudeFails(402, "Payment required.");
    openai(JSON.stringify({ title: "Paid", tags: [] }));
    expect((await generateStructured(request(user.id))).data.title).toBe("Paid");

    restores.pop()!();
    claudeFails(400, "prompt is too long: 250000 tokens > 200000 maximum");
    const fetchMock = openai(JSON.stringify({ title: "never", tags: [] }));
    await expect(generateStructured(request(user.id))).rejects.toMatchObject({ code: "AI_INVALID_OUTPUT", message: expect.stringMatching(/prompt is too long/) });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("without an OpenAI key, the Claude error is returned as before", async () => {
    const user = await createUser();
    claudeFails(400, "Your credit balance is too low to access the Anthropic API.");
    await expect(generateStructured(request(user.id))).rejects.toMatchObject({ code: "AI_INVALID_OUTPUT", message: expect.stringMatching(/credit balance is too low/) });
  });

  it("picks a general chat model from the list", () => {
    expect(pickTextModel(["gpt-4o", "gpt-5.2", "gpt-5.10", "gpt-5.2-audio", "gpt-image-2", "o4-mini"])).toBe("gpt-5.10");
    expect(pickTextModel(["gpt-6.2-sol", "gpt-6.2", "gpt-5.2"])).toBe("gpt-6.2-sol");
    expect(pickTextModel(["whisper-1", "dall-e-3"])).toBeNull();
  });
});
