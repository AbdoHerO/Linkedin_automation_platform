"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useServerAction } from "@/hooks/use-server-action";

import { changePasswordAction, updateSettingsAction } from "./actions";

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
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
        <CardDescription>Language and time zone for your posts, and a monthly limit on AI spending.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel>Timezone</FieldLabel>
          <Select value={s.timezone} onValueChange={(v) => set("timezone", v)}>
            <SelectTrigger className="w-full">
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
          <FieldDescription>Plans and schedules use this timezone (your audience&apos;s timezone if different).</FieldDescription>
        </Field>
        <Field>
          <FieldLabel>Default content language</FieldLabel>
          <LanguageSelect value={s.defaultLanguage} onValueChange={(v) => set("defaultLanguage", v)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="tone">Default tone</FieldLabel>
          <Input id="tone" value={s.defaultTone} onChange={(e) => set("defaultTone", e.target.value)} placeholder="e.g. Direct" />
        </Field>
        <Field>
          <FieldLabel htmlFor="handle">Your LinkedIn handle (shown on images)</FieldLabel>
          <Input id="handle" value={s.linkedinHandle} onChange={(e) => set("linkedinHandle", e.target.value)} placeholder="@yourname" />
        </Field>

        <Field>
          <FieldLabel htmlFor="budget">Monthly AI budget (USD)</FieldLabel>
          <Input
            id="budget"
            type="number"
            min={0}
            step="1"
            value={s.monthlyAiBudgetUsd ?? ""}
            onChange={(e) => set("monthlyAiBudgetUsd", e.target.value === "" ? null : Number(e.target.value))}
            placeholder="No limit"
          />
          <FieldDescription>AI calls stop when the estimated monthly cost reaches this amount.</FieldDescription>
        </Field>
        <Collapsible className="sm:col-span-2">
          <CollapsibleTrigger className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronDown className="size-4" /> Advanced (technical)
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel>Claude model</FieldLabel>
            <Select value={s.aiModel || "env"} onValueChange={(v) => set("aiModel", v === "env" ? "" : v)}>
              <SelectTrigger className="w-full">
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
            <FieldDescription>Default is Claude Opus 5.5. Cheaper models are your decision; quality may differ.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Default effort</FieldLabel>
            <Select value={s.aiEffort} onValueChange={(v) => set("aiEffort", v)}>
              <SelectTrigger className="w-full">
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
          </Field>
          <Field>
            <FieldLabel htmlFor="maxpub">Max publications per day</FieldLabel>
            <Input id="maxpub" type="number" min={1} max={20} value={s.maxPublishesPerDay} onChange={(e) => set("maxPublishesPerDay", Number(e.target.value))} />
          </Field>
          <Field>
            <FieldLabel>Publishing API</FieldLabel>
            <Select value={s.linkedinPublishApi} onValueChange={(v) => set("linkedinPublishApi", v as "POSTS" | "UGC")}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POSTS">Posts API (/rest/posts) — recommended</SelectItem>
                <SelectItem value="UGC">Legacy ugcPosts API (text only)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <label className="flex items-start gap-3 text-sm">
            <Switch checked={s.ugcFallbackOnDenied} onCheckedChange={(v) => set("ugcFallbackOnDenied", v)} />
            <span>
              If the Posts API denies a text post (403), retry once through the ugcPosts API documented for Share on LinkedIn.
              <span className="block text-xs text-muted-foreground">A 403 means nothing was created, so this cannot double-post.</span>
            </span>
          </label>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
      <CardFooter>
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
      </CardFooter>
    </Card>
  );
}

export function PasswordForm() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const change = useServerAction(changePasswordAction, { onSuccess: () => setForm({ current: "", next: "", confirm: "" }) });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Change password</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input type="password" autoComplete="current-password" placeholder="Current password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
        <Input type="password" autoComplete="new-password" placeholder="New password (12+ characters)" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        <Input type="password" autoComplete="new-password" placeholder="Confirm new password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
      </CardContent>
      <CardFooter>
        <PendingButton variant="outline" pending={change.pending} disabled={!form.current || !form.next} onClick={() => change.run(form)}>
          Update password
        </PendingButton>
      </CardFooter>
    </Card>
  );
}
