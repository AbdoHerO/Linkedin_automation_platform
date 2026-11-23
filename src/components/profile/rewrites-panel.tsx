"use client";

import { ArrowRight, ChevronDown, CircleCheck, Info, PenLine, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DetectorPanel } from "@/components/app/detector-panel";
import { DiffReview } from "@/components/app/diff-review";
import { Pill } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format";
import { diffSegments } from "@/lib/text/diff";
import { cn } from "@/lib/utils";
import type { AcceptableSection, ProfileAnalysisView, ProfileField } from "@/services/profile";

import { ProfileCard } from "./profile-card";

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

/** Sections shown before "Show the other sections" (fix-first order). */
const FIRST = 3;
const HEADLINE_MAX = 220;
const ABOUT_BODY_MAX = 1400;
const ABOUT_FOLD = 275;
const COLUMNS = "lg:grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1.3fr)]";

function shortHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function Issues({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-0.5 text-xs text-amber-700 dark:text-amber-300">
      {items.map((issue) => (
        <li key={issue} className="flex gap-1">
          <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden /> {issue}
        </li>
      ))}
    </ul>
  );
}

function PlaceholderNote({ text }: { text: string }) {
  if (!/\{\{[^}]*\}\}/.test(text)) return null;
  return (
    <p className="flex gap-1 text-xs text-amber-700 dark:text-amber-300">
      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden /> Replace the {"{{placeholders}}"} with true numbers before pasting.
    </p>
  );
}

/** One copy-ready block: label, optional meta (counts), Copy, then the text. */
function CopyBlock({ label, text, dir, meta }: { label?: string; text: string; dir: "ltr" | "rtl"; meta?: React.ReactNode }) {
  if (!text.trim()) return null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {label ? <p className="text-xs font-semibold text-muted-foreground">{label}</p> : <span />}
        <div className="flex items-center gap-2">
          {meta}
          <CopyButton text={text} label="Copy" />
        </div>
      </div>
      <div dir={dir} className="post-preview content-text text-sm leading-relaxed">
        {text}
      </div>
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
      <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <CircleCheck className="size-3.5" aria-hidden /> Your stored {label.toLowerCase()} already matches this version.
      </p>
    );
  }
  return (
    <details className="group rounded-xl bg-card/80 ring-1 ring-black/[0.05] dark:bg-white/[0.03] dark:ring-white/10">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-3.5 transition group-open:rotate-180" aria-hidden />
        Review the changes and accept ({label.toLowerCase()})
      </summary>
      <div className="space-y-2 px-3 pb-3">
        <p className="text-xs text-muted-foreground">Click a change to reject it. Accepting updates the copy stored here, not LinkedIn.</p>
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

/** Left column: the section as it is now (the text the owner gave). */
function NowCell({ title, text }: { title: string; text: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-muted/50 p-4 ring-1 ring-black/[0.04] dark:bg-white/[0.03] dark:ring-white/[0.06]">
      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase lg:hidden">Now on your profile</p>
      <p className="font-semibold">{title}</p>
      {text.trim() ? (
        <div dir="auto" className="content-text mt-1 max-h-64 overflow-y-auto text-sm whitespace-pre-wrap text-muted-foreground">
          {text}
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground italic">Not provided</p>
      )}
    </div>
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
  const [showAll, setShowAll] = useState(false);
  const r = analysis.rewrites;
  const lostBy = useMemo(() => new Map(analysis.breakdown.map((b) => [b.id as string, b.lost])), [analysis.breakdown]);

  if (!r) {
    return (
      <ProfileCard icon={PenLine} tone="violet" title="Rewrites">
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> This analysis was stored in an older format. Analyze your profile again for copy-ready rewrites.
        </p>
      </ProfileCard>
    );
  }

  const lost = (rubric: string[]) => rubric.reduce((sum, id) => sum + (lostBy.get(id) ?? 0), 0);
  const currentText = (key: SectionKey) =>
    key === "positioning" ? [current.positioning, current.targetAudience].filter((t) => t.trim()).join("\n\n") : current[key];
  const ordered = [...SECTIONS].sort((a, b) => lost(b.rubric) - lost(a.rubric));
  const visible = showAll ? ordered : ordered.slice(0, FIRST);
  const headline = r.headlineOptions[Math.min(choice, r.headlineOptions.length - 1)];
  const compare = { dir, accepting, onAccept };

  const render: Record<SectionKey, React.ReactNode> = {
    headline: (
      <div className="space-y-3">
        {r.headlineOptions.length > 1 ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Headline options">
            {r.headlineOptions.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={choice === i}
                onClick={() => setChoice(i)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold transition",
                  choice === i ? "bg-primary text-primary-foreground shadow-sm" : "bg-card text-muted-foreground ring-1 ring-black/[0.06] hover:text-foreground dark:ring-white/10",
                )}
              >
                Option {i + 1}
              </button>
            ))}
          </div>
        ) : null}
        {headline ? (
          <div className="space-y-1.5">
            <CopyBlock
              text={headline.text}
              dir={dir}
              meta={
                <span className={cn("text-xs tabular-nums", headline.chars > HEADLINE_MAX ? "font-semibold text-destructive" : "text-muted-foreground")}>
                  {headline.chars}/{HEADLINE_MAX}
                </span>
              }
            />
            <p className="text-xs text-muted-foreground" dir="auto">
              {headline.whatForWhom} | {headline.proof} | {headline.howToStart}
            </p>
            {headline.why ? (
              <p className="text-xs" dir="auto">
                {headline.why}
              </p>
            ) : null}
            <Issues items={headline.issues} />
          </div>
        ) : null}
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
          label="Body"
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
          <CopyButton text={r.about.full} label="Copy the full about" variant="secondary" />
        </div>
        {r.about.detector ? (
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted-foreground outline-none hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronDown className="size-3.5 transition group-open:rotate-180" aria-hidden /> Five-check panel (human score {r.about.detector.humanScore.toFixed(1)})
            </summary>
            <div className="pt-2">
              <DetectorPanel summary={r.about.detector} title="Five-check panel (about)" compact />
            </div>
          </details>
        ) : null}
        <Compare section="about" label="About" before={current.about} after={r.about.full} {...compare} />
      </div>
    ),
    featured: (
      <div className="space-y-3">
        <ol className="space-y-2">
          {r.featured.items.map((item, i) => (
            <li key={i} className="flex items-start justify-between gap-3 rounded-xl bg-card/80 p-3 ring-1 ring-black/[0.05] dark:bg-white/[0.03] dark:ring-white/10">
              <div className="min-w-0 space-y-0.5" dir={dir}>
                <p className="text-sm font-semibold">
                  {i + 1}. {item.label}: {item.title}
                </p>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </div>
              <CopyButton text={`${item.title}\n${item.description}`} label="Copy" />
            </li>
          ))}
        </ol>
        <PlaceholderNote text={r.featured.text} />
        <Compare section="featured" label="Featured" before={current.featured} after={r.featured.text} {...compare} />
      </div>
    ),
    currentRole: (
      <div className="space-y-3">
        <CopyBlock label={r.currentRole.title || undefined} text={r.currentRole.text} dir={dir} />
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
        <p className="text-xs text-muted-foreground">Put it on a 1584x396 image, text in the right two-thirds, high contrast. Not the default gradient.</p>
        <Compare section="banner" label="Banner" before={current.banner} after={r.banner.text} {...compare} />
      </div>
    ),
    skills: (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">Pin these three</span>
          {r.skills.top3.map((skill) => (
            <Pill key={skill} tone="blue">
              {skill}
            </Pill>
          ))}
          <span className="ms-auto">
            <CopyButton text={r.skills.top3.join(", ")} label="Copy" />
          </span>
        </div>
        <p className="text-xs text-muted-foreground">The rest of your skills stay below the top three.</p>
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
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">Personal-brand pillars</span>
            {r.positioning.brandPillars.map((pillar) => (
              <Pill key={pillar} tone="violet">
                {pillar}
              </Pill>
            ))}
          </div>
        ) : null}
      </div>
    ),
  };

  return (
    <ProfileCard icon={PenLine} tone="violet" title="Rewrites" hint="Fix-first order: the sections that lose the most points come first.">
      <div className={cn("hidden gap-3 lg:grid", COLUMNS)} aria-hidden>
        <p className="rounded-xl bg-muted px-4 py-2 font-heading text-sm font-bold dark:bg-white/[0.06]">Now on your profile</p>
        <span />
        <p className="rounded-xl bg-blue-100/80 px-4 py-2 font-heading text-sm font-bold text-primary dark:bg-blue-500/15 dark:text-blue-300">Suggested</p>
      </div>
      <ol className="space-y-3">
        {visible.map((section) => {
          const pts = lost(section.rubric);
          const marks = section.rubric
            .map((id) => analysis.breakdown.find((b) => b.id === id))
            .filter((b) => b !== undefined)
            .map((b) => `${b.label} ${b.score}/${b.points}`)
            .join(" · ");
          return (
            <li key={section.key} className={cn("grid gap-3", COLUMNS)}>
              <NowCell title={section.title} text={currentText(section.key)} />
              <ArrowRight className="hidden size-5 self-center justify-self-center text-muted-foreground/60 lg:block rtl:rotate-180" aria-hidden />
              <section aria-label={`Suggested ${section.title}`} className="min-w-0 space-y-3 rounded-2xl bg-blue-50/60 p-4 ring-1 ring-blue-200/60 dark:bg-blue-500/[0.06] dark:ring-blue-400/15">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-semibold tracking-wide text-primary uppercase lg:hidden">Suggested</p>
                  <p className="font-semibold">{section.title}</p>
                  {pts > 0 ? <Pill tone="red">-{pts} pts</Pill> : null}
                  {marks ? <span className="text-xs text-muted-foreground tabular-nums">{marks}</span> : null}
                </div>
                {render[section.key]}
              </section>
            </li>
          );
        })}
      </ol>
      {ordered.length > FIRST ? (
        <div className="flex justify-center">
          <Button variant="ghost" onClick={() => setShowAll((v) => !v)}>
            <ChevronDown className={cn("transition", showAll && "rotate-180")} />
            {showAll ? "Show fewer sections" : `Show the other ${ordered.length - FIRST} sections`}
          </Button>
        </div>
      ) : null}
      <p className="flex items-center gap-2 rounded-xl bg-violet-50 px-3.5 py-2.5 text-sm text-violet-950 dark:bg-violet-500/10 dark:text-violet-100">
        <Info className="size-4 shrink-0 text-violet-500 dark:text-violet-300" aria-hidden />
        LinkedIn has no API to edit your profile: copy and paste the text yourself.
      </p>
    </ProfileCard>
  );
}
