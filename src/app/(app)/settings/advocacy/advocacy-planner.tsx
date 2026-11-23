"use client";

import { CalendarRange, Megaphone, Users } from "lucide-react";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { PendingButton } from "@/components/app/form-controls";
import { HeroCard, Pill } from "@/components/app/kit";
import { EmptyState } from "@/components/app/states";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { generateAdvocacyAction } from "../actions";
import { SettingsCard } from "../settings-card";

interface PlanView {
  id: string;
  organizationName: string;
  teamSize: number;
  goals: string;
  createdAt: string;
  plan: Record<string, unknown>;
}

interface PlanContent {
  summary?: string;
  launchPlan?: Array<{ days: string; focus: string; actions: string[] }>;
  operatingModel?: Record<string, string>;
  cadenceTargets?: Array<{ role: string; postsPerWeek: string; note: string }>;
  kpis?: { perPerson: string[]; team: string[]; business: string[] };
  governance?: { tiers: Array<{ tier: string; covers: string[]; reviewer: string; sla: string }>; reviewersNeverEdit: string[]; reviewersMustFlag: string[] };
  antiPatterns?: string[];
  caveats?: string[];
}

const field = "border-white/80 shadow-card dark:border-white/10";

export function AdvocacyPlanner({ plans, aiConfigured }: { plans: PlanView[]; aiConfigured: boolean }) {
  const [form, setForm] = useState({ organizationName: "", teamSize: 10, goal: "", currentState: "", brandConstraints: "" });
  const generate = useServerAction(generateAdvocacyAction, { success: "Plan generated." });

  return (
    <div className="space-y-6">
      <HeroCard>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-heading text-lg font-bold">New plan</h2>
            <p className="text-sm text-muted-foreground">14-day launch, cadence, KPIs and governance.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="adv-org">Organization</Label>
              <Input id="adv-org" className={field} value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adv-size">Team size</Label>
              <Input id="adv-size" className={field} type="number" min={1} max={1000} value={form.teamSize} onChange={(e) => setForm({ ...form, teamSize: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adv-goal">Goal</Label>
              <Input id="adv-goal" className={field} value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="reach / pipeline / recruiting" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adv-state">Current state</Label>
              <Input id="adv-state" className={field} value={form.currentState} onChange={(e) => setForm({ ...form, currentState: e.target.value })} placeholder="silent / some active / inconsistent" />
            </div>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="adv-constraints">Brand or compliance constraints</Label>
              <Textarea id="adv-constraints" rows={2} className={field} value={form.brandConstraints} onChange={(e) => setForm({ ...form, brandConstraints: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end">
            <PendingButton size="lg" pending={generate.pending} disabled={!aiConfigured || !form.organizationName || !form.goal || !form.currentState} onClick={() => generate.run(form)}>
              <Megaphone /> Generate plan
            </PendingButton>
          </div>
        </div>
      </HeroCard>

      {plans.length === 0 ? <EmptyState icon={Users} title="No advocacy plans yet" /> : null}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {plans.map((p) => {
          const c = p.plan as PlanContent;
          return (
            <SettingsCard
              key={p.id}
              icon={CalendarRange}
              tone="pink"
              title={`${p.organizationName} · ${p.teamSize} people`}
              hint={
                <>
                  {p.goals} · <DateTime value={p.createdAt} format="date" />
                </>
              }
            >
              <div className="space-y-4 text-sm">
                {c.summary ? <p>{c.summary}</p> : null}
                {c.launchPlan?.length ? (
                  <div className="space-y-2">
                    <p className="font-semibold">14-day launch</p>
                    <ol className="space-y-2">
                      {c.launchPlan.map((step) => (
                        <li key={step.days} className="rounded-2xl bg-muted/40 p-3 dark:bg-white/[0.03]">
                          <p className="flex flex-wrap items-center gap-2">
                            <Pill tone="pink">{step.days}</Pill> <span className="font-medium">{step.focus}</span>
                          </p>
                          <ul className="mt-1.5 list-disc ps-5 text-muted-foreground">
                            {step.actions.map((a) => (
                              <li key={a}>{a}</li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
                {c.cadenceTargets?.length ? (
                  <div>
                    <p className="font-semibold">Cadence (calibrated per person)</p>
                    <ul className="list-disc ps-5 text-muted-foreground">
                      {c.cadenceTargets.map((t) => (
                        <li key={t.role}>
                          {t.role}: {t.postsPerWeek} — {t.note}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {c.governance?.tiers?.length ? (
                  <div>
                    <p className="font-semibold">Governance</p>
                    <ul className="list-disc ps-5 text-muted-foreground">
                      {c.governance.tiers.map((t) => (
                        <li key={t.tier}>
                          {t.tier} ({t.sla}, {t.reviewer}): {t.covers.join("; ")}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {c.kpis ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(["perPerson", "team", "business"] as const).map((k) => (
                      <div key={k} className="rounded-2xl bg-muted/40 p-3 dark:bg-white/[0.03]">
                        <p className="font-semibold capitalize">{k === "perPerson" ? "Per person" : k}</p>
                        <ul className="list-disc ps-5 text-muted-foreground">
                          {c.kpis![k].map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
                {c.antiPatterns?.length ? (
                  <div>
                    <p className="font-semibold">Avoid</p>
                    <ul className="list-disc ps-5 text-muted-foreground">
                      {c.antiPatterns.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {c.caveats?.length ? <p className="text-xs text-muted-foreground">Caveats: {c.caveats.join(" · ")}</p> : null}
              </div>
            </SettingsCard>
          );
        })}
      </div>
    </div>
  );
}
