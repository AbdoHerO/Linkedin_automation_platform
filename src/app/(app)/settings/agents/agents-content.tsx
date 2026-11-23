"use client";

import { Bot, KeyRound, Plus, ShieldAlert, Trash2, Wrench } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { HeroCard, IconBadge, Pill } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { SettingsCard } from "../settings-card";
import { createTokenAction, revokeTokenAction } from "./actions";

type Scope = "read" | "write" | "approve" | "publish" | "email";

interface TokenRow {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  state: "active" | "revoked" | "expired";
}

interface ScopeRow {
  id: Scope;
  label: string;
  description: string;
  tools: { name: string; title: string }[];
}

const EXPIRY = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "never", label: "Never" },
];

const SENSITIVE = new Set<string>(["publish", "approve", "email"]);

type SnippetKey = "claudeCode" | "json" | "stdio";
const SNIPPET_TABS: Array<{ key: SnippetKey; label: string; title: string }> = [
  { key: "claudeCode", label: "Claude Code", title: "Claude Code" },
  { key: "json", label: "JSON config", title: "Cursor, VS Code, Claude Code (.mcp.json) and other clients with HTTP support" },
  { key: "stdio", label: "Local (stdio)", title: "Clients that only run local (stdio) servers, e.g. Claude Desktop config" },
];

function snippets(endpoint: string, token: string): Record<SnippetKey, string> {
  return {
    claudeCode: `claude mcp add --transport http linkedin-assistant ${endpoint} --header "Authorization: Bearer ${token}"`,
    json: JSON.stringify({ mcpServers: { "linkedin-assistant": { type: "http", url: endpoint, headers: { Authorization: `Bearer ${token}` } } } }, null, 2),
    stdio: `npx -y mcp-remote ${endpoint} --header "Authorization: Bearer ${token}"`,
  };
}

export function AgentsContent({ endpoint, tokens, scopes }: { endpoint: string; tokens: TokenRow[]; scopes: ScopeRow[] }) {
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<Scope[]>(["read", "write"]);
  const [expiry, setExpiry] = useState("90");
  const [created, setCreated] = useState<{ token: string; scopes: string[] } | null>(null);
  const [snippet, setSnippet] = useState<SnippetKey>("claudeCode");

  const create = useServerAction(createTokenAction, {
    onSuccess: (r) => {
      setCreated({ token: r.token, scopes: r.scopes });
      setName("");
    },
  });
  const revoke = useServerAction(revokeTokenAction);
  const toggle = (s: Scope, on: boolean) => setChosen((cur) => (on ? [...new Set([...cur, s])] : cur.filter((x) => x !== s || x === "read")));
  const risky = chosen.includes("publish") || chosen.includes("approve") || chosen.includes("email");
  const placeholder = snippets(endpoint, "<your token>");
  const tab = SNIPPET_TABS.find((t) => t.key === snippet)!;

  return (
    <div className="space-y-6">
      <HeroCard>
        <div className="flex gap-6">
          <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
              <Bot className="size-8" />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-heading text-lg font-bold">Connect an agent</h2>
              <p className="text-sm text-muted-foreground">MCP server (Streamable HTTP). The agent sends your token in the Authorization header.</p>
            </div>
            <div className="flex min-w-0 items-center gap-2 rounded-2xl bg-card p-1.5 ps-4 shadow-card ring-1 ring-white/80 dark:ring-white/10">
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">Server URL</span>
              <code className="min-w-0 flex-1 truncate font-mono text-sm">{endpoint}</code>
              <CopyButton text={endpoint} size="icon" variant="ghost" label="Copy the URL" />
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Client">
                {SNIPPET_TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={snippet === t.key}
                    onClick={() => setSnippet(t.key)}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                      snippet === t.key ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "bg-card/90 text-muted-foreground shadow-xs hover:text-foreground dark:bg-white/10",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
                <span className="ms-auto">
                  <CopyButton text={placeholder[snippet]} size="icon" variant="ghost" label={`Copy: ${tab.title}`} />
                </span>
              </div>
              <pre className="overflow-x-auto rounded-2xl bg-card/90 p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap shadow-xs ring-1 ring-white/80 dark:bg-black/20 dark:ring-white/10" title={tab.title}>
                {placeholder[snippet]}
              </pre>
            </div>
          </div>
        </div>
      </HeroCard>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <SettingsCard
          icon={KeyRound}
          tone="violet"
          title="Create a token"
          hint="Shown once. One token per agent, so you can revoke it alone."
          footer={
            <Button disabled={create.pending || !name.trim()} onClick={() => create.run({ name, scopes: chosen, expiresInDays: expiry === "never" ? null : Number(expiry) })}>
              <Plus /> Create token
            </Button>
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_170px]">
            <div className="space-y-1.5">
              <Label htmlFor="token-name">Name</Label>
              <Input id="token-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Claude on my laptop" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="token-expiry">Expires</Label>
              <Select value={expiry} onValueChange={setExpiry}>
                <SelectTrigger id="token-expiry" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPIRY.map((e) => (
                    <SelectItem key={e.value} value={e.value}>
                      {e.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Permissions</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {scopes.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-start gap-3 rounded-2xl bg-muted/40 p-3 ring-1 ring-transparent transition hover:bg-muted/70 has-[button[data-state=checked]]:bg-primary/5 has-[button[data-state=checked]]:ring-primary/30 dark:bg-white/[0.03]"
                >
                  <Checkbox checked={chosen.includes(s.id)} disabled={s.id === "read"} onCheckedChange={(v) => toggle(s.id, v === true)} className="mt-0.5" />
                  <span className="min-w-0 text-sm">
                    <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                      {s.label}
                      {SENSITIVE.has(s.id) ? <Pill tone="amber">sensitive</Pill> : null}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground" title={s.description}>
                      {s.description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {risky ? (
            <div className="flex gap-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/20">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
              <div className="space-y-1">
                <p className="font-semibold">This agent can act in your name</p>
                <ul className="list-disc space-y-0.5 ps-4 text-xs">
                  {chosen.includes("approve") && chosen.includes("publish") ? <li>It can approve and publish LinkedIn posts without you clicking anything.</li> : null}
                  {chosen.includes("publish") && !chosen.includes("approve") ? <li>It can publish or schedule posts you approved.</li> : null}
                  {chosen.includes("approve") && !chosen.includes("publish") ? <li>It can approve posts in your name.</li> : null}
                  {chosen.includes("email") ? <li>It can send emails from your Gmail once the &quot;Send email&quot; policy is set to Automatic.</li> : null}
                  <li>Every call is recorded in the audit log; revoke the token at any time.</li>
                </ul>
              </div>
            </div>
          ) : null}
        </SettingsCard>

        <SettingsCard icon={KeyRound} tone="blue" title={`Your tokens (${tokens.length})`} hint="Revoking a token disconnects the agent immediately.">
          {tokens.length === 0 ? (
            <p className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">No token yet.</p>
          ) : (
            <ul className="space-y-2">
              {tokens.map((t) => (
                <li key={t.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-muted/40 p-3 dark:bg-white/[0.03]", t.state !== "active" && "opacity-70")}>
                  <IconBadge icon={Bot} tone={t.state === "active" ? "violet" : "slate"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <code className="font-mono">{t.prefix}…</code> ·{" "}
                      {t.lastUsedAt ? (
                        <>
                          last used <DateTime value={t.lastUsedAt} format="datetime" />
                        </>
                      ) : (
                        "never used"
                      )}
                      {t.state === "active" ? (
                        <>
                          {" · "}
                          {t.expiresAt ? (
                            <>
                              expires <DateTime value={t.expiresAt} format="date" />
                            </>
                          ) : (
                            "no expiry"
                          )}
                        </>
                      ) : null}
                    </p>
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {t.scopes.map((s) => (
                        <Pill key={s} tone={SENSITIVE.has(s) ? "amber" : "slate"}>
                          {s}
                        </Pill>
                      ))}
                    </span>
                  </div>
                  {t.state === "active" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      disabled={revoke.pending}
                      onClick={() => {
                        if (window.confirm(`Revoke "${t.name}"? Agents using it stop working immediately.`)) revoke.run({ id: t.id });
                      }}
                    >
                      <Trash2 /> Revoke
                    </Button>
                  ) : (
                    <Pill tone={t.state === "revoked" ? "red" : "slate"}>{t.state === "revoked" ? "Revoked" : "Expired"}</Pill>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SettingsCard>
      </div>

      <SettingsCard icon={Wrench} tone="teal" title="What an agent can do" hint="LinkedIn does not let apps comment, message, invite or edit your profile: those tools return drafts.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {scopes.map((s) => (
            <div key={s.id} className="space-y-2 rounded-2xl bg-muted/40 p-3 dark:bg-white/[0.03]">
              <p className="flex items-center gap-2 text-sm font-semibold">
                {s.label}
                <Pill tone={SENSITIVE.has(s.id) ? "amber" : "slate"}>{s.tools.length}</Pill>
              </p>
              <ul className="flex flex-wrap gap-1">
                {s.tools.map((t) => (
                  <li key={t.name} title={t.title}>
                    <code className="rounded-md bg-card px-1.5 py-0.5 font-mono text-[11px] ring-1 ring-black/[0.05] dark:ring-white/10">{t.name}</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </SettingsCard>

      <Dialog open={created !== null} onOpenChange={(open) => !open && setCreated(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Your new token</DialogTitle>
            <DialogDescription>Copy it now: it will not be shown again. Treat it like a password.</DialogDescription>
          </DialogHeader>
          {created ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-xl bg-muted px-3 py-2 font-mono text-xs">{created.token}</code>
                <CopyButton text={created.token} label="Copy token" />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-xs text-muted-foreground">Permissions:</span>
                {created.scopes.map((s) => (
                  <Pill key={s} tone={SENSITIVE.has(s) ? "amber" : "slate"}>
                    {s}
                  </Pill>
                ))}
              </div>
              <Snippet title="Claude Code" text={snippets(endpoint, created.token).claudeCode} />
              <Snippet title="JSON config" text={snippets(endpoint, created.token).json} />
            </div>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setCreated(null)}>I saved it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Snippet({ title, text }: { title: string; text: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
        <CopyButton text={text} size="icon" variant="ghost" label={`Copy: ${title}`} />
      </div>
      <pre className="overflow-x-auto rounded-xl bg-muted p-2.5 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">{text}</pre>
    </div>
  );
}
