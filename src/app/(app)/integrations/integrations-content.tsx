import { CircleAlert, CircleCheck } from "lucide-react";

import { DateTime } from "@/components/app/date-time";
import { ApifyCard } from "@/components/integrations/apify-card";
import { StatusBadge } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { features, readEnv } from "@/lib/env";
import { getApifyStatus } from "@/lib/integrations/apify";
import { COMMENT_SCOPE, getScopes } from "@/lib/linkedin/config";
import { getIntegrationBoard } from "@/services/integrations";
import { getConnectionStatus } from "@/services/linkedin-connection";

import { getLastTestPost, TEST_CONFIRMATION } from "@/services/sandbox-test";

import { AnthropicCheckButton, LinkedInConnectionCard } from "./integrations-client";
import { SandboxTestCard } from "./sandbox-test-card";

const SCOPE_INFO: Record<string, string> = {
  openid: "Sign In with LinkedIn (OpenID Connect) — identifies the member.",
  profile: "Name and profile picture.",
  email: "Primary email address.",
  w_member_social: "Create posts on your behalf (Share on LinkedIn). Required for publishing.",
};

export async function IntegrationsContent({ searchParams }: { searchParams: PageProps<"/integrations">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const [board, linkedin, lastTest, apify] = await Promise.all([
    getIntegrationBoard(user.id),
    getConnectionStatus(user.id),
    getLastTestPost(user.id),
    getApifyStatus(user.id),
  ]);
  const result = typeof params.linkedin === "string" ? params.linkedin : null;
  const message = typeof params.message === "string" ? params.message : null;

  return (
    <div className="space-y-6">
      {result === "connected" ? (
        <Alert>
          <CircleCheck />
          <AlertTitle>LinkedIn connected</AlertTitle>
          <AlertDescription>Your tokens are stored encrypted. Nothing has been posted.</AlertDescription>
        </Alert>
      ) : null}
      {result === "confirm_ownership" ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>One more step: confirm this is your personal profile</AlertTitle>
          <AlertDescription>Publishing stays disabled until you confirm the authorized LinkedIn member below is you.</AlertDescription>
        </Alert>
      ) : null}
      {result === "cancelled" ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>Connection cancelled</AlertTitle>
          <AlertDescription>You declined on LinkedIn. Nothing was stored.</AlertDescription>
        </Alert>
      ) : null}
      {result === "error" || result === "confirmation_required" ? (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{result === "confirmation_required" ? "Confirmation required" : "LinkedIn connection failed"}</AlertTitle>
          <AlertDescription>{result === "confirmation_required" ? "Use the Connect button and confirm the dialog." : (message ?? "Unknown error.")}</AlertDescription>
        </Alert>
      ) : null}

      <LinkedInConnectionCard
        status={{
          configured: linkedin.configured,
          configProblems: linkedin.configProblems,
          connected: linkedin.connected,
          status: linkedin.status,
          accountId: linkedin.accountId,
          displayName: linkedin.displayName,
          email: linkedin.email,
          pictureUrl: linkedin.pictureUrl,
          memberUrn: linkedin.memberUrn,
          scopes: linkedin.scopes,
          expiresAt: linkedin.expiresAt,
          daysLeft: linkedin.daysLeft,
          ownershipConfirmed: linkedin.ownershipConfirmed,
          canPublish: linkedin.canPublish,
          canPublishComments: linkedin.canPublishComments,
          issues: linkedin.issues,
          apiVersionMessage: linkedin.apiVersion.message,
          apiVersionLevel: linkedin.apiVersion.level,
          lastHealthCheckAt: linkedin.lastHealthCheckAt,
          lastHealthStatus: linkedin.lastHealthStatus,
        }}
        requestedScopes={getScopes()}
        scopeInfo={SCOPE_INFO}
        commentScope={COMMENT_SCOPE}
        redirectUri={readEnv("LINKEDIN_REDIRECT_URI") ?? ""}
      />

      <SandboxTestCard canPublish={linkedin.canPublish} lastTest={lastTest} confirmationText={TEST_CONFIRMATION} />

      <details className="group rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-medium text-muted-foreground group-open:mb-4 hover:text-foreground">
          Technical services (AI, images, job search, background jobs, storage) — for troubleshooting
        </summary>
      <div className="grid gap-4 md:grid-cols-2">
        <OptionalKeyCard
          name="OpenAI GPT Image"
          configured={features.openaiImages()}
          summary="AI-illustrated images for your posts. Without it, posts use the built-in templates."
          variable="OPENAI_API_KEY"
        />
        <OptionalKeyCard
          name="JSearch (job discovery)"
          configured={features.jobSearch()}
          summary="Finds jobs that match your CV on the Jobs page. Without it, you add jobs by pasting an ad or a link."
          variable="JSEARCH_API_KEY"
        />
        {board
          .filter((c) => c.type !== "LINKEDIN")
          .map((card) => (
            <Card key={card.type}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  <span>
                    {card.name} {card.optional ? <span className="text-xs font-normal text-muted-foreground">(optional)</span> : null}
                  </span>
                  <StatusBadge status={card.status} />
                </CardTitle>
                <CardDescription>{card.summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
                  {card.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                {card.lastError ? <p className="text-xs text-destructive">Last check: {card.lastError}</p> : null}
                {card.lastCheckedAt ? <p className="text-xs text-muted-foreground">Checked <DateTime value={card.lastCheckedAt} /></p> : null}
                {card.type === "ANTHROPIC" ? <AnthropicCheckButton /> : null}
              </CardContent>
            </Card>
          ))}
        <ApifyCard status={apify} />
      </div>
      </details>
    </div>
  );
}

function OptionalKeyCard({ name, configured, summary, variable }: { name: string; configured: boolean; summary: string; variable: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span>
            {name} <span className="text-xs font-normal text-muted-foreground">(optional)</span>
          </span>
          <StatusBadge status={configured ? "CONNECTED" : "NOT_CONFIGURED"} />
        </CardTitle>
        <CardDescription>{summary}</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {configured ? "Key configured on the server." : <>Add <code className="font-mono text-xs">{variable}</code> to the server&apos;s environment settings, then restart the app.</>}
      </CardContent>
    </Card>
  );
}
