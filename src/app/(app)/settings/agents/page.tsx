import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { getAppUrl } from "@/lib/env";
import { MCP_TOOLS } from "@/lib/mcp/server";
import { listApiTokens, SCOPE_INFO, TOKEN_SCOPES } from "@/services/api-tokens";

import { AgentsContent } from "./agents-content";

export const metadata = { title: "AI agents (MCP)" };

export default function AgentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="AI agents (MCP)"
        description="Let an AI agent (Claude, ChatGPT, Cursor, your own) work in your account through the Model Context Protocol: write and publish posts, update your voice and career facts, manage your CV and job applications. Each token acts as you, only with the permissions you give it."
      />
      <Suspense fallback={<PageSkeleton rows={5} />}>
        <Agents />
      </Suspense>
    </div>
  );
}

async function Agents() {
  const user = await requireUser();
  const tokens = await listApiTokens(user.id);
  return (
    <AgentsContent
      endpoint={`${getAppUrl()}/api/mcp`}
      tokens={tokens.map((t) => ({
        id: t.id,
        name: t.name,
        prefix: t.prefix,
        scopes: t.scopes,
        createdAt: t.createdAt.toISOString(),
        lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
        expiresAt: t.expiresAt?.toISOString() ?? null,
        state: t.state,
      }))}
      scopes={TOKEN_SCOPES.map((s) => ({ id: s, ...SCOPE_INFO[s], tools: MCP_TOOLS.filter((t) => t.scope === s).map((t) => ({ name: t.name, title: t.title })) }))}
    />
  );
}
