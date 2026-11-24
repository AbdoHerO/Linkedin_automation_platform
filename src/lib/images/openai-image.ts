import "server-only";

import { getCredential } from "@/lib/config/credentials";
import { AppError } from "@/lib/errors";

/**
 * OpenAI GPT Image (Images API, `POST /v1/images/generations`). Optional: used only when OPENAI_API_KEY
 * (or OPENAI_KEY) is set. Checked against developers.openai.com on 2026-11-22: gpt-image-1 was shut down on
 * 2026-10-23; the 2.6 family is recommended ("flare" = fast everyday generation). The model is configurable.
 */
export const DEFAULT_IMAGE_MODEL = "gpt-image-2.6-flare";
const FALLBACK_IMAGE_MODEL = "gpt-image-2";
const ENDPOINT = "https://api.openai.com/v1/images/generations";

/** The OpenAI key in effect for this user (their own, the workspace one, or the server's). */
export async function openaiImageKey(userId: string | null): Promise<string | null> {
  const key = ((await getCredential("OPENAI_API_KEY", userId)) ?? "").trim();
  return key.length >= 20 ? key : null;
}

export interface GeneratedImage {
  data: Buffer;
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Estimate from the token usage the API returns (OpenAI bills the image tokens); 0 when not returned. */
  costUsd: number;
}

interface ImagesResponse {
  data?: Array<{ b64_json?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string; code?: string; type?: string };
}

async function call(key: string, model: string, prompt: string): Promise<{ status: number; body: ImagesResponse }> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, size: "1024x1024", quality: "medium", n: 1, output_format: "png", background: "opaque" }),
    signal: AbortSignal.timeout(85_000),
  });
  const body = (await res.json().catch(() => ({}))) as ImagesResponse;
  return { status: res.status, body };
}

export async function generateOpenAIImage(prompt: string, userId: string | null): Promise<GeneratedImage> {
  const key = await openaiImageKey(userId);
  if (!key) throw new AppError("CONFIG_MISSING", "AI images need an OpenAI key (Settings → API keys). The built-in templates work without it.");
  const preferred = ((await getCredential("OPENAI_IMAGE_MODEL", userId)) ?? "").trim() || DEFAULT_IMAGE_MODEL;

  let model = preferred;
  let res: { status: number; body: ImagesResponse };
  try {
    res = await call(key, model, prompt);
    // An unknown or retired model id: try the stable fallback once.
    if ((res.status === 400 || res.status === 404) && /model/i.test(res.body.error?.message ?? "") && model !== FALLBACK_IMAGE_MODEL) {
      model = FALLBACK_IMAGE_MODEL;
      res = await call(key, model, prompt);
    }
  } catch (error) {
    const timeout = (error as Error)?.name === "TimeoutError";
    throw new AppError("PROVIDER_UNAVAILABLE", timeout ? "The image service took too long. Try again, or use a template image." : "Could not reach the image service.");
  }

  if (res.status === 401) throw new AppError("CONFIG_MISSING", "The OpenAI key was rejected. Check it in Settings → API keys.");
  if (res.status === 429) throw new AppError("RATE_LIMITED", "OpenAI rate limit or quota reached. Try again later, or use a template image.");
  if (res.status === 400 && /safety|moderation|policy/i.test(res.body.error?.message ?? "")) {
    throw new AppError("VALIDATION", "The image request was refused by OpenAI's safety system. Use a template image instead.");
  }
  const b64 = res.body.data?.[0]?.b64_json;
  if (res.status >= 400 || !b64) {
    throw new AppError("PROVIDER_UNAVAILABLE", `The image service failed (HTTP ${res.status}). ${res.body.error?.message?.slice(0, 160) ?? ""}`.trim());
  }
  const inputTokens = res.body.usage?.input_tokens ?? 0;
  const outputTokens = res.body.usage?.output_tokens ?? 0;
  return {
    data: Buffer.from(b64, "base64"),
    model,
    inputTokens,
    outputTokens,
    // Estimate only (image output tokens dominate the bill); exact prices are on OpenAI's pricing page.
    costUsd: Number(((outputTokens * 30 + inputTokens * 5) / 1_000_000).toFixed(4)),
  };
}
