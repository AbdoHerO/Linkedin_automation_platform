"use client";

import { Compass, PenLine, Sparkles, TriangleAlert, Wand } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { isRtlLanguage, LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { createManualPostAction, generateAnglesAction, generateDraftAction } from "./actions";

export const CATEGORY_OPTIONS = [
  { value: "EDUCATIONAL", label: "Educational" },
  { value: "STORYTELLING", label: "Storytelling" },
  { value: "PERSONAL_BRAND", label: "Personal brand" },
  { value: "PROFESSIONAL_OPINION", label: "Professional opinion" },
  { value: "INDUSTRY_INSIGHT", label: "Industry insight" },
  { value: "CASE_STUDY", label: "Case study" },
  { value: "QUESTION", label: "Question-based" },
  { value: "LEAD_GENERATION", label: "Lead generation" },
  { value: "PROMOTIONAL", label: "Promotional" },
  { value: "PROOF", label: "Proof (with a number)" },
  { value: "OTHER", label: "Other" },
];

const TONES = ["Direct", "Conversational", "Professional", "Bold", "Analytical", "Warm", "Humorous", "Inspirational"];

interface Angle {
  title: string;
  angle: string;
  category: string;
  hookFormulaId: number;
  whyItWorks: string;
}

export function GenerateForm({
  aiConfigured,
  hasVoiceProfile,
  defaultLanguage,
  defaultAudience,
  defaultTone,
  prefillIdea,
  hooks,
}: {
  aiConfigured: boolean;
  hasVoiceProfile: boolean;
  defaultLanguage: string;
  defaultAudience: string;
  defaultTone: string;
  prefillIdea: string;
  hooks: Array<{ id: number; name: string; bestFor: string }>;
}) {
  const router = useRouter();
  const [idea, setIdea] = useState(prefillIdea);
  const [language, setLanguage] = useState(defaultLanguage);
  const [category, setCategory] = useState("auto");
  const [length, setLength] = useState<"SHORT" | "MEDIUM" | "LONG">("MEDIUM");
  const [tone, setTone] = useState(defaultTone || "Direct");
  const [audience, setAudience] = useState(defaultAudience);
  const [cta, setCta] = useState("");
  const [hook, setHook] = useState("auto");
  const [angle, setAngle] = useState("");
  const [angles, setAngles] = useState<Angle[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [manualContent, setManualContent] = useState("");

  const generate = useServerAction(generateDraftAction, {
    success: (d) => (d.needsInput ? `Draft saved — it needs ${d.needsInput} fact(s) from you.` : "Draft generated and saved."),
    onSuccess: (d) => router.push(`/studio/posts/${d.postId}`),
  });
  const explore = useServerAction(generateAnglesAction, { success: null, onSuccess: (list) => setAngles(list as Angle[]) });
  const manual = useServerAction(createManualPostAction, { success: "Draft saved.", onSuccess: (d) => router.push(`/studio/posts/${d.postId}`) });

  const dir = isRtlLanguage(language) ? "rtl" : "ltr";

  const submit = () =>
    generate.run({
      idea,
      language: language as "EN",
      length,
      category: category === "auto" ? undefined : (category as "EDUCATIONAL"),
      tone: tone || undefined,
      targetAudience: audience || undefined,
      cta: cta || undefined,
      angle: angle || undefined,
      hookFormulaId: hook === "auto" ? null : Number(hook),
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-5 text-[#0A66C2]" /> Create a post
        </CardTitle>
        <CardDescription>Idea → Draft → Humanize → Score → Approve. Drafts are saved; you edit and approve before anything is published.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!aiConfigured ? (
          <Alert>
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add a Claude API key in Settings → API keys to generate drafts. You can still write posts manually below.</AlertDescription>
          </Alert>
        ) : null}
        {aiConfigured && !hasVoiceProfile ? (
          <Alert>
            <Wand />
            <AlertTitle>Set up your voice profile first</AlertTitle>
            <AlertDescription>
              Drafts sound generic without it. Paste three of your own posts in{" "}
              <Link className="underline" href="/profile/voice">
                Settings → Voice profile
              </Link>
              .
            </AlertDescription>
          </Alert>
        ) : null}

        <Tabs defaultValue="ai">
          <TabsList>
            <TabsTrigger value="ai">
              <Sparkles /> AI draft
            </TabsTrigger>
            <TabsTrigger value="manual">
              <PenLine /> Write manually
            </TabsTrigger>
          </TabsList>

          <TabsContent value="ai" className="space-y-4 pt-2">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="idea">Your idea</FieldLabel>
                <Textarea
                  id="idea"
                  dir={dir}
                  className="content-text min-h-28"
                  placeholder="One specific true thing: what happened, to whom, what it cost or returned. e.g. 'We cut proposal time from 5 hours to 20 minutes by deleting the custom pricing table.'"
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  maxLength={4000}
                />
                <FieldDescription>Thin ideas produce thin posts — missing numbers come back as {"{{your number}}"} placeholders, never invented.</FieldDescription>
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field>
                  <FieldLabel>Language</FieldLabel>
                  <LanguageSelect value={language} onValueChange={setLanguage} />
                </Field>
                <Field>
                  <FieldLabel>Post type</FieldLabel>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Let Claude choose</SelectItem>
                      {CATEGORY_OPTIONS.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>Length</FieldLabel>
                  <Select value={length} onValueChange={(v) => setLength(v as typeof length)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SHORT">Short (400–700)</SelectItem>
                      <SelectItem value="MEDIUM">Medium (900–1,300)</SelectItem>
                      <SelectItem value="LONG">Long (1,300–2,000)</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>Tone / style</FieldLabel>
                  <Select value={tone} onValueChange={setTone}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TONES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="audience">Target audience</FieldLabel>
                  <Input id="audience" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="e.g. agency owners doing $1–5M" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="cta">Call to action (optional)</FieldLabel>
                  <Input id="cta" value={cta} onChange={(e) => setCta(e.target.value)} placeholder="One question or one instruction" />
                </Field>
                <Field>
                  <FieldLabel>Preferred hook formula</FieldLabel>
                  <Select value={hook} onValueChange={setHook}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Let Claude pick 3</SelectItem>
                      {hooks.map((h) => (
                        <SelectItem key={h.id} value={String(h.id)}>
                          #{h.id} {h.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              {angle ? (
                <div className="flex items-start justify-between gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
                  <p>
                    <span className="font-medium">Angle:</span> {angle}
                  </p>
                  <Button size="sm" variant="ghost" onClick={() => setAngle("")}>
                    Clear
                  </Button>
                </div>
              ) : null}
            </FieldGroup>
            <div className="flex flex-wrap gap-2">
              <PendingButton pending={generate.pending} disabled={!aiConfigured || idea.trim().length < 5} onClick={submit}>
                <Sparkles /> Generate draft
              </PendingButton>
              <PendingButton
                variant="outline"
                pending={explore.pending}
                disabled={!aiConfigured || idea.trim().length < 5}
                onClick={() => explore.run({ idea, language, targetAudience: audience || undefined })}
              >
                <Compass /> Explore angles
              </PendingButton>
            </div>
            {generate.pending ? <p className="text-sm text-muted-foreground">Writing three hooks and a full draft, then humanizing and scoring… this can take up to a minute.</p> : null}
            {angles.length ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {angles.map((a, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setAngle(a.angle);
                      setCategory(a.category);
                      setHook(String(a.hookFormulaId));
                    }}
                    className="rounded-xl border p-3 text-start transition hover:border-[#0A66C2] hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{a.title}</p>
                      <Badge variant="outline">#{a.hookFormulaId}</Badge>
                    </div>
                    <p className="mt-1 text-sm">{a.angle}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{a.whyItWorks}</p>
                  </button>
                ))}
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="manual" className="space-y-4 pt-2">
            <FieldGroup>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field className="sm:col-span-1">
                  <FieldLabel htmlFor="mtitle">Working title</FieldLabel>
                  <Input id="mtitle" value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} />
                </Field>
                <Field>
                  <FieldLabel>Language</FieldLabel>
                  <LanguageSelect value={language} onValueChange={setLanguage} />
                </Field>
                <Field>
                  <FieldLabel>Post type</FieldLabel>
                  <Select value={category === "auto" ? "OTHER" : category} onValueChange={setCategory}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_OPTIONS.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="mcontent">Post</FieldLabel>
                <Textarea id="mcontent" dir={dir} className="content-text min-h-40" value={manualContent} onChange={(e) => setManualContent(e.target.value)} maxLength={3000} />
              </Field>
            </FieldGroup>
            <PendingButton
              pending={manual.pending}
              disabled={!manualTitle.trim() || !manualContent.trim()}
              onClick={() =>
                manual.run({ title: manualTitle, content: manualContent, language: language as "EN", category: (category === "auto" ? "OTHER" : category) as "OTHER" })
              }
            >
              Save draft
            </PendingButton>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
