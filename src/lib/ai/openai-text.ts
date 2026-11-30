import "server-only";

import { z } from "zod";

import { getCredential } from "@/lib/config/credentials";
import { AppError } from "@/lib/errors";

import { validateOutput } from "./output-validator";

/**
 * OpenAI as a backup writer for the structured AI features, used only when Claude cannot be reached for an
 * account reason (billing, credits, a missing or rejected key). Same prompt, same zod schema, same validation.
 *
 *   POST https://api.openai.com/v1/chat/completions   response_format: { type: "json_object" }
 *
 * The model is OPENAI_TEXT_MODEL when set (Settings → API keys → OpenAI), otherwise the best general chat model
 * the key can list (GET /v1/models), from a preference list that does not need updating when OpenAI renames
 * versions. JSON mode plus the JSON Schema in the system message works on every current chat model; the output
 * is then validated with zod like a Claude answer.
 */
const CHAT_ENDPOINT = "https://api.openai.com/v1/chat/completions";
const MODELS_ENDPOINT = "https://api.openai.com/v1/models";
/** Used when the model list can't be read. */
export const DEFAULT_TEXT_MODEL = "gpt-4.1";

/** General chat models, best first. Anything specialised (audio, realtime, image, search, codex…) is skipped. */
const PREFERENCE = [/^gpt-6(\.\d+)?(-sol)?$/, /^gpt-6/, /^gpt-5(\.\d+)?$/, /^gpt-5/, /^gpt-4\.1$/, /^gpt-4o$/];
const SPECIALISED = /audio|realtime|transcribe|tts|image|search|codex|embedding|moderation|instruct|preview|nano|oss|computer|deep-research/i;

export function pickTextModel(ids: string[]): string | null {
  const candidates = ids.filter((id) => /^gpt-/.test(id) && !SPECIALISED.test(id));
  for (const re of PREFERENCE) {
    const match = candidates.filter((id) => re.test(id)).sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0];
    if (match) return match;
  }
  return null;
}

let modelCache: { key: string; model: string; at: number } | null = null;

async function textModel(key: string, userId: string | null): Promise<string> {
  const configured = ((await getCredential("OPENAI_TEXT_MODEL", userId)) ?? "").trim();
  if (configured) return configured;
  if (modelCache && modelCache.key === key.slice(-8) && Date.now() - modelCache.at < 6 * 3_600_000) return modelCache.model;
  let model = DEFAULT_TEXT_MODEL;
  try {
    const res = await fetch(MODELS_ENDPOINT, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) {
      const body = (await res.json()) as { data?: Array<{ id?: string }> };
      model = pickTextModel((body.data ?? []).map((m) => m.id ?? "")) ?? DEFAULT_TEXT_MODEL;
    }
  } catch {
    // keep the default
  }
  modelCache = { key: key.slice(-8), model, at: Date.now() };
  return model;
}

export async function openaiTextKey(userId: string | null): Promise<string | null> {
  const key = ((await getCredential("OPENAI_API_KEY", userId)) ?? "").trim();
  return key.length >= 20 ? key : null;
}

export interface OpenAIStructuredResult<T> {
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

interface ChatResponse {
  model?: string;
  choices?: Array<{ message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string; type?: string; code?: string };
}

/** One structured call to OpenAI with the same prompt and schema as the Claude call; one repair attempt. */
export async function generateStructuredWithOpenAI<S extends z.ZodType>(req: {
  userId: string | null;
  system: string;
  context?: string;
  user: string;
  schema: S;
  maxTokens?: number;
  fetchFn?: typeof fetch;
}): Promise<OpenAIStructuredResult<z.infer<S>>> {
  const key = await openaiTextKey(req.userId);
  if (!key) throw new AppError("CONFIG_MISSING", "No OpenAI key is configured for the backup writer.");
  const model = await textModel(key, req.userId);
  const schemaJson = JSON.stringify(z.toJSONSchema(req.schema, { unrepresentable: "any" }));
  const system = [
    req.system,
    req.context ?? "",
    `OUTPUT FORMAT: reply with one JSON object only, no prose and no code fence. It must match this JSON Schema exactly:\n${schemaJson}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const doFetch = req.fetchFn ?? fetch;
  let inputTokens = 0;
  let outputTokens = 0;
  let lastProblem = "";

  for (let attempt = 1; attempt <= 2; attempt++) {
    const user = attempt === 1 ? req.user : `${req.user}\n\nYour previous JSON did not match the schema (${lastProblem}). Return a JSON object that matches it exactly.`;
    const res = await doFetch(CHAT_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: Math.min(req.maxTokens ?? 8000, 16000),
      }),
      signal: AbortSignal.timeout(240_000),
    });
    const body = (await res.json().catch(() => ({}))) as ChatResponse;
    inputTokens += body.usage?.prompt_tokens ?? 0;
    outputTokens += body.usage?.completion_tokens ?? 0;
    if (!res.ok) {
      const msg = (body.error?.message ?? `HTTP ${res.status}`).replace(/sk-[\w-]+/g, "[key]").slice(0, 240);
      throw new AppError(res.status === 401 ? "CONFIG_MISSING" : "AI_UNAVAILABLE", `OpenAI (backup) failed: ${msg}`);
    }
    const choice = body.choices?.[0];
    if (choice?.message?.refusal) throw new AppError("AI_REFUSAL", "OpenAI (backup) declined this request.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(choice?.message?.content ?? "");
    } catch {
      lastProblem = "not valid JSON";
      continue;
    }
    const validated = validateOutput(req.schema, parsed);
    if (validated.ok) return { data: validated.data, model: body.model ?? model, inputTokens, outputTokens };
    lastProblem = "schema mismatch";
  }
  throw new AppError("AI_INVALID_OUTPUT", "OpenAI (backup) returned an invalid response twice. Please retry.");
}
