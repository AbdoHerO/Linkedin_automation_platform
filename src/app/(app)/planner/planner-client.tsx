"use client";

import { Archive, CalendarRange, Lightbulb, PenLine, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { EmptyState } from "@/components/app/states";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { archivePlanAction, deleteSlotAction, draftSlotAction, generateIdeasAction, generatePlanAction, updateIdeaStatusAction } from "./actions";

export interface PlanViewData {
  id: string;
  title: string;
  period: string;
  status: string;
  timezone: string;
  timingSource: string | null;
  summary: string;
  warnings: string[];
  targets: { reach: Array<{ name: string; why: string }>; peers: Array<{ name: string; why: string }>; buyers: Array<{ name: string; why: string }> };
  items: Array<{
    id: string;
    when: string;
    scheduledFor: string;
    slotType: string;
    theme: string | null;
    angle: string;
    hook: string;
    hookFormulaId: number | null;
    category: string | null;
    format: string;
    ctaSuggestion: string | null;
    targetAudience: string | null;
    status: string;
    timeSource: string | null;
    post: { id: string; title: string; status: string } | null;
  }>;
}

export function PlanForm({ aiConfigured, defaults }: { aiConfigured: boolean; defaults: { startDate: string; whatISell: string; themes: string; language: string; timezone: string } }) {
  const router = useRouter();
  const [f, setF] = useState({
    period: "WEEK" as "WEEK" | "MONTH",
    startDate: defaults.startDate,
    postsPerWeek: 4,
    whatISell: defaults.whatISell,
    themes: defaults.themes,
    whatHappened: "",
    peopleToEngage: "",
    language: defaults.language,
    preferredTime: "",
  });
  const generate = useServerAction(generatePlanAction, {
    success: (r) => `Plan created with ${r.slots} slots.`,
    onSuccess: (r) => router.push(`/planner?plan=${r.planId}`),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarRange className="size-5 text-[#0A66C2]" /> Plan the week (or month)
        </CardTitle>
        <CardDescription>Four posts a week beats seven. Mix Proof, Opinion, Teach, Story and Offer — never two of the same type back to back.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>Period</FieldLabel>
          <Select value={f.period} onValueChange={(v) => setF({ ...f, period: v as "WEEK" | "MONTH" })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="WEEK">Week (7 days)</SelectItem>
              <SelectItem value="MONTH">Month (4 weeks)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="start">Start date ({defaults.timezone})</FieldLabel>
          <Input id="start" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </Field>
        <Field>
          <FieldLabel htmlFor="ppw">Posts per week</FieldLabel>
          <Input id="ppw" type="number" min={1} max={7} value={f.postsPerWeek} onChange={(e) => setF({ ...f, postsPerWeek: Number(e.target.value) })} />
        </Field>
        <Field>
          <FieldLabel>Language</FieldLabel>
          <LanguageSelect value={f.language} onValueChange={(v) => setF({ ...f, language: v })} />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="sell">What you sell, and to whom</FieldLabel>
          <Input id="sell" value={f.whatISell} onChange={(e) => setF({ ...f, whatISell: e.target.value })} />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="themes">3–4 themes you want to be known for</FieldLabel>
          <Input id="themes" value={f.themes} onChange={(e) => setF({ ...f, themes: e.target.value })} placeholder="comma-separated" />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="happened">What actually happened this week</FieldLabel>
          <Textarea id="happened" dir="auto" value={f.whatHappened} onChange={(e) => setF({ ...f, whatHappened: e.target.value })} placeholder="A client call, a number, a mistake, something you built, an argument you had. This is where posts come from." className="min-h-24" />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="people">People or companies worth being visible to (one per line)</FieldLabel>
          <Textarea id="people" dir="auto" value={f.peopleToEngage} onChange={(e) => setF({ ...f, peopleToEngage: e.target.value })} className="min-h-20" />
          <FieldDescription>The engagement list (5 reach / 3 peers / 2 buyers) is chosen only from these names — never invented.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="time">Preferred posting time (optional)</FieldLabel>
          <Input id="time" type="time" value={f.preferredTime} onChange={(e) => setF({ ...f, preferredTime: e.target.value })} />
          <FieldDescription>Empty = li-plan default (Tue–Thu ~8:00 audience-local). The hook matters more than the hour.</FieldDescription>
        </Field>
      </CardContent>
      <CardFooter>
        <PendingButton
          pending={generate.pending}
          disabled={!aiConfigured}
          onClick={() =>
            generate.run({
              ...f,
              themes: f.themes.split(",").map((t) => t.trim()).filter(Boolean),
              peopleToEngage: f.peopleToEngage.split("\n").map((t) => t.trim()).filter(Boolean),
              preferredTime: f.preferredTime || null,
            })
          }
        >
          <Sparkles /> Generate plan
        </PendingButton>
      </CardFooter>
    </Card>
  );
}

export function IdeasPanel({ ideas, aiConfigured, language }: { ideas: Array<{ id: string; title: string; angle: string | null; theme: string | null; status: string; hook: string; source: string }>; aiConfigured: boolean; language: string }) {
  const [count, setCount] = useState(7);
  const [events, setEvents] = useState("");
  const gen = useServerAction(generateIdeasAction, { success: (r) => `${r.saved} ideas added.` });
  const setStatus = useServerAction(updateIdeaStatusAction, { success: null });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lightbulb className="size-4" /> Idea bank
        </CardTitle>
        <CardDescription>Specific angles, not topics.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-20" aria-label="Number of ideas" />
          <PendingButton pending={gen.pending} disabled={!aiConfigured} variant="outline" onClick={() => gen.run({ count, themes: [], recentEvents: events, language })}>
            <Sparkles /> Generate ideas
          </PendingButton>
        </div>
        <Textarea dir="auto" value={events} onChange={(e) => setEvents(e.target.value)} placeholder="Optional: what happened recently" className="min-h-16" />
        {ideas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open ideas.</p>
        ) : (
          <ul className="max-h-96 space-y-2 overflow-y-auto">
            {ideas.map((i) => (
              <li key={i.id} className="rounded-lg border p-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{i.title}</p>
                  <Badge variant="outline">{i.hook}</Badge>
                </div>
                {i.angle ? <p className="text-xs text-muted-foreground">{i.angle}</p> : null}
                <div className="mt-1 flex gap-1">
                  <Button size="sm" variant="ghost" asChild>
                    <Link href={`/studio?idea=${encodeURIComponent(`${i.title}\n\n${i.angle ?? ""}`)}`}>
                      <PenLine /> Write
                    </Link>
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setStatus.run({ ideaId: i.id, status: "DISCARDED" })}>
                    <Trash2 /> Discard
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function PlanView({ plan, aiConfigured }: { plan: PlanViewData; aiConfigured: boolean }) {
  const [drafting, setDrafting] = useState<string | null>(null);
  const draft = useServerAction(draftSlotAction, { success: "Draft written — review it in the Studio.", onSuccess: () => setDrafting(null), onError: () => setDrafting(null) });
  const remove = useServerAction(deleteSlotAction);
  const archive = useServerAction(archivePlanAction);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">{plan.title}</h2>
          <p className="max-w-3xl text-sm text-muted-foreground">{plan.summary}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/calendar">Open calendar</Link>
          </Button>
          <PendingButton variant="ghost" pending={archive.pending} onClick={() => archive.run({ planId: plan.id })}>
            <Archive /> Archive
          </PendingButton>
        </div>
      </div>
      {plan.warnings.length ? (
        <Alert>
          <AlertTitle>Notes</AlertTitle>
          <AlertDescription>
            <ul className="list-disc ps-5">
              {plan.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {plan.items.length === 0 ? (
        <EmptyState title="This plan has no slots" />
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When ({plan.timezone})</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Angle</TableHead>
                <TableHead>Hook</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {plan.items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="whitespace-nowrap align-top text-sm" title={i.timeSource ?? undefined}>
                    {i.when}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant="outline">{i.slotType}</Badge>
                    <span className="mt-1 block text-xs text-muted-foreground">{humanizeEnum(i.format)}</span>
                  </TableCell>
                  <TableCell className="max-w-md align-top">
                    <p dir="auto" className="text-sm">{i.angle}</p>
                    {i.theme ? <p className="text-xs text-muted-foreground">Theme: {i.theme}</p> : null}
                    {i.ctaSuggestion ? <p className="text-xs text-muted-foreground">CTA: {i.ctaSuggestion}</p> : null}
                  </TableCell>
                  <TableCell className="align-top text-xs">{i.hook}</TableCell>
                  <TableCell className="align-top">
                    <StatusBadge status={i.post?.status ?? i.status} />
                  </TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap text-end align-top">
                    {i.post ? (
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/studio/posts/${i.post.id}`}>Open draft</Link>
                      </Button>
                    ) : (
                      <PendingButton
                        size="sm"
                        pending={draft.pending && drafting === i.id}
                        disabled={!aiConfigured || (draft.pending && drafting !== i.id)}
                        onClick={() => {
                          setDrafting(i.id);
                          draft.run({ itemId: i.id });
                        }}
                      >
                        <PenLine /> Draft
                      </PendingButton>
                    )}
                    {!i.post ? (
                      <Button size="icon" variant="ghost" aria-label="Remove slot" onClick={() => remove.run({ itemId: i.id })}>
                        <Trash2 />
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {plan.timingSource ? <p className="text-xs text-muted-foreground">Posting times: {plan.timingSource}</p> : null}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {(["reach", "peers", "buyers"] as const).map((k) => (
          <Card key={k}>
            <CardHeader>
              <CardTitle className="text-base capitalize">{k === "reach" ? "Reach (5)" : k === "peers" ? "Peers (3)" : "Buyers (2)"}</CardTitle>
              <CardDescription>{k === "reach" ? "Comment before they have 20 comments." : k === "peers" ? "Same level, same field — they reciprocate." : "Engage for weeks before any DM. Never pitch in a comment."}</CardDescription>
            </CardHeader>
            <CardContent>
              {plan.targets[k]?.length ? (
                <ul className="space-y-1 text-sm">
                  {plan.targets[k].map((t) => (
                    <li key={t.name}>
                      <span className="font-medium">{t.name}</span> <span className="text-muted-foreground">— {t.why}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Add names in the plan form to get suggestions.</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
