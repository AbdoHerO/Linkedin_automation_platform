"use client";

import { BookUser, BriefcaseBusiness, Compass, Flag, Hash, MessageCircleQuestion, Pencil, Plus, Trophy, Trash2, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Em, HeroCard, Pill, type Tone } from "@/components/app/kit";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { captureAnswerAction, deleteStoryAction, nextQuestionAction, saveStoryAction } from "@/app/(app)/settings/actions";

import { ProfileHeader } from "../profile-header";

type Kind = "ROLE" | "RECEIPT" | "TURNING_POINT" | "SCAR" | "POSITION";
const KINDS: Array<{ value: Kind; label: string; plural: string; hint: string; tone: Tone; icon: LucideIcon }> = [
  { value: "ROLE", label: "Role", plural: "Roles", hint: "What you do and have done", tone: "blue", icon: BriefcaseBusiness },
  { value: "RECEIPT", label: "Receipt", plural: "Receipts", hint: "A real result with a real number", tone: "green", icon: Trophy },
  { value: "TURNING_POINT", label: "Turning point", plural: "Turning points", hint: "What changed your mind, and what it cost", tone: "violet", icon: Compass },
  { value: "SCAR", label: "Scar", plural: "Scars", hint: "Something that went wrong", tone: "orange", icon: Zap },
  { value: "POSITION", label: "Position", plural: "Positions", hint: "A view your peers disagree with", tone: "teal", icon: Flag },
];
const KIND_BY_VALUE = Object.fromEntries(KINDS.map((k) => [k.value, k])) as Record<Kind, (typeof KINDS)[number]>;

interface Story {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  numbers: string | null;
  usedCount: number;
  updatedAt: string;
}

interface Draft {
  id?: string;
  kind: Kind;
  title: string;
  body: string;
  numbers: string;
}

export function CareerFacts({ stories, aiConfigured }: { stories: Story[]; aiConfigured: boolean }) {
  const [filter, setFilter] = useState<Kind | "ALL">("ALL");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [lastKind, setLastKind] = useState<Kind>("RECEIPT");
  const [transcript, setTranscript] = useState<Array<{ q: string; a: string }>>([]);
  const [question, setQuestion] = useState<{ question: string; why: string; pressed: boolean } | null>(null);
  const [answer, setAnswer] = useState("");

  const save = useServerAction(saveStoryAction, {
    success: "Career fact saved.",
    onSuccess: () => {
      if (draft) setLastKind(draft.kind);
      setDraft(null);
    },
  });
  const remove = useServerAction(deleteStoryAction, { success: "Career fact removed." });
  const next = useServerAction(nextQuestionAction, { success: null, onSuccess: (q) => setQuestion({ question: q.question, why: q.why, pressed: false }) });
  const capture = useServerAction(captureAnswerAction, {
    success: (r) => (r.saved ? `Saved ${r.saved} career fact${r.saved === 1 ? "" : "s"}.` : "Noted."),
    onSuccess: (r) => {
      const asked = question!;
      setTranscript((t) => [...t, { q: asked.question, a: answer }]);
      setAnswer("");
      if (r.followUp) setQuestion({ question: r.followUp, why: "Pressing once for a usable specific.", pressed: true });
      else setQuestion(null);
    },
  });

  const shown = filter === "ALL" ? stories : stories.filter((s) => s.kind === filter);
  const count = (k: Kind) => stories.filter((s) => s.kind === k).length;

  return (
    <div className="space-y-6">
      <ProfileHeader
        subtitle={
          stories.length ? (
            <>
              <Em>
                {stories.length} career fact{stories.length === 1 ? "" : "s"}
              </Em>{" "}
              · the AI writers use them as they are, least-used first
            </>
          ) : (
            "No career facts yet: writers ask for missing facts instead of inventing them"
          )
        }
        actions={
          <Button size="lg" onClick={() => setDraft({ kind: lastKind, title: "", body: "", numbers: "" })}>
            <Plus /> Add a fact
          </Button>
        }
      />

      <HeroCard>
        <div className="flex gap-6">
          <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
              <MessageCircleQuestion className="size-8" />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-heading text-lg font-bold">Interview me</h2>
              <p className="text-sm text-muted-foreground">One question at a time. Say &quot;I&apos;d rather not say&quot; to put a topic off limits.</p>
              {transcript.length ? (
                <Pill tone="green" className="ms-auto">
                  {transcript.length} answered
                </Pill>
              ) : null}
            </div>
            {question ? (
              <>
                <div className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-white/80 dark:ring-white/10">
                  <p dir="auto" className="font-semibold">
                    {question.question}
                  </p>
                  <p dir="auto" className="mt-1 text-xs text-muted-foreground">
                    {question.why}
                  </p>
                </div>
                <Textarea
                  dir="auto"
                  aria-label="Your answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Answer in your own words…"
                  className="min-h-28 rounded-2xl border-white/80 bg-card shadow-card dark:border-white/10"
                />
                <div className="flex flex-wrap gap-2">
                  <PendingButton pending={capture.pending} disabled={!answer.trim()} onClick={() => capture.run({ question: question.question, answer, alreadyPressed: question.pressed })}>
                    Save answer
                  </PendingButton>
                  <Button variant="ghost" onClick={() => setQuestion(null)}>
                    Skip
                  </Button>
                </div>
              </>
            ) : (
              <PendingButton size="lg" pending={next.pending} disabled={!aiConfigured} title={aiConfigured ? undefined : "The Claude API key is not configured on this server."} onClick={() => next.run({ transcript })}>
                <MessageCircleQuestion /> {transcript.length ? "Next question" : "Start interview"}
              </PendingButton>
            )}
          </div>
        </div>
      </HeroCard>

      {stories.length === 0 ? (
        <EmptyState icon={BookUser} title="No career facts yet" description="Add them by hand or answer the interview above." />
      ) : (
        <section aria-label="Career facts" className="space-y-4">
          <nav aria-label="Filter by type" className="inline-flex max-w-full gap-1.5 overflow-x-auto rounded-2xl bg-card/80 p-1.5 shadow-card ring-1 ring-black/[0.035] [scrollbar-width:none] dark:ring-white/[0.07] [&::-webkit-scrollbar]:hidden">
            {[{ value: "ALL" as const, label: "All", n: stories.length }, ...KINDS.map((k) => ({ value: k.value, label: k.plural, n: count(k.value) }))].map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "shrink-0 rounded-xl px-3.5 py-1.5 text-sm whitespace-nowrap transition",
                  filter === f.value ? "bg-primary/10 font-semibold text-primary" : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {f.label} <span className="ms-0.5 text-xs opacity-70 tabular-nums">{f.n}</span>
              </button>
            ))}
          </nav>
          {shown.length === 0 ? (
            <p className="rounded-2xl bg-muted/60 p-4 text-sm text-muted-foreground">Nothing of this type yet.</p>
          ) : (
            <ul className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {shown.map((s) => {
                const kind = KIND_BY_VALUE[s.kind];
                return (
                  <li key={s.id} className="flex h-full flex-col rounded-[1.375rem] bg-card p-4 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]">
                    <div className="flex items-center gap-2">
                      <Pill tone={kind.tone} icon={kind.icon}>
                        {kind.label}
                      </Pill>
                      {s.usedCount ? <span className="text-xs text-muted-foreground">Used {s.usedCount}×</span> : null}
                      <div className="ms-auto flex items-center">
                        <Button size="icon-sm" variant="ghost" aria-label="Edit this fact" onClick={() => setDraft({ id: s.id, kind: s.kind, title: s.title, body: s.body, numbers: s.numbers ?? "" })}>
                          <Pencil />
                        </Button>
                        <Button size="icon-sm" variant="ghost" className="text-muted-foreground hover:text-destructive" aria-label="Delete this fact" disabled={remove.pending} onClick={() => remove.run({ id: s.id })}>
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                    <h3 dir="auto" className="mt-2.5 font-heading font-bold">
                      {s.title}
                    </h3>
                    <p dir="auto" className="mt-1 line-clamp-4 text-sm whitespace-pre-wrap text-muted-foreground">
                      {s.body}
                    </p>
                    {s.numbers ? (
                      <Pill tone="green" icon={Hash} className="mt-3 self-start">
                        {s.numbers}
                      </Pill>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit career fact" : "Add a career fact"}</DialogTitle>
            <DialogDescription>In your own words. Numbers exactly as true.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="fact-kind">Type</Label>
                <Select value={draft.kind} onValueChange={(v) => setDraft({ ...draft, kind: v as Kind })}>
                  <SelectTrigger id="fact-kind" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k.value} value={k.value}>
                        {k.label} — {k.hint}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fact-title">Short title</Label>
                <Input id="fact-title" dir="auto" maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fact-body">What happened</Label>
                <Textarea id="fact-body" dir="auto" maxLength={4000} className="min-h-28" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fact-numbers">Numbers (optional)</Label>
                <Input id="fact-numbers" dir="auto" maxLength={500} placeholder="e.g. -30% churn in 6 months" value={draft.numbers} onChange={(e) => setDraft({ ...draft, numbers: e.target.value })} />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <PendingButton
              pending={save.pending}
              disabled={!draft || !draft.title.trim() || !draft.body.trim()}
              onClick={() => draft && save.run({ id: draft.id, kind: draft.kind, title: draft.title, body: draft.body, numbers: draft.numbers || null })}
            >
              Save fact
            </PendingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
