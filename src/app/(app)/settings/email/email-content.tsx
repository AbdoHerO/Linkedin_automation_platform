"use client";

import { Bot, CircleAlert, CircleCheck, ExternalLink, Mail, Paperclip, ShieldCheck, Unplug } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useServerAction } from "@/hooks/use-server-action";
import type { GoogleStatus } from "@/services/google-connection";

import { disconnectGoogleAction, sendTestEmailAction } from "./actions";

interface EmailRow {
  id: string;
  to: string[];
  subject: string;
  status: "SENT" | "FAILED";
  error: string | null;
  sentBy: string;
  attachments: string[];
  jobId: string | null;
  createdAt: string;
  preview: string;
}

const RESULT: Record<string, { title: string; text: string; bad?: boolean }> = {
  connected: { title: "Gmail connected", text: "The app can now send emails from your address when you click Send. Your tokens are stored encrypted." },
  cancelled: { title: "Connection cancelled", text: "You declined on Google. Nothing was stored." },
  confirmation_required: { title: "Confirmation required", text: "Use the Connect Gmail button and confirm the dialog.", bad: true },
};

export function EmailContent({ result, message, status, emails }: { result: string | null; message: string | null; status: GoogleStatus; emails: EmailRow[] }) {
  const test = useServerAction(sendTestEmailAction);
  const disconnect = useServerAction(disconnectGoogleAction);
  const notice = result === "error" ? { title: "Gmail connection failed", text: message ?? "Unknown error.", bad: true } : result ? RESULT[result] : null;

  return (
    <div className="space-y-6">
      {notice ? (
        <Alert variant={notice.bad ? "destructive" : "default"}>
          {notice.bad ? <CircleAlert /> : <CircleCheck />}
          <AlertTitle>{notice.title}</AlertTitle>
          <AlertDescription>{notice.text}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="size-5 text-primary" /> Gmail
            {status.canSend ? <Badge className="ms-1">Connected</Badge> : status.connected ? <Badge variant="destructive">Reconnect needed</Badge> : <Badge variant="secondary">Not connected</Badge>}
          </CardTitle>
          <CardDescription>Permission asked: <span className="font-medium text-foreground">send email on your behalf</span> (Gmail &quot;send&quot; scope). The app cannot read, search or delete your emails.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!status.configured ? (
            <Alert>
              <CircleAlert />
              <AlertTitle>Gmail is not set up on this server yet</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>The owner adds a Google OAuth client once (Google Cloud Console → Gmail API + OAuth client, type Web application), then sets <code className="font-mono text-xs">GOOGLE_CLIENT_ID</code> and <code className="font-mono text-xs">GOOGLE_CLIENT_SECRET</code> in the server&apos;s environment. Authorized redirect URI to register:</p>
                <div className="flex items-center gap-2">
                  <code className="rounded bg-muted px-2 py-1 font-mono text-xs break-all">{status.redirectUri}</code>
                  <CopyButton text={status.redirectUri} size="icon" variant="ghost" label="Copy the redirect URI" />
                </div>
                <p className="text-xs">Step-by-step guide: docs/GMAIL_SETUP.md.</p>
              </AlertDescription>
            </Alert>
          ) : null}

          {status.connected ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/30 p-3">
              {status.pictureUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Google profile picture URL
                <img src={status.pictureUrl} alt="" className="size-10 rounded-full" referrerPolicy="no-referrer" />
              ) : (
                <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Mail className="size-5" />
                </div>
              )}
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{status.displayName ?? status.email}</p>
                <p className="text-muted-foreground">{status.email}</p>
                {status.connectedAt ? (
                  <p className="text-xs text-muted-foreground">
                    Connected <DateTime value={status.connectedAt} format="date" />
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {status.canSend ? (
                  <Button variant="outline" disabled={test.pending} onClick={() => test.run()}>
                    <Mail /> {test.pending ? "Sending…" : "Send me a test email"}
                  </Button>
                ) : null}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" className="text-destructive" disabled={disconnect.pending}>
                      <Unplug /> Disconnect
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Disconnect Gmail?</AlertDialogTitle>
                      <AlertDialogDescription>The app stops sending from {status.email}, deletes its tokens and asks Google to revoke the access. Emails already sent stay in your Gmail.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => disconnect.run()}>Disconnect</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
              {status.lastError ? <p className="w-full text-xs text-destructive">{status.lastError}</p> : null}
            </div>
          ) : null}

          {status.configured && (!status.connected || !status.canSend) ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button>
                  <Mail /> {status.connected ? "Reconnect Gmail" : "Connect Gmail"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Connect your Gmail?</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-2 text-sm">
                      <p>Google will ask you to allow this app to <strong>send email on your behalf</strong>. It cannot read your inbox.</p>
                      <p>Emails are sent only when you click Send (or when an AI agent you explicitly allowed sends one — off by default).</p>
                      <p>You can disconnect here or remove access at myaccount.google.com/permissions at any time.</p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction asChild>
                    <a href="/api/integrations/google/connect?confirm=1">Continue to Google</a>
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}

          <ul className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
            <li className="flex gap-2 rounded-lg border p-2.5">
              <ShieldCheck className="size-4 shrink-0 text-emerald-600" /> Send only: no access to your inbox.
            </li>
            <li className="flex gap-2 rounded-lg border p-2.5">
              <Mail className="size-4 shrink-0 text-primary" /> Sent from your address, saved in your Gmail Sent folder.
            </li>
            <li className="flex gap-2 rounded-lg border p-2.5">
              <Bot className="size-4 shrink-0 text-primary" />
              <span>
                AI agents can send only if you allow it: <Link href="/settings/policies" className="underline">policy</Link> “Send email” on Automatic and a token with the Email permission.
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sent from the app</CardTitle>
          <CardDescription>Emails sent through the app (also in your Gmail Sent folder). Send one from a job (“Email my application”) or a person in People.</CardDescription>
        </CardHeader>
        <CardContent>
          {emails.length === 0 ? (
            <p className="text-sm text-muted-foreground">No email sent yet.</p>
          ) : (
            <ul className="divide-y">
              {emails.map((e) => (
                <li key={e.id} className="space-y-1 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{e.subject}</span>
                    {e.status === "FAILED" ? <Badge variant="destructive">Failed</Badge> : <Badge variant="secondary">Sent</Badge>}
                    {e.sentBy === "AGENT" ? <Badge variant="outline">by AI agent</Badge> : null}
                    {e.jobId ? (
                      <Link href={`/jobs/${e.jobId}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                        Job <ExternalLink className="size-3" />
                      </Link>
                    ) : null}
                    <span className="ms-auto text-xs text-muted-foreground">
                      <DateTime value={e.createdAt} format="datetime" />
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">To {e.to.join(", ")}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground" dir="auto">
                    {e.preview}
                  </p>
                  {e.attachments.length ? (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Paperclip className="size-3" /> {e.attachments.join(", ")}
                    </p>
                  ) : null}
                  {e.error ? <p className="text-xs text-destructive">{e.error}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
