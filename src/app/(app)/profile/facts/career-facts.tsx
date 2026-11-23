"use client";

import { MessageCircleQuestion, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { EmptyState } from "@/components/app/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { captureAnswerAction, deleteStoryAction, nextQuestionAction, saveStoryAction } from "@/app/(app)/settings/actions";

type Kind = "ROLE" | "RECEIPT" | "TURNING_POINT" | "SCAR" | "POSITION";
const KINDS: Array<{ value: Kind; label: string; hint: string }> = [
  { value: "ROLE", label: "Role", hint: "What you do and have done" },
  { value: "RECEIPT", label: "Receipt", hint: "A real result with a real number" },
  { value: "TURNING_POINT", label: "Turning point", hint: "What changed your mind, and what it cost" },
  { value: "SCAR", label: "Scar", hint: "Something that went wrong" },
  { value: "POSITION", label: "Position", hint: "A view your peers disagree with" },
];

interface Story {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  numbers: string | null;
  usedCount: number;
  updatedAt: string;
}

export function CareerFacts({ stories, aiConfigured }: { stories: Story[]; aiConfigured: boolean }) {
  const [draft, setDraft] = useState<{ kind: Kind; title: string; body: string; numbers: string }>({ kind: "RECEIPT", title: "", body: "", numbers: "" });
  const [transcript, setTranscript] = useState<Array<{ q: string; a: string }>>([]);
  const [question, setQuestion] = useState<{ question: string; why: string; pressed: boolean } | null>(null);
  const [answer, setAnswer] = useState("");

  const save = useServerAction(saveStoryAction, { success: "Career fact saved.", onSuccess: () => setDraft({ kind: draft.kind, title: "", body: "", numbers: "" }) });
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

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="space-y-4">
        {stories.length === 0 ? (
          <EmptyState title="No career facts yet" description="Add them by hand or answer a short interview. Writers ask for missing facts instead of inventing them." />
        ) : (
          KINDS.map((k) => {
            const items = stories.filter((s) => s.kind === k.value);
            if (!items.length) return null;
            return (
              <section key={k.value} className="space-y-2">
                <h2 className="text-sm font-semibold">
                  {k.label}s <span className="font-normal text-muted-foreground">· {k.hint}</span>
                </h2>
                {items.map((s) => (
                  <Card key={s.id}>
                    <CardContent className="flex items-start justify-between gap-3 pt-6">
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium">{s.title}</p>
                        <p dir="auto" className="whitespace-pre-wrap text-sm">{s.body}</p>
                        {s.numbers ? <Badge variant="outline">{s.numbers}</Badge> : null}
                      </div>
                      <Button size="icon" variant="ghost" aria-label="Delete this fact" onClick={() => remove.run({ id: s.id })}>
                        <Trash2 />
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </section>
            );
          })
        )}
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageCircleQuestion className="size-4" /> Interview me
            </CardTitle>
            <CardDescription>One question at a time. Soft answers get pressed once (by how much? which month?). Say &quot;I&apos;d rather not say&quot; to put a topic off limits.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {question ? (
              <>
                <p className="rounded-lg bg-muted/50 p-3 text-sm font-medium">{question.question}</p>
                <p className="text-xs text-muted-foreground">{question.why}</p>
                <Textarea dir="auto" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Answer in your own words…" className="min-h-28" />
                <div className="flex gap-2">
                  <PendingButton pending={capture.pending} disabled={!answer.trim()} onClick={() => capture.run({ question: question.question, answer, alreadyPressed: question.pressed })}>
                    Save answer
                  </PendingButton>
                  <Button variant="ghost" onClick={() => setQuestion(null)}>
                    Skip
                  </Button>
                </div>
              </>
            ) : (
              <PendingButton pending={next.pending} disabled={!aiConfigured} onClick={() => next.run({ transcript })}>
                {transcript.length ? "Next question" : "Start interview"}
              </PendingButton>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="size-4" /> Add manually
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field>
              <FieldLabel>Type</FieldLabel>
              <Select value={draft.kind} onValueChange={(v) => setDraft({ ...draft, kind: v as Kind })}>
                <SelectTrigger className="w-full">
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
            </Field>
            <Input placeholder="Short title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <Textarea dir="auto" placeholder="What happened, in your words" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} className="min-h-24" />
            <Input placeholder="Numbers (exactly as true), optional" value={draft.numbers} onChange={(e) => setDraft({ ...draft, numbers: e.target.value })} />
          </CardContent>
          <CardFooter>
            <PendingButton
              pending={save.pending}
              disabled={!draft.title.trim() || !draft.body.trim()}
              onClick={() => save.run({ kind: draft.kind, title: draft.title, body: draft.body, numbers: draft.numbers || null })}
            >
              Save fact
            </PendingButton>
          </CardFooter>
        </Card>
        <p className="text-xs text-muted-foreground">Your career facts are used by the post writer, the repurposer and daily generation (least-used first).</p>
      </div>
    </div>
  );
}
