import "server-only";

import { z, ZodError } from "zod";

import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { TokenContext, TokenScope } from "@/services/api-tokens";
import { getPolicyDefinition, getPolicyMode } from "@/services/policies";

/** Calls per token per minute (AI calls are also limited by the owner's monthly AI budget). */
export const MCP_CALLS_PER_MINUTE = 120;

export interface McpToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface ToolDef<S extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  /** The token needs this scope for the tool to be listed and callable. */
  scope: TokenScope;
  input: S;
  annotations?: McpToolAnnotations;
  /**
   * The owner's automation policy that governs this tool (Settings → Advanced: policies). Agents are refused when it
   * is "Disabled" or "Manual only" (= only when the owner clicks); every other rule is enforced by the service itself.
   */
  policy?: PolicyActionName;
  run: (ctx: TokenContext, args: z.infer<z.ZodObject<S>>) => Promise<unknown>;
}

type PolicyActionName = Parameters<typeof getPolicyMode>[1];

export interface McpTool {
  name: string;
  title: string;
  description: string;
  scope: TokenScope;
  policy: string | null;
  input: z.ZodRawShape;
  annotations: McpToolAnnotations;
  invoke: (ctx: TokenContext, raw: unknown) => Promise<McpToolResult>;
}

export interface McpToolResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

const HIDDEN_KEYS = new Set([
  "userId",
  "passwordHash",
  "tokenHash",
  "contentHash",
  "aiMetadata",
  "detectorReport",
  "humanizerReport",
  "accessTokenEncrypted",
  "refreshTokenEncrypted",
  "encryptedAccessToken",
  "encryptedRefreshToken",
  "storageKey",
]);

/** JSON-safe, compact view of service results: dates as ISO strings, decimals as numbers, internals removed. */
export function toPlain(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (depth > 8) return "…";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") return value.length > 30_000 ? `${value.slice(0, 30_000)}… (truncated)` : value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => toPlain(v, depth + 1));
  const decimal = value as { toNumber?: () => number; constructor?: { name?: string } };
  if (typeof decimal.toNumber === "function" && decimal.constructor?.name?.includes("Decimal")) return decimal.toNumber();
  if (value instanceof Uint8Array) return `(${value.byteLength} bytes)`;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (HIDDEN_KEYS.has(k) || typeof v === "function") continue;
    out[k] = toPlain(v, depth + 1);
  }
  return out;
}

function errorResult(message: string): McpToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Only ids and short values go to the audit log (never post text or CVs). */
function auditArgs(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args)) {
    if (/id$|Id$|^stage$|^filter$|^mode$|^on$|^at$|^status$|^language$|^scopes?$/.test(k)) out[k] = typeof v === "string" ? v.slice(0, 120) : v;
    else if (typeof v === "string") out[k] = `(${v.length} chars)`;
  }
  return out;
}

export function defineTool<S extends z.ZodRawShape>(def: ToolDef<S>): McpTool {
  const schema = z.object(def.input).strict();
  return {
    name: def.name,
    title: def.title,
    description: def.description,
    scope: def.scope,
    policy: def.policy ?? null,
    input: def.input,
    annotations: { readOnlyHint: def.scope === "read", destructiveHint: false, openWorldHint: def.scope === "publish", ...def.annotations },
    async invoke(ctx, raw) {
      try {
        if (!ctx.scopes.includes(def.scope)) return errorResult(`This token does not have the "${def.scope}" permission. Ask the owner to create a token with it.`);
        await enforceRateLimit(`mcp:${ctx.tokenId}`, MCP_CALLS_PER_MINUTE, 60, "agent requests");
        const args = schema.parse(raw ?? {});
        if (def.policy) {
          const mode = await getPolicyMode(ctx.userId, def.policy);
          if (mode === "DISABLED" || mode === "MANUAL_ONLY") {
            throw new AppError("POLICY_BLOCKED", `"${getPolicyDefinition(def.policy).label}" is set to ${mode === "DISABLED" ? "Disabled" : "Manual only"} in the owner's policies, so AI agents cannot do it.`);
          }
        }
        const result = await def.run(ctx, args);
        if (def.scope !== "read") {
          await audit({
            userId: ctx.userId,
            actorType: "AGENT",
            action: `mcp.${def.name}`,
            entityType: "ApiToken",
            entityId: ctx.tokenId,
            metadata: { token: ctx.tokenName, args: auditArgs(args as Record<string, unknown>) },
          });
        }
        const plain = toPlain(result ?? { ok: true });
        return { content: [{ type: "text", text: JSON.stringify(plain, null, 2) }] };
      } catch (error) {
        if (error instanceof AppError) return errorResult(`${error.code}: ${error.message}`);
        if (error instanceof ZodError) return errorResult(`Invalid input: ${error.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`);
        logger.error("mcp.tool_failed", { tool: def.name, error });
        return errorResult("Unexpected error while running this tool. Nothing else was changed; try again or check the app.");
      }
    },
  };
}
