import { __setAnthropicClientForTests } from "@/lib/ai/anthropic-client";

type Responder = (params: { system: Array<{ text: string }>; messages: Array<{ content: unknown }>; model: string }) =>
  | { parsed_output: unknown; stop_reason?: string }
  | Promise<{ parsed_output: unknown; stop_reason?: string }>;

/** Fake Claude client — automated tests never call the real Anthropic API. */
export function mockClaude(responder: Responder) {
  const calls: Array<{ model: string; system: string; user: string; fallbacks?: unknown }> = [];
  const parse = async (params: Record<string, unknown>) => {
    const p = params as {
      model: string;
      system: Array<{ text: string }>;
      messages: Array<{ content: string | Array<{ type: string; text?: string }> }>;
      fallbacks?: unknown;
    };
    const content = p.messages[0]?.content;
    const user = Array.isArray(content)
      ? content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n")
      : String(content ?? "");
    calls.push({ model: p.model, system: p.system.map((s) => s.text).join("\n"), user, fallbacks: p.fallbacks });
    const res = await responder(p);
    return {
      id: "msg_test",
      model: p.model,
      stop_reason: res.stop_reason ?? "end_turn",
      parsed_output: res.parsed_output,
      usage: { input_tokens: 1200, output_tokens: 400, cache_read_input_tokens: 800, cache_creation_input_tokens: 0 },
      content: [],
    };
  };
  __setAnthropicClientForTests({ messages: { parse }, beta: { messages: { parse } } });
  return { calls, restore: () => __setAnthropicClientForTests(null) };
}
