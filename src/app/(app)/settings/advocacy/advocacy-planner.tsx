"use client";

import { Users } from "lucide-react";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { PendingButton } from "@/components/app/form-controls";
import { EmptyState } from "@/components/app/states";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { generateAdvocacyAction } from "../actions";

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

export function AdvocacyPlanner({ plans, aiConfigured }: { plans: PlanView[]; aiConfigured: boolean }) {
  const [form, setForm] = useState({ organizationName: "", teamSize: 10, goal: "", currentState: "", brandConstraints: "" });
  const generate = useServerAction(generateAdvocacyAction, { success: "Plan generated." });

  return (
    <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">New plan</CardTitle>
          <CardDescription>Advisory output only; nothing is posted for anyone.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Field>
            <FieldLabel>Organization</FieldLabel>
            <Input value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} />
          </Field>
          <Field>
            <FieldLabel>Team size</FieldLabel>
            <Input type="number" min={1} max={1000} value={form.teamSize} onChange={(e) => setForm({ ...form, teamSize: Number(e.target.value) })} />
          </Field>
          <Field>
            <FieldLabel>Goal</FieldLabel>
            <Input value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="reach / pipeline / recruiting / thought leadership" />
          </Field>
          <Field>
            <FieldLabel>Current state</FieldLabel>
            <Input value={form.currentState} onChange={(e) => setForm({ ...form, currentState: e.target.value })} placeholder="everyone silent / some active / inconsistent" />
          </Field>
          <Field>
            <FieldLabel>Brand or compliance constraints</FieldLabel>
            <Textarea value={form.brandConstraints} onChange={(e) => setForm({ ...form, brandConstraints: e.target.value })} />
          </Field>
        </CardContent>
        <CardFooter>
          <PendingButton pending={generate.pending} disabled={!aiConfigured || !form.organizationName || !form.goal || !form.currentState} onClick={() => generate.run(form)}>
            Generate plan
          </PendingButton>
        </CardFooter>
      </Card>

      <div className="space-y-4">
        {plans.length === 0 ? <EmptyState icon={Users} title="No advocacy plans yet" /> : null}
        {plans.map((p) => {
          const c = p.plan as PlanContent;
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle className="text-base">
                  {p.organizationName} · {p.teamSize} people
                </CardTitle>
                <CardDescription>
                  {p.goals} · <DateTime value={p.createdAt} format="date" />
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {c.summary ? <p>{c.summary}</p> : null}
                {c.launchPlan?.length ? (
                  <div>
                    <p className="font-medium">14-day launch</p>
                    {c.launchPlan.map((step) => (
                      <div key={step.days} className="mt-2">
                        <p>
                          <span className="font-medium">{step.days}</span> — {step.focus}
                        </p>
                        <ul className="list-disc ps-5 text-muted-foreground">
                          {step.actions.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
                {c.cadenceTargets?.length ? (
                  <div>
                    <p className="font-medium">Cadence (calibrated per person)</p>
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
                    <p className="font-medium">Governance</p>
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
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(["perPerson", "team", "business"] as const).map((k) => (
                      <div key={k}>
                        <p className="font-medium capitalize">{k === "perPerson" ? "Per person" : k}</p>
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
                    <p className="font-medium">Avoid</p>
                    <ul className="list-disc ps-5 text-muted-foreground">
                      {c.antiPatterns.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {c.caveats?.length ? (
                  <p className="text-xs text-muted-foreground">Caveats: {c.caveats.join(" · ")}</p>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
