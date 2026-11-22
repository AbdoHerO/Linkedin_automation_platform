"use client";

import { Download, Plus, Sparkles } from "lucide-react";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { generateVoiceAction, saveVoiceAction } from "@/app/(app)/settings/actions";

interface VoiceView {
  version: number;
  generatedAt: string | null;
  samples: string[];
  voiceMarkdown: string;
  tone: string;
  sentenceLength: string;
  preferredVocabulary: string;
  wordsToAvoid: string;
  languagePreferences: string;
  professionalBackground: string;
  targetAudience: string;
  brandingObjectives: string;
  whatISell: string;
  emojiPolicy: string;
  contractions: string;
  positions: string;
  offLimits: string;
  proofPoints: string;
  gaps: string[];
}

const EMPTY: VoiceView = {
  version: 0,
  generatedAt: null,
  samples: [],
  voiceMarkdown: "",
  tone: "",
  sentenceLength: "",
  preferredVocabulary: "",
  wordsToAvoid: "",
  languagePreferences: "",
  professionalBackground: "",
  targetAudience: "",
  brandingObjectives: "",
  whatISell: "",
  emojiPolicy: "",
  contractions: "",
  positions: "",
  offLimits: "",
  proofPoints: "",
  gaps: [],
};

const list = (s: string, sep: RegExp = /,/) => s.split(sep).map((x) => x.trim()).filter(Boolean);
const nullable = (s: string) => (s.trim() ? s.trim() : null);

export function VoiceEditor({ initial, template, aiConfigured }: { initial: VoiceView | null; template: string; aiConfigured: boolean }) {
  const [v, setV] = useState<VoiceView>(initial ?? { ...EMPTY, voiceMarkdown: template });
  const [samples, setSamples] = useState<string[]>(initial?.samples.length ? initial.samples : ["", "", ""]);
  const [answers, setAnswers] = useState({ whatISell: v.whatISell, targetAudience: v.targetAudience, professionalBackground: v.professionalBackground, brandingObjectives: v.brandingObjectives, languagePreferences: v.languagePreferences });
  const generate = useServerAction(generateVoiceAction, { success: (r) => `voice.md generated (version ${r.version}). Review it below.` });
  const save = useServerAction(saveVoiceAction);

  const set = <K extends keyof VoiceView>(k: K, val: VoiceView[K]) => setV((p) => ({ ...p, [k]: val }));

  const download = () => {
    const blob = new Blob([v.voiceMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voice.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-[#0A66C2]" /> Build from your own posts
          </CardTitle>
          <CardDescription>Paste at least three LinkedIn posts you wrote yourself (the ones that sound most like you). Claude infers your voice — it never invents biography or numbers.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {samples.map((s, i) => (
            <Field key={i}>
              <FieldLabel htmlFor={`sample-${i}`}>Your post {i + 1}</FieldLabel>
              <Textarea
                id={`sample-${i}`}
                dir="auto"
                className="content-text min-h-28"
                value={s}
                maxLength={6000}
                onChange={(e) => setSamples((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </Field>
          ))}
          {samples.length < 8 ? (
            <Button variant="ghost" size="sm" onClick={() => setSamples((p) => [...p, ""])}>
              <Plus /> Add another post
            </Button>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>What you do, in one sentence</FieldLabel>
              <Input value={answers.whatISell} onChange={(e) => setAnswers({ ...answers, whatISell: e.target.value })} />
            </Field>
            <Field>
              <FieldLabel>Who you write for</FieldLabel>
              <Input value={answers.targetAudience} onChange={(e) => setAnswers({ ...answers, targetAudience: e.target.value })} placeholder='be specific: "agency owners doing $1-5M"' />
            </Field>
            <Field>
              <FieldLabel>Professional background</FieldLabel>
              <Input value={answers.professionalBackground} onChange={(e) => setAnswers({ ...answers, professionalBackground: e.target.value })} />
            </Field>
            <Field>
              <FieldLabel>Personal branding objectives</FieldLabel>
              <Input value={answers.brandingObjectives} onChange={(e) => setAnswers({ ...answers, brandingObjectives: e.target.value })} />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel>Language preferences</FieldLabel>
              <Input value={answers.languagePreferences} onChange={(e) => setAnswers({ ...answers, languagePreferences: e.target.value })} placeholder="e.g. English, French, Moroccan Darija" />
            </Field>
          </div>
        </CardContent>
        <CardFooter>
          <PendingButton
            pending={generate.pending}
            disabled={!aiConfigured || samples.filter((s) => s.trim()).length < 3}
            onClick={() => generate.run({ samples: samples.filter((s) => s.trim()), answers })}
          >
            <Sparkles /> {initial?.generatedAt ? "Regenerate voice.md" : "Write my voice.md from these"}
          </PendingButton>
        </CardFooter>
      </Card>

      {v.gaps.length ? (
        <Alert>
          <AlertTitle>What your samples don&apos;t reveal</AlertTitle>
          <AlertDescription>
            <ul className="list-disc ps-5">
              {v.gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>voice.md {v.version ? <span className="text-sm font-normal text-muted-foreground">· version {v.version}</span> : null}</CardTitle>
          <CardDescription>Compatible with the original Claude Code path <code>~/.claude/linkedin/voice.md</code> — download it to use the same profile with the installed skills. The app itself reads the copy stored in the database.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <Textarea dir="auto" className="min-h-96 font-mono text-xs" value={v.voiceMarkdown} onChange={(e) => set("voiceMarkdown", e.target.value)} maxLength={20000} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>Preferred tone</FieldLabel>
              <Input value={v.tone} onChange={(e) => set("tone", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Sentence length</FieldLabel>
              <Input value={v.sentenceLength} onChange={(e) => set("sentenceLength", e.target.value)} placeholder="short and punchy / mixed / long and considered" />
            </Field>
            <Field>
              <FieldLabel>Words you actually use</FieldLabel>
              <Input value={v.preferredVocabulary} onChange={(e) => set("preferredVocabulary", e.target.value)} />
              <FieldDescription>Comma-separated.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>Words to avoid</FieldLabel>
              <Input value={v.wordsToAvoid} onChange={(e) => set("wordsToAvoid", e.target.value)} />
              <FieldDescription>Comma-separated.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>Emoji</FieldLabel>
              <Input value={v.emojiPolicy} onChange={(e) => set("emojiPolicy", e.target.value)} placeholder="never / one, rarely / freely" />
            </Field>
            <Field>
              <FieldLabel>Contractions</FieldLabel>
              <Input value={v.contractions} onChange={(e) => set("contractions", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Target audience</FieldLabel>
              <Input value={v.targetAudience} onChange={(e) => set("targetAudience", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>What you do or offer</FieldLabel>
              <Input value={v.whatISell} onChange={(e) => set("whatISell", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Professional background</FieldLabel>
              <Input value={v.professionalBackground} onChange={(e) => set("professionalBackground", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Branding objectives</FieldLabel>
              <Input value={v.brandingObjectives} onChange={(e) => set("brandingObjectives", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Language preferences</FieldLabel>
              <Input value={v.languagePreferences} onChange={(e) => set("languagePreferences", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Off limits</FieldLabel>
              <Input value={v.offLimits} onChange={(e) => set("offLimits", e.target.value)} placeholder="topics, clients or claims never to mention" />
            </Field>
            <Field>
              <FieldLabel>Positions you hold (one per line)</FieldLabel>
              <Textarea dir="auto" value={v.positions} onChange={(e) => set("positions", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Proof you can use publicly (one per line)</FieldLabel>
              <Textarea dir="auto" value={v.proofPoints} onChange={(e) => set("proofPoints", e.target.value)} />
              <FieldDescription>Real numbers and outcomes. If empty, drafts come back with {"{{your number}}"}.</FieldDescription>
            </Field>
          </div>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-2">
          <PendingButton
            pending={save.pending}
            onClick={() =>
              save.run({
                voiceMarkdown: v.voiceMarkdown,
                tone: nullable(v.tone),
                sentenceLength: nullable(v.sentenceLength),
                preferredVocabulary: list(v.preferredVocabulary),
                wordsToAvoid: list(v.wordsToAvoid),
                languagePreferences: list(v.languagePreferences),
                professionalBackground: nullable(v.professionalBackground),
                targetAudience: nullable(v.targetAudience),
                brandingObjectives: nullable(v.brandingObjectives),
                whatISell: nullable(v.whatISell),
                emojiPolicy: nullable(v.emojiPolicy),
                contractions: nullable(v.contractions),
                positions: list(v.positions, /\n/),
                offLimits: nullable(v.offLimits),
                proofPoints: list(v.proofPoints, /\n/),
              })
            }
          >
            Save voice profile
          </PendingButton>
          <Button variant="outline" onClick={download} disabled={!v.voiceMarkdown.trim()}>
            <Download /> Download voice.md
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
