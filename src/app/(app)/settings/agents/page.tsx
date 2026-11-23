import { Bot } from "lucide-react";
import { Suspense } from "react";

import { Em, PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { getAppUrl } from "@/lib/env";
import { MCP_TOOLS } from "@/lib/mcp/server";
import { listApiTokens, SCOPE_INFO, TOKEN_SCOPES } from "@/services/api-tokens";

import { AgentsContent } from "./agents-content";

export const metadata = { title: "AI agents (MCP)" };

export default function AgentsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={Bot} tone="violet" title="AI agents (MCP)" />
          <PageSkeleton rows={5} />
        </div>
      }
    >
      <Agents />
    </Suspense>
  );
}

async function Agents() {
  const user = await requireUser();
  const tokens = await listApiTokens(user.id);
  const active = tokens.filter((t) => t.state === "active").length;
  return (
    <div className="space-y-6">
      <PageTitle
        icon={Bot}
        tone="violet"
        title="AI agents (MCP)"
        subtitle={
          <>
            {active ? <Em tone="violet">{active === 1 ? "1 active token" : `${active} active tokens`}</Em> : "No active token"} · each token acts as you, only with the permissions you give it
          </>
        }
      />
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
    </div>
  );
}
