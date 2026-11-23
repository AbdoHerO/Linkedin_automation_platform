"use client";

import { Bot, KeyRound, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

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

function snippets(endpoint: string, token: string) {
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

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-5 text-primary" /> Connect an agent
          </CardTitle>
          <CardDescription>MCP server (Streamable HTTP). The agent sends your token in the Authorization header.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Server URL</span>
            <code className="rounded bg-muted px-2 py-1 font-mono text-xs">{endpoint}</code>
            <CopyButton text={endpoint} size="icon" variant="ghost" label="Copy the URL" />
          </div>
          <Snippet title="Claude Code" text={placeholder.claudeCode} />
          <Snippet title="Cursor, VS Code, Claude Code (.mcp.json) and other clients with HTTP support" text={placeholder.json} />
          <Snippet title="Clients that only run local (stdio) servers, e.g. Claude Desktop config" text={placeholder.stdio} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-primary" /> Create a token
          </CardTitle>
          <CardDescription>The token is shown once. Give each agent its own token so you can revoke it alone.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <div className="space-y-2">
              <Label htmlFor="token-name">Name</Label>
              <Input id="token-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Claude on my laptop" />
            </div>
            <div className="space-y-2">
              <Label>Expires</Label>
              <Select value={expiry} onValueChange={setExpiry}>
                <SelectTrigger className="w-full">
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
            <legend className="mb-1 text-sm font-medium">Permissions</legend>
            {scopes.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-[button[data-state=checked]]:border-primary/50">
                <Checkbox checked={chosen.includes(s.id)} disabled={s.id === "read"} onCheckedChange={(v) => toggle(s.id, v === true)} className="mt-0.5" />
                <span className="text-sm">
                  <span className="font-medium">{s.label}</span>
                  {s.id === "publish" || s.id === "approve" || s.id === "email" ? (
                    <Badge variant="outline" className="ms-2 border-amber-300 text-amber-700 dark:text-amber-300">
                      sensitive
                    </Badge>
                  ) : null}
                  <span className="block text-muted-foreground">{s.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {risky ? (
            <Alert>
              <ShieldAlert />
              <AlertTitle>This agent can act in your name</AlertTitle>
              <AlertDescription>
                <ul className="list-disc ps-4">
                  {chosen.includes("approve") && chosen.includes("publish") ? <li>It can approve and publish LinkedIn posts without you clicking anything.</li> : null}
                  {chosen.includes("publish") && !chosen.includes("approve") ? <li>It can publish or schedule posts you approved.</li> : null}
                  {chosen.includes("approve") && !chosen.includes("publish") ? <li>It can approve posts in your name.</li> : null}
                  {chosen.includes("email") ? <li>It can send emails from your Gmail once the &quot;Send email&quot; policy is set to Automatic.</li> : null}
                </ul>
                Every call is recorded in the audit log; revoke the token at any time.
              </AlertDescription>
            </Alert>
          ) : null}
          <Button
            disabled={create.pending || !name.trim()}
            onClick={() => create.run({ name, scopes: chosen, expiresInDays: expiry === "never" ? null : Number(expiry) })}
          >
            <Plus /> Create token
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your tokens</CardTitle>
          <CardDescription>Revoking a token disconnects the agent immediately.</CardDescription>
        </CardHeader>
        <CardContent>
          {tokens.length === 0 ? (
            <p className="text-sm text-muted-foreground">No token yet.</p>
          ) : (
            <ul className="divide-y">
              {tokens.map((t) => (
                <li key={t.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm", t.state !== "active" && "opacity-60")}>
                  <span className="min-w-40 font-medium">{t.name}</span>
                  <code className="font-mono text-xs text-muted-foreground">{t.prefix}…</code>
                  <span className="flex flex-wrap gap-1">
                    {t.scopes.map((s) => (
                      <Badge key={s} variant={s === "publish" || s === "approve" || s === "email" ? "default" : "secondary"}>
                        {s}
                      </Badge>
                    ))}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t.lastUsedAt ? (
                      <>
                        Last used <DateTime value={t.lastUsedAt} format="datetime" />
                      </>
                    ) : (
                      "Never used"
                    )}
                    {" · "}
                    {t.state === "revoked" ? "Revoked" : t.state === "expired" ? "Expired" : t.expiresAt ? (
                      <>
                        Expires <DateTime value={t.expiresAt} format="date" />
                      </>
                    ) : (
                      "No expiry"
                    )}
                  </span>
                  {t.state === "active" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ms-auto text-destructive"
                      disabled={revoke.pending}
                      onClick={() => {
                        if (window.confirm(`Revoke "${t.name}"? Agents using it stop working immediately.`)) revoke.run({ id: t.id });
                      }}
                    >
                      <Trash2 /> Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>What an agent can do</CardTitle>
          <CardDescription>
            Tools by permission. LinkedIn does not allow apps to comment, message, invite or edit your profile: those tools return drafts. Job applications are sent by you on the employer&apos;s site.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {scopes.map((s) => (
            <div key={s.id}>
              <p className="mb-1 text-sm font-medium">
                {s.label} <span className="text-muted-foreground">({s.tools.length})</span>
              </p>
              <ul className="flex flex-wrap gap-1">
                {s.tools.map((t) => (
                  <li key={t.name} title={t.title}>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{t.name}</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={created !== null} onOpenChange={(open) => !open && setCreated(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Your new token</DialogTitle>
            <DialogDescription>Copy it now: it will not be shown again. Treat it like a password.</DialogDescription>
          </DialogHeader>
          {created ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1.5 font-mono text-xs">{created.token}</code>
                <CopyButton text={created.token} label="Copy token" />
              </div>
              <p className="text-xs text-muted-foreground">Permissions: {created.scopes.join(", ")}</p>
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
      <pre className="overflow-x-auto rounded-md bg-muted p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all">{text}</pre>
    </div>
  );
}
