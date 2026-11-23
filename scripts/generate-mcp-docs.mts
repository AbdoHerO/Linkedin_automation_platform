/**
 * Writes docs/MCP_TOOLS.md from the tool definitions in src/lib/mcp (names, permissions, descriptions and every input
 * field from the zod schemas), so the reference never drifts from the code.
 *
 *   npm run docs:mcp  (scripts/generate-mcp-docs.mts)
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

const { MCP_TOOLS, MCP_INSTRUCTIONS, MCP_SERVER_NAME, MCP_SERVER_VERSION } = await import("@/lib/mcp/server");
const { SCOPE_INFO, TOKEN_SCOPES } = await import("@/services/api-tokens");

interface JsonSchema {
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  description?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string;
  format?: string;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: JsonSchema | boolean;
}

function typeOf(s: JsonSchema): string {
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" \\| ");
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (s.anyOf) return [...new Set(s.anyOf.map(typeOf))].join(" \\| ");
  if (s.type === "array") return `${s.items ? typeOf(s.items) : "any"}[]`;
  if (s.type === "object" && s.properties) return `{ ${Object.entries(s.properties).map(([k, v]) => `${k}: ${typeOf(v)}`).join(", ")} }`;
  if (s.type === "object") return "object";
  return Array.isArray(s.type) ? s.type.join(" \\| ") : (s.type ?? "any");
}

function limits(s: JsonSchema): string {
  const parts: string[] = [];
  const src = s.anyOf?.find((x) => x.type !== "null") ?? s;
  if (src.minLength !== undefined || src.maxLength !== undefined) parts.push(`length ${src.minLength ?? 0}–${src.maxLength ?? "∞"}`);
  if (src.minimum !== undefined || src.maximum !== undefined) parts.push(`${src.minimum ?? "-∞"}–${src.maximum ?? "∞"}`);
  if (src.minItems !== undefined || src.maxItems !== undefined) parts.push(`${src.minItems ?? 0}–${src.maxItems ?? "∞"} items`);
  if (src.format) parts.push(src.format);
  if (src.pattern) parts.push(`pattern \`${src.pattern}\``);
  if (s.default !== undefined) parts.push(`default ${JSON.stringify(s.default)}`);
  return parts.join(", ");
}

const lines: string[] = [];
lines.push("# MCP tools reference");
lines.push("");
lines.push(`> Generated from \`src/lib/mcp/*\` by \`npm run docs:mcp\` — do not edit by hand. Server \`${MCP_SERVER_NAME}\` v${MCP_SERVER_VERSION}, ${MCP_TOOLS.length} tools. See [MCP.md](MCP.md) for setup and safety.`);
lines.push("");
lines.push("## Permissions (token scopes)");
lines.push("");
lines.push("| Scope | Meaning | Tools |");
lines.push("|---|---|---|");
for (const s of TOKEN_SCOPES) lines.push(`| \`${s}\` | ${SCOPE_INFO[s].description} | ${MCP_TOOLS.filter((t) => t.scope === s).length} |`);
lines.push("");
lines.push("## Instructions sent to agents");
lines.push("");
lines.push("```text");
lines.push(MCP_INSTRUCTIONS);
lines.push("```");
lines.push("");
lines.push("## Index");
lines.push("");
lines.push("| Tool | Scope | Title |");
lines.push("|---|---|---|");
for (const t of MCP_TOOLS) lines.push(`| [\`${t.name}\`](#${t.name.replace(/_/g, "_")}) | ${t.scope} | ${t.title} |`);
lines.push("");
for (const t of MCP_TOOLS) {
  const schema = z.toJSONSchema(z.object(t.input), { io: "input", unrepresentable: "any" }) as JsonSchema;
  const required = new Set(schema.required ?? []);
  lines.push(`### ${t.name}`);
  lines.push("");
  const flags = [t.annotations.readOnlyHint ? "read-only" : null, t.annotations.destructiveHint ? "destructive" : null, t.annotations.openWorldHint ? "acts on LinkedIn" : null].filter(Boolean);
  lines.push(`**${t.title}** · scope \`${t.scope}\`${t.policy ? ` · policy \`${t.policy}\`` : ""}${flags.length ? ` · ${flags.join(", ")}` : ""}`);
  lines.push("");
  lines.push(t.description);
  lines.push("");
  const props = Object.entries(schema.properties ?? {});
  if (!props.length) {
    lines.push("_No arguments._");
  } else {
    lines.push("| Argument | Type | Required | Limits / default |");
    lines.push("|---|---|---|---|");
    for (const [name, p] of props) lines.push(`| \`${name}\` | ${typeOf(p)} | ${required.has(name) ? "yes" : "no"} | ${limits(p)} |`);
  }
  lines.push("");
}

const out = path.resolve("docs/MCP_TOOLS.md");
writeFileSync(out, lines.join("\n"));
console.log(`wrote ${out} (${MCP_TOOLS.length} tools)`);
