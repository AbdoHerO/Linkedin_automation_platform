"use client";

import { Activity, CircleCheck, CircleX, LogOut, PlugZap, RefreshCw, ShieldCheck } from "lucide-react";

import { DateTime } from "@/components/app/date-time";
import { CopyButton } from "@/components/app/copy-button";
import { PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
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
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useServerAction } from "@/hooks/use-server-action";

import { checkAnthropicAction, confirmOwnershipAction, disconnectLinkedInAction, linkedinHealthCheckAction } from "./actions";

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
        <Button disabled={!configured}>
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

export function LinkedInConnectionCard({
  status,
  requestedScopes,
  scopeInfo,
  commentScope,
  redirectUri,
}: {
  status: LinkedInStatusView;
  requestedScopes: string[];
  scopeInfo: Record<string, string>;
  commentScope: string;
  redirectUri: string;
}) {
  const confirm = useServerAction(confirmOwnershipAction, { success: "Ownership confirmed — publishing can be used after approvals." });
  const health = useServerAction(linkedinHealthCheckAction, { success: (r) => `Token status: ${r.detail}` });
  const disconnect = useServerAction(disconnectLinkedInAction, { success: "Disconnected. Tokens deleted from this app." });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-md bg-[#0A66C2] text-white">
              <LinkedInIcon className="size-4" />
            </span>
            LinkedIn — personal profile
          </span>
          <StatusBadge status={status.status} />
        </CardTitle>
        <CardDescription>Official OAuth 2.0 authorization code flow · products: Share on LinkedIn + Sign In with LinkedIn using OpenID Connect.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!status.configured ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <p className="font-medium">Configuration needed in .env.local</p>
            <ul className="list-disc ps-5">
              {status.configProblems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {status.accountId ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar className="size-14">
              {status.pictureUrl ? <AvatarImage src={status.pictureUrl} alt="" /> : null}
              <AvatarFallback>{(status.displayName ?? "LI").slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="space-y-0.5 text-sm">
              <p className="font-medium">{status.displayName ?? "LinkedIn member"}</p>
              {status.email ? <p className="text-muted-foreground">{status.email}</p> : null}
              <p className="font-mono text-xs text-muted-foreground">{status.memberUrn}</p>
              <p className="text-xs text-muted-foreground">
                {status.expiresAt ? (
                  <>
                    Authorization expires <DateTime value={status.expiresAt} format="date" /> ({status.daysLeft} days)
                  </>
                ) : null}
                {status.lastHealthCheckAt ? (
                  <>
                    {" "}
                    · last check <DateTime value={status.lastHealthCheckAt} />: {status.lastHealthStatus}
                  </>
                ) : null}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No LinkedIn account connected.</p>
        )}

        {status.accountId && !status.ownershipConfirmed ? (
          <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
            <p className="font-medium">Is this your personal LinkedIn profile?</p>
            <p className="text-muted-foreground">The app never assumes the authorized member is the owner. Confirm only if the identity above is yours.</p>
            <PendingButton pending={confirm.pending} onClick={() => confirm.run({ accountId: status.accountId! })}>
              <ShieldCheck /> Yes, this is my personal profile
            </PendingButton>
          </div>
        ) : null}

        {status.accountId ? (
          <div className="space-y-2 text-sm">
            <p className="font-medium">Granted scopes</p>
            <div className="flex flex-wrap gap-2">
              {["openid", "profile", "email", "w_member_social", commentScope].map((s) => {
                const granted = status.scopes.includes(s);
                return (
                  <span key={s} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${granted ? "" : "text-muted-foreground"}`}>
                    {granted ? <CircleCheck className="size-3 text-emerald-600" /> : <CircleX className="size-3" />} {s}
                  </span>
                );
              })}
            </div>
            {!status.canPublishComments ? (
              <p className="text-xs text-muted-foreground">
                <code>{commentScope}</code> (Community Management API) is not granted, so comments and replies are drafted for you to post manually.
              </p>
            ) : null}
          </div>
        ) : null}

        {status.issues.length ? (
          <ul className="list-disc space-y-1 ps-5 text-sm text-amber-700 dark:text-amber-400">
            {status.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        ) : null}

        <div className="space-y-1 rounded-lg bg-muted/40 p-3 text-xs">
          <p className="font-medium">Authorized redirect URL to register in the LinkedIn Developer Portal (Auth tab):</p>
          <div className="flex items-center gap-2">
            <code className="break-all">{redirectUri || "(LINKEDIN_REDIRECT_URI not set)"}</code>
            {redirectUri ? <CopyButton text={redirectUri} size="icon" variant="ghost" label="Copy redirect URL" /> : null}
          </div>
          <p className="text-muted-foreground">{status.apiVersionMessage}</p>
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <ConnectDialog mode={status.accountId ? "reconnect" : "connect"} configured={status.configured} requestedScopes={requestedScopes} scopeInfo={scopeInfo} />
        {status.accountId ? (
          <>
            <PendingButton variant="outline" pending={health.pending} onClick={() => health.run()}>
              <Activity /> Check connection
            </PendingButton>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost">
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
      </CardFooter>
    </Card>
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
