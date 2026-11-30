"use client";

import { BriefcaseBusiness, CircleAlert, CircleCheck, ExternalLink, ImageIcon, KeyRound, Lock, Mail, Radar, ShieldCheck, Sparkles, Trash2, Users, UserRound } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { IconBadge, Pill, type Tone } from "@/components/app/kit";
import { LinkedInIcon } from "@/components/icons/linkedin-icon";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";
import type { CredentialScope, ProviderId } from "@/lib/config/providers";
import { cn } from "@/lib/utils";
import type { FieldOverview, ProviderOverview } from "@/services/credentials";

import { makePrivateAction, removeCredentialAction, saveCredentialsAction, testCredentialAction } from "./actions";

const ICONS: Record<ProviderId, { icon: typeof Sparkles; tone: Tone }> = {
  anthropic: { icon: Sparkles, tone: "violet" },
  linkedin: { icon: LinkedInIcon as unknown as typeof Sparkles, tone: "blue" },
  google: { icon: Mail, tone: "red" },
  openai: { icon: ImageIcon, tone: "teal" },
  jsearch: { icon: BriefcaseBusiness, tone: "green" },
  apify: { icon: Radar, tone: "orange" },
};

const SOURCE_LABEL = { personal: "your own key", workspace: "the key shared by your admin", env: "the server configuration" } as const;

export function KeysContent({ canManageWorkspace, providers }: { canManageWorkspace: boolean; providers: ProviderOverview[] }) {
  return (
    <div className="space-y-6">
      <Card className="gap-0">
        <CardContent className="flex flex-col gap-3 text-sm md:flex-row md:items-center">
          <IconBadge icon={ShieldCheck} tone="green" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">Everything is set up here, nothing in files.</p>
            <p className="text-muted-foreground">
              {canManageWorkspace ? (
                <>
                  <span className="font-semibold text-foreground">For everyone</span> keys are shared with every account of this app (you pay for their use).{" "}
                  <span className="font-semibold text-foreground">Just for me</span> keys are yours only and win over the shared ones.
                </>
              ) : (
                <>Add your own keys to use your own accounts and billing. Without them, the keys shared by your admin are used when there are some.</>
              )}{" "}
              Keys are stored encrypted, are never shown again (only their last 4 characters), and every change is written to the audit log.
            </p>
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {providers.map((p) => (
          <ProviderCard key={p.id} provider={p} canManageWorkspace={canManageWorkspace} />
        ))}
      </div>
    </div>
  );
}

function stored(field: FieldOverview, scope: CredentialScope) {
  return scope === "workspace" ? field.workspace : field.personal;
}

function ProviderCard({ provider: p, canManageWorkspace }: { provider: ProviderOverview; canManageWorkspace: boolean }) {
  const hasPersonal = p.fields.some((f) => f.personal);
  const [scope, setScope] = useState<CredentialScope>(canManageWorkspace && !hasPersonal ? "workspace" : "personal");
  const [values, setValues] = useState<Record<string, string>>({});
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const save = useServerAction(saveCredentialsAction, { onSuccess: () => setValues({}) });
  const test = useServerAction(testCredentialAction, { onSuccess: (r) => setTestResult(r) });
  const { icon, tone } = ICONS[p.id];
  const dirty = Object.values(values).some((v) => v.trim());

  return (
    <section id={p.id} aria-label={p.name} className="scroll-mt-24">
      <Card className="gap-0">
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <IconBadge icon={icon} tone={tone} />
            <div className="min-w-0 flex-1 basis-48">
              <h2 className="font-heading text-[1.05rem] leading-snug font-bold tracking-tight">{p.name}</h2>
              <p className="text-sm text-muted-foreground">{p.purpose}</p>
            </div>
            {p.ready ? (
              <Pill tone="green" icon={CircleCheck}>
                Ready
              </Pill>
            ) : p.optional ? (
              <Pill tone="slate">Optional</Pill>
            ) : (
              <Pill tone="red" icon={CircleAlert}>
                Not set up
              </Pill>
            )}
          </div>

          <p className={cn("rounded-xl px-3 py-2 text-xs", p.ready ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100" : "bg-muted/60 text-muted-foreground")}>
            {p.ready && p.source ? (
              <>
                In use for you: <span className="font-semibold">{SOURCE_LABEL[p.source]}</span>.
              </>
            ) : (
              <>Without it: {p.without}</>
            )}
            {p.paid ? " The provider bills the account that owns the key." : null}
          </p>

          {p.callbackUrl ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold">Redirect URL to register in the {p.id === "linkedin" ? "LinkedIn" : "Google"} app (same for everyone)</p>
              <div className="flex items-center gap-1 rounded-xl bg-muted/50 py-1 ps-3 pe-1 dark:bg-white/[0.04]">
                <code className="min-w-0 flex-1 truncate font-mono text-xs">{p.callbackUrl}</code>
                <CopyButton text={p.callbackUrl} size="icon" variant="ghost" label="Copy the redirect URL" />
              </div>
            </div>
          ) : null}

          {canManageWorkspace ? (
            <ToggleGroup
              type="single"
              value={scope}
              onValueChange={(v) => {
                if (v) {
                  setScope(v as CredentialScope);
                  setValues({});
                }
              }}
              className="rounded-full bg-muted/60 p-1"
              aria-label={`Who uses the ${p.name} key`}
            >
              <ToggleGroupItem value="workspace" className="h-8 rounded-full px-3.5 text-[0.8rem] font-semibold data-[state=on]:bg-card data-[state=on]:shadow-xs">
                <Users className="size-3.5" aria-hidden /> For everyone
              </ToggleGroupItem>
              <ToggleGroupItem value="personal" className="h-8 rounded-full px-3.5 text-[0.8rem] font-semibold data-[state=on]:bg-card data-[state=on]:shadow-xs">
                <UserRound className="size-3.5" aria-hidden /> Just for me
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}

          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!dirty) return;
              setTestResult(null);
              void save.run({ scope, values });
            }}
          >
            {p.fields.map((f) => {
              const current = stored(f, scope);
              const id = `${scope}-${f.name}`;
              return (
                <div key={f.name} className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <label htmlFor={id} className="text-sm font-semibold">
                      {f.label}
                    </label>
                    <FieldState field={f} scope={scope} canManageWorkspace={canManageWorkspace} />
                  </div>
                  <Input
                    id={id}
                    name={f.name}
                    type={f.secret ? "password" : "text"}
                    autoComplete="off"
                    spellCheck={false}
                    value={values[f.name] ?? ""}
                    onChange={(e) => setValues((prev) => ({ ...prev, [f.name]: e.target.value }))}
                    placeholder={current ? `Saved (${current.hint ?? "set"}) · type to replace` : f.placeholder}
                    className="font-mono text-sm"
                  />
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="submit" disabled={!dirty || save.pending}>
                <KeyRound /> {save.pending ? "Saving…" : scope === "workspace" ? "Save for everyone" : "Save for me"}
              </Button>
              {p.testable && p.ready ? (
                <Button type="button" variant="outline" disabled={test.pending} onClick={() => void test.run({ provider: p.id })}>
                  <ShieldCheck /> {test.pending ? "Checking…" : "Check the key"}
                </Button>
              ) : null}
              <a href={p.getKeyUrl} target="_blank" rel="noopener noreferrer" className="ms-auto inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                Get a key <ExternalLink className="size-3" aria-hidden />
              </a>
            </div>
            {testResult ? (
              <p role="status" className={cn("flex items-center gap-1.5 text-xs font-semibold", testResult.ok ? "text-emerald-700 dark:text-emerald-300" : "text-destructive")}>
                {testResult.ok ? <CircleCheck className="size-3.5" aria-hidden /> : <CircleAlert className="size-3.5" aria-hidden />} {testResult.message}
              </p>
            ) : null}
          </form>

          {canManageWorkspace && scope === "workspace" && p.fields.some((f) => f.workspace) ? <MakePrivate provider={p} onDone={() => setScope("personal")} /> : null}

          <details className="group rounded-xl bg-muted/40 px-3 py-2 text-xs dark:bg-white/[0.03]">
            <summary className="cursor-pointer font-semibold text-muted-foreground group-open:text-foreground">How to get it</summary>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted-foreground">
              {p.getKeySteps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </details>
        </CardContent>
      </Card>
    </section>
  );
}

/** Owner/admin: turn the provider's shared keys into my own keys, so the other accounts stop using them. */
function MakePrivate({ provider: p, onDone }: { provider: ProviderOverview; onDone: () => void }) {
  const run = useServerAction(makePrivateAction, { onSuccess: onDone });
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed px-3 py-2">
      <p className="min-w-0 flex-1 basis-56 text-xs text-muted-foreground">Every account can use the shared {p.name} key. Make it yours only to stop that.</p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline" size="sm" disabled={run.pending}>
            <Lock /> {run.pending ? "Moving…" : "Make it private (only me)"}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make the {p.name} key yours only?</AlertDialogTitle>
            <AlertDialogDescription>
              The key shared with everyone becomes your own key, and the shared copy is deleted. You keep using it as before. The other accounts stop using it right away: for them, {p.without.charAt(0).toLowerCase() + p.without.slice(1)} They can add their own key here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void run.run({ provider: p.id })}>Make it private</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FieldState({ field: f, scope, canManageWorkspace }: { field: FieldOverview; scope: CredentialScope; canManageWorkspace: boolean }) {
  const current = stored(f, scope);
  const remove = useServerAction(removeCredentialAction);
  const other = scope === "personal" ? f.workspace : null;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      {current ? (
        <>
          <Pill tone={scope === "workspace" ? "blue" : "violet"}>
            {scope === "workspace" ? "Shared" : "Yours"} {current.hint}
          </Pill>
          <span>
            updated <DateTime value={current.updatedAt} format="date" />
          </span>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-xs text-destructive" disabled={remove.pending} aria-label={`Remove ${f.label}`}>
                <Trash2 className="size-3.5" /> Remove
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove this {f.secret ? "key" : "setting"}?</AlertDialogTitle>
                <AlertDialogDescription>
                  {scope === "workspace"
                    ? "Accounts without their own key stop using it right away."
                    : f.workspace
                      ? "You will use the key shared by your admin instead."
                      : "Features that need it are turned off for you until you add another one."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void remove.run({ scope, name: f.name })}>Remove</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      ) : other ? (
        <span>{canManageWorkspace ? "Not set just for you · the shared one is used" : "Not set · the key shared by your admin is used"}</span>
      ) : f.env ? (
        <span>Not set here · the server configuration is used</span>
      ) : (
        <span>{f.required ? "Not set" : "Optional"}</span>
      )}
    </span>
  );
}
