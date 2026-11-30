import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

import type { AIFeature } from "@/generated/prisma/enums";
import { getCredential } from "@/lib/config/credentials";
import { sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";

import { MODEL_PRICING, estimateCostUsd, resolveModel, type Effort, type UsageTokens } from "./model-config";
import { generateStructuredWithOpenAI, openaiTextKey } from "./openai-text";
import { validateOutput } from "./output-validator";
import { UNTRUSTED_RULES } from "./untrusted";

export const CLAUDE_KEY_MISSING = "No Claude API key yet. Add one in Settings → API keys (yours, or one shared by an admin).";

let testClient: Anthropic | null = null;
/** One SDK client per key in use (a person's own key, the workspace key or the server's), keyed by a hash. */
const clients = new Map<string, Anthropic>();

/** The Claude client for this user: their own key, else the workspace key, else the server's. */
async function getClient(userId: string | null): Promise<Anthropic> {
  const key = await getCredential("ANTHROPIC_API_KEY", userId);
  if (!key) throw new AppError("CONFIG_MISSING", CLAUDE_KEY_MISSING);
  if (testClient) return testClient;
  const id = sha256Hex(key);
  let client = clients.get(id);
  if (!client) {
    if (clients.size >= 100) clients.clear();
    client = new Anthropic({ apiKey: key, maxRetries: 2, timeout: 240_000 });
    clients.set(id, client);
  }
  return client;
}

/** Test hook: inject a fake client (unit tests never call the real API). */
export function __setAnthropicClientForTests(fake: unknown) {
  testClient = fake as Anthropic | null;
}

export interface StructuredRequest<S extends z.ZodType> {
  userId: string | null;
  feature: AIFeature;
  promptKey: string;
  promptVersion: string;
  /** Stable instructions (cached). */
  system: string;
  /** Optional second stable block, e.g. the owner's voice profile (cached separately). */
  context?: string;
  /** The task input for this call. */
  user: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
  model?: string | null;
  /** Optional PDF documents (base64) sent as document blocks before the task text — e.g. uploaded sources. */
  attachments?: Array<{ kind: "pdf"; base64: string; title?: string }>;
}

export const MAX_PDF_BYTES = 24 * 1024 * 1024;

export interface StructuredResponse<T> {
  data: T;
  model: string;
  usage: UsageTokens;
  costUsd: number | null;
  usageId: string;
  latencyMs: number;
}

async function recordUsage(entry: {
  userId: string | null;
  feature: AIFeature;
  model: string;
  promptKey: string;
  promptVersion: string;
  usage: UsageTokens;
  latencyMs: number;
  status: "SUCCESS" | "ERROR" | "REFUSAL" | "INVALID_OUTPUT";
  errorCode?: string;
  requestId?: string | null;
}): Promise<string> {
  const cost = estimateCostUsd(entry.model, entry.usage);
  try {
    const row = await db.aIUsage.create({
      data: {
        userId: entry.userId,
        feature: entry.feature,
        model: entry.model,
        promptKey: entry.promptKey,
        promptVersion: entry.promptVersion,
        inputTokens: entry.usage.inputTokens,
        outputTokens: entry.usage.outputTokens,
        cacheReadTokens: entry.usage.cacheReadTokens,
        cacheWriteTokens: entry.usage.cacheWriteTokens,
        costUsd: cost ?? 0,
        latencyMs: entry.latencyMs,
        status: entry.status,
        errorCode: entry.errorCode,
        requestId: entry.requestId ?? null,
      },
      select: { id: true },
    });
    return row.id;
  } catch (error) {
    logger.error("ai.usage_record_failed", { error });
    return "";
  }
}

/** Rate limit + monthly budget check, shared by every paid AI call (Claude and post images). */
export async function enforceBudget(userId: string | null) {
  if (!userId) return;
  await enforceRateLimit(`ai:${userId}`, LIMITS.ai.limit, LIMITS.ai.windowSeconds, "AI requests");
  const settings = await db.userSettings.findUnique({ where: { userId }, select: { monthlyAiBudgetUsd: true } });
  const budget = settings?.monthlyAiBudgetUsd ? Number(settings.monthlyAiBudgetUsd) : null;
  if (!budget) return;
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const spent = await db.aIUsage.aggregate({ where: { userId, createdAt: { gte: start } }, _sum: { costUsd: true } });
  if (Number(spent._sum.costUsd ?? 0) >= budget) {
    throw new AppError("RATE_LIMITED", `Monthly AI budget of $${budget.toFixed(2)} reached. Raise it in Settings → AI.`);
  }
}

function usageFrom(message: { usage?: Record<string, unknown> | null }): UsageTokens {
  const u = (message.usage ?? {}) as Record<string, number | null | undefined>;
  return {
    inputTokens: Number(u.input_tokens ?? 0),
    outputTokens: Number(u.output_tokens ?? 0),
    cacheReadTokens: Number(u.cache_read_input_tokens ?? 0),
    cacheWriteTokens: Number(u.cache_creation_input_tokens ?? 0),
  };
}

function isStructuredOutputParseError(error: unknown): boolean {
  return (
    error instanceof Anthropic.AnthropicError &&
    !(error instanceof Anthropic.APIError) &&
    /^Failed to parse structured output/.test(error.message)
  );
}

/**
 * The API's own explanation of a failed request (e.g. "prompt is too long", an unknown beta, a billing problem),
 * without the request id or anything that looks like a key. Shown to the owner so a 400 can be acted on.
 */
export function apiErrorMessage(error: unknown): string | null {
  if (!(error instanceof Anthropic.APIError)) return null;
  const body = error.error as { error?: { type?: string; message?: string }; message?: string } | undefined;
  const raw = body?.error?.message ?? body?.message ?? error.message ?? "";
  const text = String(raw)
    .replace(/sk-ant-[\w-]+/g, "[key]")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  const type = body?.error?.type;
  const msg = text.length > 240 ? `${text.slice(0, 239)}…` : text;
  return type && !msg.includes(type) ? `${msg} (${type})` : msg;
}

/** Account problems on the Claude side (billing, credits, a rejected key): retrying Claude won't help. */
function isAccountProblem(error: unknown): boolean {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return true;
  if (error instanceof Anthropic.APIError && error.status === 402) return true;
  return error instanceof Anthropic.BadRequestError && /credit|billing|balance|quota|payment|plan|spend/i.test(apiErrorMessage(error) ?? "");
}

function mapError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AppError("CONFIG_MISSING", "The Anthropic API key was rejected. Check it in Settings → API keys.");
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new AppError("CONFIG_MISSING", "The configured Claude model was not found. Check ANTHROPIC_MODEL.");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AppError("AI_UNAVAILABLE", "Claude is rate limited right now. Your drafts are saved; try again in a minute.");
  }
  if (error instanceof Anthropic.BadRequestError) {
    const detail = apiErrorMessage(error);
    return new AppError("AI_INVALID_OUTPUT", detail ? `Claude rejected the request: ${detail}` : "Claude rejected the request (input too large or invalid). Shorten the input and retry.");
  }
  if (error instanceof Anthropic.APIError && error.status === 402) {
    return new AppError("CONFIG_MISSING", `Claude refused the request for a billing reason${apiErrorMessage(error) ? `: ${apiErrorMessage(error)}` : ""}. Check the Anthropic plan and credits.`);
  }
  if (error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.InternalServerError || error instanceof Anthropic.APIError) {
    return new AppError("AI_UNAVAILABLE", "Claude is temporarily unavailable. Your drafts are saved; try again shortly.");
  }
  return new AppError("INTERNAL", "Unexpected error while calling Claude.");
}

/**
 * One structured Claude call: system rules + optional cached context + task input,
 * Zod-validated output, usage/cost recorded on every outcome.
 */
/**
 * The backup writer: the same request through OpenAI, when Claude has an account problem and an OpenAI key is
 * configured. Not used for PDF attachments. Returns null when there is no backup or it fails too.
 */
async function viaOpenAI<S extends z.ZodType>(req: StructuredRequest<S>, reason: AppError, started: number): Promise<StructuredResponse<z.infer<S>> | null> {
  if (req.attachments?.length || !(await openaiTextKey(req.userId))) return null;
  try {
    const r = await generateStructuredWithOpenAI({
      userId: req.userId,
      system: `${req.system}\n\n${UNTRUSTED_RULES}`,
      context: req.context,
      user: req.user,
      schema: req.schema,
      maxTokens: req.maxTokens,
    });
    const usage: UsageTokens = { inputTokens: r.inputTokens, outputTokens: r.outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const latencyMs = Date.now() - started;
    const usageId = await recordUsage({ ...req, model: r.model, usage, latencyMs, status: "SUCCESS", errorCode: "openai_backup" });
    logger.warn("ai.openai_backup_used", { feature: req.feature, reason: reason.code, model: r.model });
    return { data: r.data, model: r.model, usage, costUsd: 0, usageId, latencyMs };
  } catch (error) {
    logger.warn("ai.openai_backup_failed", { feature: req.feature, apiMessage: error instanceof AppError ? error.message : "unexpected error" });
    return null;
  }
}

export async function generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResponse<z.infer<S>>> {
  let anthropic: Anthropic;
  try {
    anthropic = await getClient(req.userId);
  } catch (error) {
    // No Claude key at all: the OpenAI backup can still answer.
    if (error instanceof AppError && error.code === "CONFIG_MISSING") {
      await enforceBudget(req.userId);
      const backup = await viaOpenAI(req, error, Date.now());
      if (backup) return backup;
    }
    throw error;
  }
  await enforceBudget(req.userId);

  const model = resolveModel(req.model);
  let useFallbacks = MODEL_PRICING[model]?.supportsFallbacks ?? false;
  const systemBlocks: Array<{ type: "text"; text: string; cache_control?: { type: "ephemeral" } }> = [
    { type: "text", text: `${req.system}\n\n${UNTRUSTED_RULES}`, cache_control: { type: "ephemeral" } },
  ];
  if (req.context) systemBlocks.push({ type: "text", text: req.context, cache_control: { type: "ephemeral" } });

  const started = Date.now();
  let lastUsage: UsageTokens = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

  for (let attempt = 1; attempt <= 2; attempt++) {
    const userContent =
      attempt === 1
        ? req.user
        : `${req.user}\n\nYour previous answer did not satisfy the required output schema. Return output that strictly matches the schema.`;
    try {
      const content: Anthropic.ContentBlockParam[] = [
        ...(req.attachments ?? []).map(
          (a): Anthropic.ContentBlockParam => ({
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: a.base64 },
            ...(a.title ? { title: a.title } : {}),
          }),
        ),
        { type: "text", text: userContent },
      ];
      const params = {
        model,
        max_tokens: req.maxTokens ?? 16000,
        system: systemBlocks,
        messages: [{ role: "user" as const, content }],
        output_config: { format: zodOutputFormat(req.schema), effort: req.effort ?? "medium" },
      };
      const send = (withFallbacks: boolean) =>
        withFallbacks
          ? anthropic.beta.messages.parse({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
          : anthropic.messages.parse(params);
      let message: Awaited<ReturnType<typeof send>>;
      try {
        message = await send(useFallbacks);
      } catch (error) {
        // If the server-side fallback beta itself is refused, the same request without it is still valid.
        if (useFallbacks && error instanceof Anthropic.BadRequestError && /fallback|beta/i.test(apiErrorMessage(error) ?? "")) {
          logger.warn("ai.fallbacks_refused", { feature: req.feature, apiMessage: apiErrorMessage(error) });
          useFallbacks = false;
          message = await send(false);
        } else {
          throw error;
        }
      }

      lastUsage = usageFrom(message as unknown as { usage: Record<string, unknown> });
      const latencyMs = Date.now() - started;
      const requestId = (message as unknown as { _request_id?: string | null })._request_id ?? null;

      if (message.stop_reason === "refusal") {
        await recordUsage({ ...req, model, usage: lastUsage, latencyMs, status: "REFUSAL", requestId });
        throw new AppError("AI_REFUSAL", "Claude declined this request. Rephrase the input and try again.");
      }
      if (message.stop_reason === "max_tokens") {
        await recordUsage({ ...req, model, usage: lastUsage, latencyMs, status: "INVALID_OUTPUT", errorCode: "max_tokens", requestId });
        throw new AppError("AI_INVALID_OUTPUT", "The response was cut off (output too long). Try a shorter request.");
      }

      const validated = validateOutput(req.schema, message.parsed_output);
      if (!validated.ok) {
        await recordUsage({ ...req, model, usage: lastUsage, latencyMs, status: "INVALID_OUTPUT", errorCode: "schema", requestId });
        if (attempt === 1) continue;
        throw new AppError("AI_INVALID_OUTPUT", "Claude returned an invalid response twice. Please retry.");
      }

      const usageId = await recordUsage({ ...req, model, usage: lastUsage, latencyMs, status: "SUCCESS", requestId });
      return {
        data: validated.data,
        model: (message as unknown as { model?: string }).model ?? model,
        usage: lastUsage,
        costUsd: estimateCostUsd(model, lastUsage),
        usageId,
        latencyMs,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      // The SDK validates `parsed_output` itself and throws a plain AnthropicError when the model's
      // JSON breaks the schema (e.g. an array length). Treat it like any invalid output: repair once.
      if (isStructuredOutputParseError(error)) {
        await recordUsage({ ...req, model, usage: lastUsage, latencyMs: Date.now() - started, status: "INVALID_OUTPUT", errorCode: "schema_parse" });
        if (attempt === 1) continue;
        throw new AppError("AI_INVALID_OUTPUT", "Claude returned an invalid response twice. Please retry.");
      }
      const mapped = mapError(error);
      await recordUsage({
        ...req,
        model,
        usage: lastUsage,
        latencyMs: Date.now() - started,
        status: "ERROR",
        errorCode: error instanceof Anthropic.APIError ? String(error.status ?? "api") : "network",
      });
      logger.warn("ai.call_failed", { feature: req.feature, code: mapped.code, status: error instanceof Anthropic.APIError ? error.status : null, apiMessage: apiErrorMessage(error) });
      if (isAccountProblem(error)) {
        const backup = await viaOpenAI(req, mapped, started);
        if (backup) return backup;
      }
      throw mapped;
    }
  }
  throw new AppError("AI_INVALID_OUTPUT", "Claude returned an invalid response. Please retry.");
}

export function aiMetadata(res: StructuredResponse<unknown>, extra: Record<string, unknown> = {}) {
  return {
    model: res.model,
    usageId: res.usageId,
    inputTokens: res.usage.inputTokens,
    outputTokens: res.usage.outputTokens,
    costUsd: res.costUsd,
    latencyMs: res.latencyMs,
    generatedAt: new Date().toISOString(),
    ...extra,
  };
}
