"use client";

import { BriefcaseBusiness, FileText, KeyRound, Link2, Mail, Share2, UserPlus, Users } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { HeroCard, InitialsAvatar, Pill } from "@/components/app/kit";
import { LinkedInIcon } from "@/components/icons/linkedin-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { SettingsCard } from "../settings-card";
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
      <HeroCard>
        <div className="flex gap-6">
          <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
              <UserPlus className="size-8" />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-heading text-lg font-bold">Invite someone</h2>
              <p className="text-sm text-muted-foreground">A one-time link, valid 7 days. Send it yourself: nothing is emailed.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_190px_auto] lg:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="invite-name">Name</Label>
                <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="border-white/80 shadow-card dark:border-white/10" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">Email</Label>
                <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} className="border-white/80 shadow-card dark:border-white/10" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Role</Label>
                <Select value={role} onValueChange={(v) => setRole(v as "MEMBER" | "ADMIN")}>
                  <SelectTrigger id="invite-role" className="w-full border-white/80 shadow-card dark:border-white/10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MEMBER">Member — uses the app for themselves</SelectItem>
                    <SelectItem value="ADMIN" disabled={!owner}>
                      Admin — can also invite and disable members{owner ? "" : " (owner only)"}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="lg" disabled={invite.pending || !name.trim() || !email.trim()} onClick={() => invite.run({ name, email, role })}>
                <Mail /> Create invitation link
              </Button>
            </div>
            {link ? (
              <div className="space-y-2 rounded-2xl bg-card p-3 shadow-card ring-1 ring-primary/30">
                <p className="text-sm font-semibold">Invitation link for {link.email} (shown once)</p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-xl bg-muted px-3 py-2 font-mono text-xs">{link.url}</code>
                  <CopyButton text={link.url} label="Copy link" />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </HeroCard>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <SettingsCard icon={Users} tone="blue" title={`People with an account (${users.length})`} hint="Disabling signs the person out and stops their agent tokens; their data is kept.">
          <ul className="space-y-2">
            {users.map((u) => {
              const self = u.id === me.id;
              const canDisable = !self && u.role !== "OWNER" && (owner || u.role === "MEMBER");
              return (
                <li key={u.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-muted/40 p-3 dark:bg-white/[0.03]", u.disabled && "opacity-70")}>
                  <InitialsAvatar name={u.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {u.name} {self ? <span className="text-xs font-normal text-muted-foreground">(you)</span> : null}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  {owner && u.role !== "OWNER" ? (
                    <Select value={u.role} onValueChange={(v) => changeRole.run({ id: u.id, role: v as "ADMIN" | "MEMBER" })} disabled={changeRole.pending}>
                      <SelectTrigger size="sm" className="w-28" aria-label={`Role of ${u.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MEMBER">Member</SelectItem>
                        <SelectItem value="ADMIN">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Pill tone={u.role === "OWNER" ? "violet" : "slate"}>{ROLE_LABEL[u.role] ?? u.role}</Pill>
                  )}
                  <div className="flex w-full flex-wrap items-center gap-1.5 ps-[3.25rem]">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", u.linkedin ? "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" : "bg-slate-100 text-slate-500 dark:bg-slate-500/15 dark:text-slate-400")}>
                      <LinkedInIcon className="size-3" /> {u.linkedin ?? "not connected"}
                    </span>
                    <Pill icon={FileText}>{u.posts} posts</Pill>
                    <Pill icon={BriefcaseBusiness}>{u.jobs} jobs</Pill>
                    <Pill icon={KeyRound}>{u.activeTokens} agent tokens</Pill>
                    <span className="ms-auto flex items-center gap-2">
                      {u.disabled ? (
                        <Pill tone="red">Disabled</Pill>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {u.lastLoginAt ? (
                            <>
                              Last sign-in <DateTime value={u.lastLoginAt} format="date" />
                            </>
                          ) : (
                            "Never signed in"
                          )}
                        </span>
                      )}
                      {canDisable ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className={cn(!u.disabled && "text-destructive")}
                          disabled={disable.pending}
                          onClick={() => {
                            if (u.disabled || window.confirm(`Disable ${u.name}? They are signed out and their agent tokens stop working. Their data is kept.`)) disable.run({ id: u.id, disabled: !u.disabled });
                          }}
                        >
                          {u.disabled ? "Enable" : "Disable"}
                        </Button>
                      ) : null}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </SettingsCard>

        <div className="space-y-6">
          {invites.length ? (
            <SettingsCard icon={Mail} tone="orange" title="Pending invitations">
              <ul className="space-y-2">
                {invites.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-muted/40 p-3 text-sm dark:bg-white/[0.03]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{i.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{i.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {ROLE_LABEL[i.role]} · by {i.invitedBy} · expires <DateTime value={i.expiresAt} format="date" />
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" className="text-destructive" disabled={revoke.pending} onClick={() => revoke.run({ id: i.id })}>
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            </SettingsCard>
          ) : null}

          <SettingsCard icon={Share2} tone="teal" title="Shared setup">
            <div className="space-y-3 text-sm">
              <div className="space-y-1.5">
                <p className="flex gap-2">
                  <Link2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span>Everyone uses one LinkedIn developer app, so the callback URL is the same for all users (already registered).</span>
                </p>
                <div className="flex items-center gap-1 ps-6">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-muted px-2 py-1 font-mono text-xs">{callbackUrl}</code>
                  <CopyButton text={callbackUrl} size="icon" variant="ghost" label="Copy the callback URL" />
                </div>
              </div>
              <p className="flex gap-2 text-muted-foreground">
                <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>The server&apos;s AI keys are shared and paid by you; each person has a monthly AI budget in their own Settings.</span>
              </p>
            </div>
          </SettingsCard>
        </div>
      </div>
    </div>
  );
}
