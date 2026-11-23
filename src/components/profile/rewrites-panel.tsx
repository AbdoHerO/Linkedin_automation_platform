"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DetectorPanel } from "@/components/app/detector-panel";
import { DiffReview } from "@/components/app/diff-review";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { diffSegments } from "@/lib/text/diff";
import { cn } from "@/lib/utils";
import type { AcceptableSection, ProfileAnalysisView, ProfileField } from "@/services/profile";
import { formatCount } from "@/lib/format";

type SectionKey = "headline" | "about" | "featured" | "currentRole" | "experience" | "banner" | "skills" | "positioning";

const SECTIONS: Array<{ key: SectionKey; title: string; rubric: string[] }> = [
  { key: "headline", title: "Headline", rubric: ["headline"] },
  { key: "about", title: "About", rubric: ["about_open", "about_body"] },
  { key: "featured", title: "Featured", rubric: ["featured"] },
  { key: "currentRole", title: "Current role", rubric: ["current_role"] },
  { key: "experience", title: "Experience", rubric: ["experience_depth"] },
  { key: "banner", title: "Banner", rubric: ["banner"] },
  { key: "skills", title: "Skills", rubric: ["skills"] },
  { key: "positioning", title: "Positioning and audience", rubric: [] },
];

const HEADLINE_MAX = 220;
const ABOUT_BODY_MAX = 1400;
const ABOUT_FOLD = 275;

function shortHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function Issues({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-0.5 text-xs text-amber-700 dark:text-amber-400">
      {items.map((issue) => (
        <li key={issue} className="flex gap-1">
          <TriangleAlert className="mt-0.5 size-3 shrink-0" /> {issue}
        </li>
      ))}
    </ul>
  );
}

function PlaceholderNote({ text }: { text: string }) {
  if (!/\{\{[^}]*\}\}/.test(text)) return null;
  return <p className="text-xs text-amber-700 dark:text-amber-400">Contains {"{{placeholders}}"}: replace them with true numbers before pasting. Nothing was invented.</p>;
}

function CopyBlock({ label, text, dir, meta }: { label: string; text: string; dir: "ltr" | "rtl"; meta?: React.ReactNode }) {
  if (!text.trim()) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        <div className="flex items-center gap-2">
          {meta}
          <CopyButton text={text} label="Copy" />
        </div>
      </div>
      <div dir={dir} className="post-preview content-text rounded-lg border bg-muted/30 p-3 text-sm leading-relaxed">
        {text}
      </div>
    </div>
  );
}

/** Left column: the section as it is now (the text the owner gave), so it reads side by side with the suggestion. */
function NowOnProfile({ text }: { text: string }) {
  return (
    <div className="min-w-0 space-y-2">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Now on your profile</p>
      {text.trim() ? (
        <div dir="auto" className="content-text max-h-96 overflow-y-auto rounded-lg border border-dashed p-3 text-sm whitespace-pre-wrap text-muted-foreground">
          {text}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground italic">Not provided</p>
      )}
    </div>
  );
}

/** Before/after for one stored section; accepting updates only the stored copy (never LinkedIn). */
function Compare({
  section,
  label,
  before,
  after,
  dir,
  accepting,
  onAccept,
}: {
  section: AcceptableSection;
  label: string;
  before: string;
  after: string;
  dir: "ltr" | "rtl";
  accepting: boolean;
  onAccept: (section: AcceptableSection, text: string) => void;
}) {
  const segments = useMemo(() => diffSegments(before, after), [before, after]);
  if (!after.trim()) return null;
  if (before.trim() === after.trim()) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="size-3.5" /> Your stored {label.toLowerCase()} already matches this version.
      </p>
    );
  }
  return (
    <details className="group rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        Before / after: {before.trim() ? `your stored ${label.toLowerCase()}` : `${label.toLowerCase()} (nothing stored yet)`}
      </summary>
      <div className="space-y-2 pt-3">
        <p className="text-xs text-muted-foreground">
          Click a change to reject it. Accepting saves the result to your stored profile in this app only; paste it on LinkedIn yourself.
        </p>
        <DiffReview
          key={`${section}:${shortHash(before)}:${shortHash(after)}`}
          segments={segments}
          dir={dir}
          applying={accepting}
          applyLabel="Accept into my stored profile"
          onApply={(text) => onAccept(section, text)}
        />
      </div>
    </details>
  );
}

export function RewritesPanel({
  analysis,
  current,
  dir,
  accepting,
  onAccept,
}: {
  analysis: ProfileAnalysisView;
  current: Record<ProfileField, string>;
  dir: "ltr" | "rtl";
  accepting: boolean;
  onAccept: (section: AcceptableSection, text: string) => void;
}) {
  const [choice, setChoice] = useState(0);
  const r = analysis.rewrites;
  const lostBy = useMemo(() => new Map(analysis.breakdown.map((b) => [b.id as string, b.lost])), [analysis.breakdown]);
  if (!r) return null;

  const lost = (rubric: string[]) => rubric.reduce((sum, id) => sum + (lostBy.get(id) ?? 0), 0);
  const currentText = (key: SectionKey) =>
    key === "positioning" ? [current.positioning, current.targetAudience].filter((t) => t.trim()).join("\n\n") : current[key];
  const ordered = [...SECTIONS].sort((a, b) => lost(b.rubric) - lost(a.rubric));
  const headline = r.headlineOptions[Math.min(choice, r.headlineOptions.length - 1)];
  const compare = { dir, accepting, onAccept };

  const render: Record<SectionKey, React.ReactNode> = {
    headline: (
      <div className="space-y-3">
        <RadioGroup value={String(choice)} onValueChange={(v) => setChoice(Number(v))} className="gap-2">
          {r.headlineOptions.map((option, i) => (
            <div key={i} className={cn("space-y-1.5 rounded-lg border p-3", choice === i && "border-primary ring-2 ring-ring/40")}>
              <div className="flex items-start gap-2">
                <RadioGroupItem value={String(i)} id={`headline-${i}`} className="mt-1" />
                <label htmlFor={`headline-${i}`} dir={dir} className="content-text flex-1 cursor-pointer text-sm font-medium">
                  {option.text}
                </label>
                <CopyButton text={option.text} label="Copy" size="sm" variant="ghost" />
              </div>
              <p className="ps-6 text-xs text-muted-foreground">
                <span className={cn("tabular-nums", option.chars > HEADLINE_MAX && "font-medium text-destructive")}>
                  {option.chars}/{HEADLINE_MAX}
                </span>{" "}
                · {option.whatForWhom} | {option.proof} | {option.howToStart}
              </p>
              {option.why ? <p className="ps-6 text-xs">{option.why}</p> : null}
              <div className="ps-6">
                <Issues items={option.issues} />
              </div>
            </div>
          ))}
        </RadioGroup>
        {headline ? <Compare section="headline" label="Headline" before={current.headline} after={headline.text} {...compare} /> : null}
      </div>
    ),
    about: (
      <div className="space-y-3">
        <CopyBlock
          label="First two lines (before “see more”)"
          text={r.about.opening}
          dir={dir}
          meta={<span className={cn("text-xs tabular-nums", r.about.opening.length > ABOUT_FOLD ? "text-amber-600" : "text-muted-foreground")}>{r.about.opening.length} chars</span>}
        />
        <Issues items={r.about.openingIssues} />
        <CopyBlock
          label="Body (second person)"
          text={r.about.body}
          dir={dir}
          meta={
            <span className={cn("text-xs tabular-nums", r.about.body.length >= ABOUT_BODY_MAX ? "text-destructive" : "text-muted-foreground")}>
              {formatCount(r.about.body.length)}/{formatCount(ABOUT_BODY_MAX)}
            </span>
          }
        />
        <Issues items={r.about.bodyIssues} />
        <PlaceholderNote text={r.about.full} />
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={r.about.full} label="Copy the full about" />
        </div>
        {r.about.detector ? <DetectorPanel summary={r.about.detector} title="Five-check panel (about)" compact /> : null}
        <Compare section="about" label="About" before={current.about} after={r.about.full} {...compare} />
      </div>
    ),
    featured: (
      <div className="space-y-3">
        <ol className="space-y-2">
          {r.featured.items.map((item, i) => (
            <li key={i} className="flex items-start justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0 space-y-0.5" dir={dir}>
                <p className="text-sm font-medium">
                  {i + 1}. {item.label}: {item.title}
                </p>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </div>
              <CopyButton text={`${item.title}\n${item.description}`} label="Copy" size="sm" variant="ghost" />
            </li>
          ))}
        </ol>
        <PlaceholderNote text={r.featured.text} />
        <Compare section="featured" label="Featured" before={current.featured} after={r.featured.text} {...compare} />
      </div>
    ),
    currentRole: (
      <div className="space-y-3">
        <CopyBlock label={r.currentRole.title || "Current role"} text={r.currentRole.text} dir={dir} />
        <PlaceholderNote text={r.currentRole.text} />
        <Compare section="currentRole" label="Current role" before={current.currentRole} after={r.currentRole.text} {...compare} />
      </div>
    ),
    experience: (
      <div className="space-y-3">
        {r.experience.roles.length ? (
          <>
            <CopyBlock label="Previous roles" text={r.experience.text} dir={dir} />
            <PlaceholderNote text={r.experience.text} />
            <Compare section="experience" label="Experience" before={current.experience} after={r.experience.text} {...compare} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No previous roles were provided to rewrite.</p>
        )}
      </div>
    ),
    banner: (
      <div className="space-y-3">
        <CopyBlock label="Banner text" text={r.banner.text} dir={dir} />
        <p className="text-xs text-muted-foreground">
          Put this line and one way to reach you on a 1584x396 image, text in the right two-thirds (your photo covers the left on desktop), high contrast, at most three colours. Not
          the default gradient, not a stock skyline.
        </p>
        <Compare section="banner" label="Banner" before={current.banner} after={r.banner.text} {...compare} />
      </div>
    ),
    skills: (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Pin these three:</span>
          {r.skills.top3.map((skill) => (
            <Badge key={skill} variant="secondary">
              {skill}
            </Badge>
          ))}
          <CopyButton text={r.skills.top3.join(", ")} label="Copy" size="sm" variant="ghost" />
        </div>
        <p className="text-xs text-muted-foreground">The rest of your skills are kept below the top three; nothing you listed is dropped.</p>
        <Compare section="skills" label="Skills" before={current.skills} after={r.skills.text} {...compare} />
      </div>
    ),
    positioning: (
      <div className="space-y-3">
        <CopyBlock label="Positioning statement" text={r.positioning.statement} dir={dir} />
        <Compare section="positioning" label="Positioning" before={current.positioning} after={r.positioning.statement} {...compare} />
        <CopyBlock label="Target audience" text={r.positioning.targetAudience} dir={dir} />
        <Compare section="targetAudience" label="Target audience" before={current.targetAudience} after={r.positioning.targetAudience} {...compare} />
        {r.positioning.brandPillars.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Personal-brand pillars:</span>
            {r.positioning.brandPillars.map((pillar) => (
              <Badge key={pillar} variant="outline">
                {pillar}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    ),
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Current vs suggested, in fix-first order</h2>
        <p className="text-sm text-muted-foreground">
          Ordered by points lost. Each suggestion is humanized and copy-ready: copy it, then paste it into LinkedIn yourself, one section at a time. Accepting a version only
          updates the copy stored here, so the next analysis reflects it.
        </p>
      </div>
      {ordered.map((section, index) => {
        const pts = lost(section.rubric);
        return (
          <Card key={section.key}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground tabular-nums">{index + 1}.</span> {section.title}
                {pts > 0 ? <Badge variant="destructive">-{pts} pts</Badge> : null}
              </CardTitle>
              {section.rubric.length ? (
                <CardDescription>
                  {section.rubric
                    .map((id) => analysis.breakdown.find((b) => b.id === id))
                    .filter(Boolean)
                    .map((b) => `${b!.label}: ${b!.score}/${b!.points}`)
                    .join(" · ")}
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <NowOnProfile text={currentText(section.key)} />
                <div className="min-w-0 space-y-2">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Suggested</p>
                  {render[section.key]}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
