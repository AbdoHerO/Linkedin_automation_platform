import { ChevronDown, CircleAlert, CircleCheck, CircleX, KeyRound, PlugZap, Server, Waypoints } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { Em, IconBadge, PageTitle, Pill, type Tone } from "@/components/app/kit";
import { humanizeEnum } from "@/components/app/status-badge";
import { ApifyCard } from "@/components/integrations/apify-card";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { readEnv } from "@/lib/env";
import { getApifyStatus } from "@/lib/integrations/apify";
import { COMMENT_SCOPE, getScopes } from "@/lib/linkedin/config";
import { cn } from "@/lib/utils";
import { getIntegrationBoard } from "@/services/integrations";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { getLastTestPost, TEST_CONFIRMATION } from "@/services/sandbox-test";

import { SettingsCard } from "../settings/settings-card";
import { AnthropicCheckButton, LinkedInConnectionCard } from "./integrations-client";
import { SandboxTestCard } from "./sandbox-test-card";
import { statusTone } from "./status-tone";
import { configured } from "@/lib/config/credentials";

const SCOPE_INFO: Record<string, string> = {
  openid: "Sign In with LinkedIn (OpenID Connect) — identifies the member.",
  profile: "Name and profile picture.",
  email: "Primary email address.",
  w_member_social: "Create posts on your behalf (Share on LinkedIn). Required for publishing.",
};

const RESULT: Record<string, { title: string; text: string; tone: Tone }> = {
  connected: { title: "LinkedIn connected", text: "Your tokens are stored encrypted. Nothing has been posted.", tone: "green" },
  confirm_ownership: { title: "One more step: confirm this is your personal profile", text: "Publishing stays disabled until you confirm the authorized LinkedIn member below is you.", tone: "amber" },
  cancelled: { title: "Connection cancelled", text: "You declined on LinkedIn. Nothing was stored.", tone: "slate" },
  confirmation_required: { title: "Confirmation required", text: "Use the Connect button and confirm the dialog.", tone: "red" },
};

const BANNER: Partial<Record<Tone, string>> = {
  green: "bg-emerald-50 text-emerald-900 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-500/20",
  amber: "bg-amber-50 text-amber-950 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/20",
  red: "bg-red-50 text-red-900 ring-red-200/70 dark:bg-red-500/10 dark:text-red-100 dark:ring-red-500/20",
  slate: "bg-card text-foreground ring-black/[0.05] dark:ring-white/10",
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
  const notice = result === "error" ? { title: "LinkedIn connection failed", text: message ?? "Unknown error.", tone: "red" as Tone } : result ? RESULT[result] : null;
  const redirectUri = readEnv("LINKEDIN_REDIRECT_URI") ?? "";
  const scopes = ["openid", "profile", "email", "w_member_social", COMMENT_SCOPE];

  return (
    <div className="space-y-6">
      <PageTitle
        icon={PlugZap}
        title="LinkedIn connection"
        subtitle={
          !linkedin.configured ? (
            <>
              <Em tone="red">LinkedIn app not set up yet</Em> · secrets are never displayed
            </>
          ) : linkedin.canPublish ? (
            <>
              <Em tone="green">Connected as {linkedin.displayName ?? "you"}</Em>
              {linkedin.daysLeft !== null ? ` · authorization renews in ${linkedin.daysLeft} days` : null}
            </>
          ) : linkedin.accountId && !linkedin.ownershipConfirmed ? (
            <Em tone="orange">Confirm it is your profile to publish</Em>
          ) : linkedin.accountId ? (
            <Em tone="orange">Publishing is not available yet</Em>
          ) : (
            "Not connected yet · connecting never posts anything"
          )
        }
      />

      {notice ? (
        <div role="status" className={cn("flex items-start gap-3 rounded-2xl px-4 py-3 text-sm ring-1", BANNER[notice.tone] ?? BANNER.slate)}>
          {notice.tone === "green" ? <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>
            <span className="font-semibold">{notice.title}.</span> {notice.text}
          </span>
        </div>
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
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 2xl:grid-cols-3">
        <SettingsCard icon={KeyRound} tone="green" title="Permissions" hint={linkedin.accountId ? "What your LinkedIn authorization allows." : "Granted when you connect."}>
          <ul className="flex flex-wrap gap-1.5">
            {scopes.map((s) => {
              const granted = linkedin.scopes.includes(s);
              return (
                <li key={s} title={SCOPE_INFO[s]}>
                  <Pill tone={granted ? "green" : "slate"} icon={granted ? CircleCheck : CircleX} className="font-mono">
                    {s}
                  </Pill>
                </li>
              );
            })}
          </ul>
          {linkedin.accountId && !linkedin.canPublishComments ? (
            <p className="text-xs text-muted-foreground">
              Without <code className="font-mono">{COMMENT_SCOPE}</code>, comments and replies are drafted for you to post yourself.
            </p>
          ) : null}
        </SettingsCard>

        <SettingsCard icon={Waypoints} tone="blue" title="Developer app" hint="Redirect URL to register in the LinkedIn Developer Portal (Auth tab).">
          <div className="flex items-center gap-1">
            <code className="min-w-0 flex-1 truncate rounded-xl bg-muted px-3 py-2 font-mono text-xs">{redirectUri || "(LINKEDIN_REDIRECT_URI not set)"}</code>
            {redirectUri ? <CopyButton text={redirectUri} size="icon" variant="ghost" label="Copy redirect URL" /> : null}
          </div>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Pill tone={linkedin.apiVersion.level === "ok" ? "green" : linkedin.apiVersion.level === "warning" ? "amber" : linkedin.apiVersion.level === "expired" ? "red" : "slate"} className="shrink-0">
              API {linkedin.apiVersion.version}
            </Pill>
            <span>{linkedin.apiVersion.message}</span>
          </p>
        </SettingsCard>

        <SandboxTestCard canPublish={linkedin.canPublish} lastTest={lastTest} confirmationText={TEST_CONFIRMATION} />
      </div>

      <Card className="gap-0 py-0">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-3 p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <IconBadge icon={Server} tone="slate" size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block font-heading text-[1.05rem] font-bold tracking-tight">Technical services</span>
              <span className="block text-sm text-muted-foreground">AI, images, job search, background jobs and storage, for troubleshooting.</span>
            </span>
            <ChevronDown className="size-5 text-muted-foreground transition group-open:rotate-180" aria-hidden />
          </summary>
          <CardContent className="grid grid-cols-1 items-start gap-4 pb-5 md:grid-cols-2">
            <OptionalKeyCard name="OpenAI GPT Image" configured={(await configured.openaiImages(user.id))} summary="AI-illustrated images for your posts. Without it, posts use the built-in templates." anchor="openai" />
            <OptionalKeyCard name="JSearch (job discovery)" configured={(await configured.jobSearch(user.id))} summary="Finds jobs that match your CV. Without it, you add jobs by pasting an ad or a link." anchor="jsearch" />
            {board
              .filter((c) => c.type !== "LINKEDIN")
              .map((card) => (
                <ServiceTile key={card.type} name={card.name} optional={card.optional} status={card.status} summary={card.summary}>
                  <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
                    {card.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                  {card.lastError ? <p className="text-xs text-destructive">Last check: {card.lastError}</p> : null}
                  {card.lastCheckedAt ? (
                    <p className="text-xs text-muted-foreground">
                      Checked <DateTime value={card.lastCheckedAt} />
                    </p>
                  ) : null}
                  {card.type === "ANTHROPIC" ? <AnthropicCheckButton /> : null}
                </ServiceTile>
              ))}
            <div className="md:col-span-2">
              <ApifyCard status={apify} />
            </div>
          </CardContent>
        </details>
      </Card>
    </div>
  );
}

function ServiceTile({ name, optional, status, summary, children }: { name: string; optional: boolean; status: string; summary: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-2xl bg-muted/40 p-4 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{name}</p>
        {optional ? <span className="text-xs text-muted-foreground">(optional)</span> : null}
        <Pill tone={statusTone(status)} className="ms-auto">
          {humanizeEnum(status)}
        </Pill>
      </div>
      <p className="text-sm text-muted-foreground">{summary}</p>
      {children}
    </div>
  );
}

function OptionalKeyCard({ name, configured, summary, anchor }: { name: string; configured: boolean; summary: string; anchor: string }) {
  return (
    <ServiceTile name={name} optional status={configured ? "CONNECTED" : "NOT_CONFIGURED"} summary={summary}>
      <p className="text-xs text-muted-foreground">
        {configured ? "Key in place." : "No key yet."}{" "}
        <Link href={`/settings/keys#${anchor}`} className="font-semibold text-primary underline-offset-2 hover:underline">
          {configured ? "Manage it in API keys" : "Add it in API keys"}
        </Link>
      </p>
    </ServiceTile>
  );
}
