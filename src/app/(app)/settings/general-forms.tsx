"use client";

import { ChevronDown, KeyRound, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useServerAction } from "@/hooks/use-server-action";

import { changePasswordAction, updateSettingsAction } from "./actions";
import { SettingsCard } from "./settings-card";

interface SettingsView {
  timezone: string;
  defaultLanguage: string;
  defaultTone: string;
  linkedinHandle: string;
  aiModel: string;
  aiEffort: string;
  monthlyAiBudgetUsd: number | null;
  maxPublishesPerDay: number;
  linkedinPublishApi: "POSTS" | "UGC";
  ugcFallbackOnDenied: boolean;
}

const TIMEZONES = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC", "Africa/Casablanca", "Europe/Paris", "America/New_York"];

export function GeneralSettingsForm({ initial, envModel, models }: { initial: SettingsView; envModel: string; models: Array<{ id: string; label: string; price: string }> }) {
  const [s, setS] = useState(initial);
  const save = useServerAction(updateSettingsAction);
  const set = <K extends keyof SettingsView>(k: K, v: SettingsView[K]) => setS((prev) => ({ ...prev, [k]: v }));

  return (
    <SettingsCard
      icon={SlidersHorizontal}
      tone="blue"
      title="Preferences"
      hint="Plans and schedules use your time zone."
      footer={
        <PendingButton
          pending={save.pending}
          onClick={() =>
            save.run({
              ...s,
              defaultTone: s.defaultTone || null,
              linkedinHandle: s.linkedinHandle || null,
              aiModel: s.aiModel || null,
            })
          }
        >
          Save preferences
        </PendingButton>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="timezone">Timezone</Label>
          <Select value={s.timezone} onValueChange={(v) => set("timezone", v)}>
            <SelectTrigger id="timezone" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {TIMEZONES.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="default-language">Default content language</Label>
          <LanguageSelect id="default-language" value={s.defaultLanguage} onValueChange={(v) => set("defaultLanguage", v)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tone">Default tone</Label>
          <Input id="tone" value={s.defaultTone} onChange={(e) => set("defaultTone", e.target.value)} placeholder="e.g. Direct" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="handle">Your LinkedIn handle (shown on images)</Label>
          <Input id="handle" value={s.linkedinHandle} onChange={(e) => set("linkedinHandle", e.target.value)} placeholder="@yourname" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="budget">Monthly AI budget (USD)</Label>
          <Input
            id="budget"
            type="number"
            min={0}
            step="1"
            value={s.monthlyAiBudgetUsd ?? ""}
            onChange={(e) => set("monthlyAiBudgetUsd", e.target.value === "" ? null : Number(e.target.value))}
            placeholder="No limit"
            title="AI calls stop when the estimated monthly cost reaches this amount."
          />
        </div>
      </div>

      <Collapsible className="rounded-2xl bg-muted/50 dark:bg-white/[0.03]">
        <CollapsibleTrigger className="group flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ChevronDown className="size-4 transition group-data-[state=open]:rotate-180" aria-hidden /> Advanced (technical)
        </CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-1 gap-4 px-4 pb-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ai-model">Claude model</Label>
            <Select value={s.aiModel || "env"} onValueChange={(v) => set("aiModel", v === "env" ? "" : v)}>
              <SelectTrigger id="ai-model" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="env">Use ANTHROPIC_MODEL ({envModel})</SelectItem>
                {models.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.label} — {m.price}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ai-effort">Default effort</Label>
            <Select value={s.aiEffort} onValueChange={(v) => set("aiEffort", v)}>
              <SelectTrigger id="ai-effort" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["low", "medium", "high", "xhigh", "max"].map((e) => (
                  <SelectItem key={e} value={e}>
                    {e}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="maxpub">Max publications per day</Label>
            <Input id="maxpub" type="number" min={1} max={20} value={s.maxPublishesPerDay} onChange={(e) => set("maxPublishesPerDay", Number(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="publish-api">Publishing API</Label>
            <Select value={s.linkedinPublishApi} onValueChange={(v) => set("linkedinPublishApi", v as "POSTS" | "UGC")}>
              <SelectTrigger id="publish-api" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POSTS">Posts API (/rest/posts) — recommended</SelectItem>
                <SelectItem value="UGC">Legacy ugcPosts API (text only)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-start gap-3 text-sm sm:col-span-2">
            <Switch checked={s.ugcFallbackOnDenied} onCheckedChange={(v) => set("ugcFallbackOnDenied", v)} />
            <span>
              Retry a denied text post (403) once through the ugcPosts API.
              <span className="block text-xs text-muted-foreground">A 403 means nothing was created, so this cannot double-post.</span>
            </span>
          </label>
        </CollapsibleContent>
      </Collapsible>
    </SettingsCard>
  );
}

export function PasswordForm() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const change = useServerAction(changePasswordAction, { onSuccess: () => setForm({ current: "", next: "", confirm: "" }) });
  return (
    <SettingsCard
      icon={KeyRound}
      tone="violet"
      title="Change password"
      footer={
        <PendingButton variant="soft" pending={change.pending} disabled={!form.current || !form.next} onClick={() => change.run(form)}>
          Update password
        </PendingButton>
      }
    >
      <div className="space-y-3">
        <Input type="password" autoComplete="current-password" aria-label="Current password" placeholder="Current password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        <Input type="password" autoComplete="new-password" aria-label="New password" placeholder="New password (12+ characters)" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        <Input type="password" autoComplete="new-password" aria-label="Confirm new password" placeholder="Confirm new password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
      </div>
    </SettingsCard>
  );
}
