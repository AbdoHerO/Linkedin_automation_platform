/**
 * Claude model configuration and pricing used for cost monitoring.
 * Prices are USD per million tokens from the Anthropic pricing table cached 2026-11-03
 * (claude-api skill). Verify current prices at https://www.anthropic.com/pricing — the app
 * shows costs as estimates.
 */

export const DEFAULT_MODEL = "claude-opus-5-5";

export interface ModelPricing {
  inputPerMTok: number;
  outputPerMTok: number;
  cacheReadPerMTok: number;
  /** 5-minute cache writes cost 1.25x the input price. */
  cacheWriteMultiplier: number;
  label: string;
  /** Server-side refusal fallbacks ("fallbacks": "default") are available for this model. */
  supportsFallbacks: boolean;
}

export const MODEL_PRICING: Record<string, ModelPricing> = {
  "claude-fable-5-2": { label: "Claude Fable 5.2", inputPerMTok: 8, outputPerMTok: 40, cacheReadPerMTok: 0.2, cacheWriteMultiplier: 1.25, supportsFallbacks: true },
  "claude-opus-5-5": { label: "Claude Opus 5.5", inputPerMTok: 4, outputPerMTok: 20, cacheReadPerMTok: 0.2, cacheWriteMultiplier: 1.25, supportsFallbacks: true },
  "claude-opus-5": { label: "Claude Opus 5", inputPerMTok: 5, outputPerMTok: 25, cacheReadPerMTok: 0.5, cacheWriteMultiplier: 1.25, supportsFallbacks: true },
  "claude-sonnet-5-5": { label: "Claude Sonnet 5.5", inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.1, cacheWriteMultiplier: 1.25, supportsFallbacks: true },
  "claude-sonnet-5": { label: "Claude Sonnet 5", inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.2, cacheWriteMultiplier: 1.25, supportsFallbacks: false },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5", inputPerMTok: 0.1, outputPerMTok: 0.5, cacheReadPerMTok: 0.01, cacheWriteMultiplier: 1.25, supportsFallbacks: false },
  "claude-opus-4-8": { label: "Claude Opus 4.8", inputPerMTok: 5, outputPerMTok: 25, cacheReadPerMTok: 0.5, cacheWriteMultiplier: 1.25, supportsFallbacks: false },
  "claude-sonnet-4-6": { label: "Claude Sonnet 4.6", inputPerMTok: 3, outputPerMTok: 15, cacheReadPerMTok: 0.3, cacheWriteMultiplier: 1.25, supportsFallbacks: false },
  "claude-haiku-4-5": { label: "Claude Haiku 4.5", inputPerMTok: 1, outputPerMTok: 5, cacheReadPerMTok: 0.1, cacheWriteMultiplier: 1.25, supportsFallbacks: false },
};

export const SELECTABLE_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"] as const;

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"];

export function resolveModel(override?: string | null): string {
  const fromEnv = process.env.ANTHROPIC_MODEL?.trim();
  return (override?.trim() || fromEnv || DEFAULT_MODEL).trim();
}

export interface UsageTokens {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** Estimated cost in USD, or null when the model is not in the pricing table. */
export function estimateCostUsd(model: string, usage: UsageTokens): number | null {
  const p = MODEL_PRICING[model];
  if (!p) return null;
  const cost =
    (usage.inputTokens * p.inputPerMTok +
      usage.outputTokens * p.outputPerMTok +
      usage.cacheReadTokens * p.cacheReadPerMTok +
      usage.cacheWriteTokens * p.inputPerMTok * p.cacheWriteMultiplier) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
