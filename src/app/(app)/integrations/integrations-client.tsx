"use client";

import { Activity, CircleAlert, LogOut, PlugZap, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { DateTime } from "@/components/app/date-time";
import { PendingButton } from "@/components/app/form-controls";
import { HeroCard, Pill } from "@/components/app/kit";
import { humanizeEnum } from "@/components/app/status-badge";
import { LinkedInIcon } from "@/components/icons/linkedin-icon";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { checkAnthropicAction, confirmOwnershipAction, disconnectLinkedInAction, linkedinHealthCheckAction } from "./actions";
import { statusTone } from "./status-tone";

interface LinkedInStatusView {
  configured: boolean;
  configProblems: string[];
  connected: boolean;
  status: string;
  accountId: string | null;
  displayName: string | null;
  email: string | null;
  pictureUrl: string | null;
  memberUrn: string | null;
  scopes: string[];
  expiresAt: string | null;
  daysLeft: number | null;
  ownershipConfirmed: boolean;
  canPublish: boolean;
  canPublishComments: boolean;
  issues: string[];
  apiVersionMessage: string;
  apiVersionLevel: string;
  lastHealthCheckAt: string | null;
  lastHealthStatus: string | null;
}

/** LinkedIn authorizations last 60 days. */
const TOKEN_DAYS = 60;

function ConnectDialog({
  mode,
  configured,
  requestedScopes,
  scopeInfo,
}: {
  mode: "connect" | "reconnect";
  configured: boolean;
  requestedScopes: string[];
  scopeInfo: Record<string, string>;
}) {
  const href = `/api/integrations/linkedin/connect?confirm=1${mode === "reconnect" ? "&mode=reconnect" : ""}`;
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="lg" disabled={!configured}>
          <PlugZap /> {mode === "connect" ? "Connect LinkedIn" : "Reconnect"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{mode === "connect" ? "Connect your personal LinkedIn profile?" : "Renew the LinkedIn authorization?"}</AlertDialogTitle>
          <AlertDialogDescription>You will be redirected to LinkedIn to approve access for your developer app. Nothing is posted by connecting.</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 text-sm">
          <p className="font-medium">Permissions requested (exactly these):</p>
          <ul className="space-y-1">
            {requestedScopes.map((s) => (
              <li key={s}>
                <code>{s}</code> — <span className="text-muted-foreground">{scopeInfo[s] ?? "custom scope from LINKEDIN_SCOPES"}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Sign in with the LinkedIn account you want to publish as (your personal profile, not your Company Page). Tokens last 60 days; you will be reminded to reconnect.
          </p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction asChild>
            <a href={href}>Continue to LinkedIn</a>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The LinkedIn connection hero: who is connected, the authorization's lifetime, and connect / check / disconnect. */
export function LinkedInConnectionCard({ status, requestedScopes, scopeInfo }: { status: LinkedInStatusView; requestedScopes: string[]; scopeInfo: Record<string, string> }) {
  const confirm = useServerAction(confirmOwnershipAction, { success: "Ownership confirmed — publishing can be used after approvals." });
  const health = useServerAction(linkedinHealthCheckAction, { success: (r) => `Token status: ${r.detail}` });
  const disconnect = useServerAction(disconnectLinkedInAction, { success: "Disconnected. Tokens deleted from this app." });
  const days = status.daysLeft;
  const lifeTone = days === null ? "slate" : days <= 7 ? "red" : days <= 14 ? "amber" : "green";

  return (
    <HeroCard>
      <section aria-label="LinkedIn account" className="space-y-5">
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            {status.accountId ? (
              <Avatar className="size-16 shadow-card ring-4 ring-white/70 dark:ring-white/10">
                {status.pictureUrl ? <AvatarImage src={status.pictureUrl} alt="" /> : null}
                <AvatarFallback className="text-lg font-bold">{(status.displayName ?? "LI").slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
            ) : (
              <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
                <LinkedInIcon className="size-7" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-xl font-extrabold tracking-tight">{status.accountId ? (status.displayName ?? "LinkedIn member") : "Your personal LinkedIn profile"}</h2>
                <Pill tone={statusTone(status.status)}>{humanizeEnum(status.status)}</Pill>
              </div>
              {status.accountId ? (
                <>
                  {status.email ? <p className="truncate text-sm text-muted-foreground">{status.email}</p> : null}
                  <p className="truncate font-mono text-xs text-muted-foreground">{status.memberUrn}</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Official LinkedIn sign-in. Connecting never posts anything.</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ConnectDialog mode={status.accountId ? "reconnect" : "connect"} configured={status.configured} requestedScopes={requestedScopes} scopeInfo={scopeInfo} />
            {status.accountId ? (
              <>
                <PendingButton size="lg" variant="outline" pending={health.pending} onClick={() => health.run()}>
                  <Activity /> Check connection
                </PendingButton>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="lg" variant="ghost">
                      <LogOut /> Disconnect
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Disconnect LinkedIn?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Tokens are deleted from this app and scheduled publications are cancelled. LinkedIn documents no revocation endpoint: to fully revoke access, also remove the app in LinkedIn → Settings & Privacy → Data privacy → Permitted services.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => disconnect.run()}>Disconnect</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            ) : null}
          </div>
        </div>

        {status.accountId && status.expiresAt ? (
          <div className="space-y-2 rounded-2xl bg-card/80 p-3.5 shadow-xs ring-1 ring-white/80 dark:bg-white/5 dark:ring-white/10">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>
                Authorization expires <DateTime value={status.expiresAt} format="date" />
              </span>
              {days !== null ? <Pill tone={lifeTone}>{days} days left</Pill> : null}
              {status.lastHealthCheckAt ? (
                <span className="ms-auto text-xs text-muted-foreground">
                  Last check <DateTime value={status.lastHealthCheckAt} />: {status.lastHealthStatus}
                </span>
              ) : null}
            </div>
            {days !== null ? (
              <span className="block h-2 overflow-hidden rounded-full bg-muted dark:bg-white/10" role="img" aria-label={`${days} of ${TOKEN_DAYS} days left`}>
                <span
                  className={cn("block h-full rounded-full", lifeTone === "red" ? "bg-red-500" : lifeTone === "amber" ? "bg-amber-500" : "bg-emerald-500")}
                  style={{ width: `${Math.max(3, Math.min(100, Math.round((days / TOKEN_DAYS) * 100)))}%` }}
                />
              </span>
            ) : null}
          </div>
        ) : null}

        {!status.configured ? (
          <div className="space-y-1 rounded-2xl bg-red-50 p-3.5 text-sm text-red-950 ring-1 ring-red-200/70 dark:bg-red-500/10 dark:text-red-100 dark:ring-red-500/20">
            <p className="flex items-center gap-2 font-semibold">
              <CircleAlert className="size-4 shrink-0" aria-hidden />
              Set up the LinkedIn app first
            </p>
            <ul className="list-disc ps-10 text-xs">
              {status.configProblems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Link href="/settings/keys#linkedin" className="ms-6 inline-flex items-center gap-1 text-xs font-semibold text-red-800 underline underline-offset-2 hover:text-red-950 dark:text-red-200">
              Open Settings → API keys
            </Link>
          </div>
        ) : null}

        {status.accountId && !status.ownershipConfirmed ? (
          <div className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-3.5 text-sm text-amber-950 ring-1 ring-amber-200/70 sm:flex-row sm:items-center dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/20">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Is this your personal LinkedIn profile?</p>
              <p className="text-xs opacity-80">The app never assumes the authorized member is you. Confirm only if the identity above is yours.</p>
            </div>
            <PendingButton pending={confirm.pending} onClick={() => confirm.run({ accountId: status.accountId! })}>
              <ShieldCheck /> Yes, this is my personal profile
            </PendingButton>
          </div>
        ) : null}

        {status.issues.length ? (
          <ul className="space-y-1 text-sm text-amber-800 dark:text-amber-300">
            {status.issues.map((i) => (
              <li key={i} className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {i}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </HeroCard>
  );
}

export function AnthropicCheckButton() {
  const check = useServerAction(checkAnthropicAction, { success: (r) => `Claude API reachable (model ${r.model}).` });
  return (
    <PendingButton size="sm" variant="outline" pending={check.pending} onClick={() => check.run()}>
      <RefreshCw /> Check API key
    </PendingButton>
  );
}
