import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { sha256Hex } from "@/lib/crypto/hash";
import { buildMcpServer } from "@/lib/mcp/server";
import { hitRateLimit } from "@/lib/rate-limit";
import { authenticateApiToken } from "@/services/api-tokens";

/**
 * MCP server for AI agents (Streamable HTTP, stateless, JSON responses).
 * Auth: `Authorization: Bearer alk_…` — a personal access token created in Settings → AI agents (MCP).
 * Each token acts as its owner, limited by its scopes (read, write, approve, publish).
 */
export const maxDuration = 300; // AI tools (generate_post, write_cover_letter…) can take about a minute

function unauthorized(message: string, status = 401) {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    { status, headers: { "WWW-Authenticate": 'Bearer realm="linkedin-career-assistant", error="invalid_token"', "Cache-Control": "no-store" } },
  );
}

async function handle(request: Request): Promise<Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, "").trim() : "";
  const ctx = await authenticateApiToken(token);
  if (!ctx) {
    // Slow down guessing: a few failed attempts per minute per client.
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const limiter = await hitRateLimit(`mcp-auth:${sha256Hex(ip)}`, 30, 60);
    if (!limiter.allowed) return unauthorized("Too many attempts with an invalid token. Wait a minute.", 429);
    return unauthorized(token ? "This token is invalid, revoked or expired." : "Missing token. Send Authorization: Bearer <token> (create one in Settings → AI agents (MCP)).");
  }

  const server = buildMcpServer(ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } finally {
    void server.close().catch(() => {});
  }
}

export { handle as DELETE, handle as GET, handle as POST };
