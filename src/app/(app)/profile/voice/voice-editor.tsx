"use client";

import { ChevronDown, Download, FileText, Lightbulb, Plus, SlidersHorizontal, Sparkles } from "lucide-react";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { PendingButton } from "@/components/app/form-controls";
import { Em, HeroCard, Pill } from "@/components/app/kit";
import { ProfileCard } from "@/components/profile/profile-card";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { generateVoiceAction, saveVoiceAction } from "@/app/(app)/settings/actions";

import { ProfileHeader } from "../profile-header";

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

type Answers = { whatISell: string; targetAudience: string; professionalBackground: string; brandingObjectives: string; languagePreferences: string };

const ANSWER_FIELDS: Array<{ key: keyof Answers; label: string; placeholder?: string; wide?: boolean }> = [
  { key: "whatISell", label: "What you do, in one sentence" },
  { key: "targetAudience", label: "Who you write for", placeholder: 'Be specific: "agency owners doing $1-5M"' },
  { key: "professionalBackground", label: "Professional background" },
  { key: "brandingObjectives", label: "Personal branding objectives" },
  { key: "languagePreferences", label: "Language preferences", placeholder: "e.g. English, French, Moroccan Darija", wide: true },
];

type StyleKey = Exclude<keyof VoiceView, "version" | "generatedAt" | "samples" | "voiceMarkdown" | "gaps">;

const STYLE_FIELDS: Array<{ key: StyleKey; label: string; placeholder?: string; multiline?: boolean }> = [
  { key: "tone", label: "Preferred tone" },
  { key: "sentenceLength", label: "Sentence length", placeholder: "short and punchy / mixed / long" },
  { key: "preferredVocabulary", label: "Words you actually use", placeholder: "Comma-separated" },
  { key: "wordsToAvoid", label: "Words to avoid", placeholder: "Comma-separated" },
  { key: "emojiPolicy", label: "Emoji", placeholder: "never / one, rarely / freely" },
  { key: "contractions", label: "Contractions" },
  { key: "targetAudience", label: "Target audience" },
  { key: "whatISell", label: "What you do or offer" },
  { key: "professionalBackground", label: "Professional background" },
  { key: "brandingObjectives", label: "Branding objectives" },
  { key: "languagePreferences", label: "Language preferences" },
  { key: "offLimits", label: "Off limits", placeholder: "Topics, clients or claims never to mention" },
  { key: "positions", label: "Positions you hold", placeholder: "One per line", multiline: true },
  { key: "proofPoints", label: "Proof you can use publicly", placeholder: "One per line: real numbers and outcomes", multiline: true },
];

const list = (s: string, sep: RegExp = /,/) => s.split(sep).map((x) => x.trim()).filter(Boolean);
const nullable = (s: string) => (s.trim() ? s.trim() : null);

export function VoiceEditor({ initial, template, aiConfigured }: { initial: VoiceView | null; template: string; aiConfigured: boolean }) {
  const [v, setV] = useState<VoiceView>(initial ?? { ...EMPTY, voiceMarkdown: template });
  const [samples, setSamples] = useState<string[]>(initial?.samples.length ? initial.samples : ["", "", ""]);
  const [answers, setAnswers] = useState<Answers>({ whatISell: v.whatISell, targetAudience: v.targetAudience, professionalBackground: v.professionalBackground, brandingObjectives: v.brandingObjectives, languagePreferences: v.languagePreferences });
  const generate = useServerAction(generateVoiceAction, { success: (r) => `voice.md generated (version ${r.version}). Review it below.` });
  const save = useServerAction(saveVoiceAction);

  const set = <K extends keyof VoiceView>(k: K, val: VoiceView[K]) => setV((p) => ({ ...p, [k]: val }));
  const ready = samples.filter((s) => s.trim()).length;

  const download = () => {
    const blob = new Blob([v.voiceMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voice.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveAll = () =>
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
    });

  return (
    <div className="space-y-6">
      <ProfileHeader
        subtitle={
          initial ? (
            <>
              <Em>voice.md version {initial.version}</Em>
              {initial.generatedAt ? (
                <>
                  {" "}
                  · written from your posts <DateTime value={initial.generatedAt} format="date" />
                </>
              ) : null}
            </>
          ) : (
            <>
              No voice profile yet: <Em>build it from three of your posts</Em>
            </>
          )
        }
      />

      <HeroCard>
        <div className="flex gap-6">
          <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
              <Sparkles className="size-8" />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-heading text-lg font-bold">Build from your own posts</h2>
              <p className="text-sm text-muted-foreground">Paste at least three posts you wrote yourself. Nothing is invented.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {samples.map((s, i) => (
                <div key={i} className="space-y-1.5">
                  <Label htmlFor={`sample-${i}`} className="text-xs text-muted-foreground">
                    Your post {i + 1}
                  </Label>
                  <Textarea
                    id={`sample-${i}`}
                    dir="auto"
                    rows={5}
                    className="content-text min-h-32 rounded-2xl border-white/80 bg-card shadow-card dark:border-white/10"
                    value={s}
                    maxLength={6000}
                    onChange={(e) => setSamples((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                </div>
              ))}
            </div>
            <Collapsible>
              <CollapsibleTrigger className="group inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">
                <ChevronDown className="size-4 transition group-data-[state=open]:rotate-180" aria-hidden /> About you (optional)
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ANSWER_FIELDS.map((f) => (
                  <div key={f.key} className={f.wide ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
                    <Label htmlFor={`answer-${f.key}`}>{f.label}</Label>
                    <Input id={`answer-${f.key}`} value={answers[f.key]} placeholder={f.placeholder} onChange={(e) => setAnswers({ ...answers, [f.key]: e.target.value })} />
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
            <div className="flex flex-wrap items-center gap-2">
              {samples.length < 8 ? (
                <Button variant="ghost" size="sm" onClick={() => setSamples((p) => [...p, ""])}>
                  <Plus /> Add another post
                </Button>
              ) : null}
              <Pill tone={ready >= 3 ? "green" : "slate"}>{ready >= 3 ? `${ready} posts ready` : `${ready} of 3 posts`}</Pill>
              <PendingButton
                size="lg"
                className="ms-auto"
                pending={generate.pending}
                disabled={!aiConfigured || ready < 3}
                title={aiConfigured ? undefined : "The Claude API key is not configured on this server."}
                onClick={() => generate.run({ samples: samples.filter((s) => s.trim()), answers })}
              >
                <Sparkles /> {initial?.generatedAt ? "Regenerate voice.md" : "Write my voice.md from these"}
              </PendingButton>
            </div>
          </div>
        </div>
      </HeroCard>

      {v.gaps.length ? (
        <ProfileCard icon={Lightbulb} tone="amber" title="What your samples don't reveal">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {v.gaps.map((g) => (
              <li key={g} className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
                {g}
              </li>
            ))}
          </ul>
        </ProfileCard>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <ProfileCard
          icon={FileText}
          tone="blue"
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              voice.md {v.version ? <Pill tone="blue">version {v.version}</Pill> : null}
            </span>
          }
          hint="Every AI writer reads this: posts, comments, replies and messages."
          actions={
            <>
              <Button variant="ghost" onClick={download} disabled={!v.voiceMarkdown.trim()} title="Same format as ~/.claude/linkedin/voice.md for the installed skills">
                <Download /> Download voice.md
              </Button>
              <PendingButton pending={save.pending} onClick={saveAll}>
                Save voice profile
              </PendingButton>
            </>
          }
        >
          <Textarea dir="auto" aria-label="voice.md" className="min-h-[28rem] font-mono text-xs leading-relaxed" value={v.voiceMarkdown} onChange={(e) => set("voiceMarkdown", e.target.value)} maxLength={20000} />
        </ProfileCard>

        <ProfileCard icon={SlidersHorizontal} tone="violet" title="Style and facts" hint="Saved with voice.md.">
          <div className="space-y-3">
            {STYLE_FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={`voice-${f.key}`}>{f.label}</Label>
                {f.multiline ? (
                  <Textarea id={`voice-${f.key}`} dir="auto" rows={3} placeholder={f.placeholder} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />
                ) : (
                  <Input id={`voice-${f.key}`} placeholder={f.placeholder} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />
                )}
              </div>
            ))}
          </div>
        </ProfileCard>
      </div>
    </div>
  );
}
