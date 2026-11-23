"use client";

import { Info, Mail, UserPlus } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { inviteUserAction, revokeInviteAction, setUserDisabledAction, setUserRoleAction } from "./actions";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  lastLoginAt: string | null;
  disabled: boolean;
  linkedin: string | null;
  posts: number;
  jobs: number;
  activeTokens: number;
}

interface InviteRow {
  id: string;
  name: string;
  email: string;
  role: string;
  expiresAt: string;
  invitedBy: string;
}

const ROLE_LABEL: Record<string, string> = { OWNER: "Owner", ADMIN: "Admin", MEMBER: "Member" };

export function UsersContent({ me, users, invites, callbackUrl }: { me: { id: string; role: string }; users: UserRow[]; invites: InviteRow[]; callbackUrl: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"MEMBER" | "ADMIN">("MEMBER");
  const [link, setLink] = useState<{ url: string; email: string } | null>(null);
  const owner = me.role === "OWNER";

  const invite = useServerAction(inviteUserAction, {
    onSuccess: (r) => {
      setLink({ url: r.link, email });
      setName("");
      setEmail("");
    },
  });
  const revoke = useServerAction(revokeInviteAction);
  const disable = useServerAction(setUserDisabledAction);
  const changeRole = useServerAction(setUserRoleAction);

  return (
    <div className="space-y-6">
      <Alert>
        <Info />
        <AlertTitle>How sharing works</AlertTitle>
        <AlertDescription className="space-y-1">
          <p>Each person signs in with their own email and password, connects their own LinkedIn profile (Settings → LinkedIn connection), uploads their own CV and sets their own voice. A LinkedIn account can be connected to only one user.</p>
          <p>
            Everyone uses the same LinkedIn developer app, so the callback URL is the same for all users: <code className="font-mono text-xs">{callbackUrl}</code> (already registered; nothing to add per person).
          </p>
          <p>The server&apos;s AI keys (Claude, OpenAI images, JSearch) are shared and paid by you: each person has a monthly AI budget in their own Settings → General.</p>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-primary" /> Invite someone
          </CardTitle>
          <CardDescription>You get a one-time link valid for 7 days. Send it to the person yourself (nothing is emailed).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_160px]">
            <div className="space-y-2">
              <Label htmlFor="invite-name">Name</Label>
              <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email</Label>
              <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={role} onValueChange={(v) => setRole(v as "MEMBER" | "ADMIN")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMBER">Member</SelectItem>
                  <SelectItem value="ADMIN" disabled={!owner}>
                    Admin{owner ? "" : " (owner only)"}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Members use the app for themselves. Admins can also invite and disable members.</p>
          <Button disabled={invite.pending || !name.trim() || !email.trim()} onClick={() => invite.run({ name, email, role })}>
            <Mail /> Create invitation link
          </Button>
          {link ? (
            <div className="space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
              <p className="font-medium">Invitation link for {link.email} (shown once):</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1.5 font-mono text-xs">{link.url}</code>
                <CopyButton text={link.url} label="Copy link" />
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {invites.length ? (
        <Card>
          <CardHeader>
            <CardTitle>Pending invitations</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
                  <span className="font-medium">{i.name}</span>
                  <span className="text-muted-foreground">{i.email}</span>
                  <Badge variant="secondary">{ROLE_LABEL[i.role]}</Badge>
                  <span className="text-xs text-muted-foreground">
                    by {i.invitedBy} · expires <DateTime value={i.expiresAt} format="date" />
                  </span>
                  <Button variant="ghost" size="sm" className="ms-auto text-destructive" disabled={revoke.pending} onClick={() => revoke.run({ id: i.id })}>
                    Revoke
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>People with an account ({users.length})</CardTitle>
          <CardDescription>Disabling an account signs it out and stops its AI agent tokens; its data is kept and it can be enabled again.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {users.map((u) => {
              const self = u.id === me.id;
              const canDisable = !self && u.role !== "OWNER" && (owner || u.role === "MEMBER");
              return (
                <li key={u.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm", u.disabled && "opacity-60")}>
                  <span className="min-w-48">
                    <span className="block font-medium">
                      {u.name} {self ? <span className="text-xs text-muted-foreground">(you)</span> : null}
                    </span>
                    <span className="block text-xs text-muted-foreground">{u.email}</span>
                  </span>
                  {owner && u.role !== "OWNER" ? (
                    <Select value={u.role} onValueChange={(v) => changeRole.run({ id: u.id, role: v as "ADMIN" | "MEMBER" })} disabled={changeRole.pending}>
                      <SelectTrigger className="h-8 w-28" aria-label={`Role of ${u.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MEMBER">Member</SelectItem>
                        <SelectItem value="ADMIN">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant={u.role === "OWNER" ? "default" : "secondary"}>{ROLE_LABEL[u.role] ?? u.role}</Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    LinkedIn: {u.linkedin ?? "not connected"} · {u.posts} posts · {u.jobs} jobs · {u.activeTokens} agent tokens
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {u.disabled ? "Disabled" : u.lastLoginAt ? (
                      <>
                        Last sign-in <DateTime value={u.lastLoginAt} format="date" />
                      </>
                    ) : (
                      "Never signed in"
                    )}
                  </span>
                  {canDisable ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn("ms-auto", !u.disabled && "text-destructive")}
                      disabled={disable.pending}
                      onClick={() => {
                        if (u.disabled || window.confirm(`Disable ${u.name}? They are signed out and their agent tokens stop working. Their data is kept.`)) disable.run({ id: u.id, disabled: !u.disabled });
                      }}
                    >
                      {u.disabled ? "Enable" : "Disable"}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
