import { CalendarCheck, CircleAlert, CircleCheck, Pencil, TrendingUp, TriangleAlert, type LucideIcon } from "lucide-react";

import { DateTime } from "@/components/app/date-time";
import { Gauge, HeroCard, Pill, TONES, type Tone } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { ProfileAnalysisView } from "@/services/profile";

function verdict(score: number, rescore: number | null): { title: string; line: string; tone: Tone; icon: LucideIcon } {
  const target = rescore ?? score;
  if (score >= 75) return { title: "Your profile is in great shape", line: "A few polishing touches below keep it that way.", tone: "green", icon: CircleCheck };
  if (target >= 75) return { title: "Your profile is on track!", line: "With a few tweaks, you'll be much more visible for your target roles.", tone: "green", icon: CircleCheck };
  if (target >= 55) return { title: "Getting there", line: "The rewrites below close most of the gap; the rest needs things only you can add.", tone: "amber", icon: TrendingUp };
  return { title: "Your profile needs work", line: "Start with the first rewrites below: they win back the most points.", tone: "red", icon: CircleAlert };
}

/** The Analyze hero: score now, honest estimate after the rewrites, and the verdict. */
export function ScoreHero({ analysis, onEditText }: { analysis: ProfileAnalysisView; onEditText: () => void }) {
  const rescore = analysis.rescore ?? analysis.rescoreDetail?.total ?? null;
  const gain = rescore !== null ? Math.max(0, rescore - analysis.score) : 0;
  const missing = analysis.breakdown.filter((i) => !i.provided);
  const v = verdict(analysis.score, rescore);
  const Icon = v.icon;

  return (
    <HeroCard>
      <section aria-label="Profile score" className="flex flex-col gap-6 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 xl:flex-nowrap xl:justify-start">
          <Gauge value={analysis.score} caption="now" size={190} />
          {rescore !== null ? (
            <>
              <div aria-hidden className="hidden h-28 w-px bg-foreground/10 sm:block" />
              <Gauge
                value={rescore}
                size={190}
                caption={
                  <>
                    after the rewrites <span className="font-semibold text-emerald-600 dark:text-emerald-300">(+{gain})</span>
                  </>
                }
              />
            </>
          ) : null}
        </div>
        <div aria-hidden className="hidden h-28 w-px shrink-0 bg-foreground/10 xl:block" />
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-full shadow-sm ring-4 ring-white/60 dark:ring-white/10", TONES[v.tone].badge)}>
            <Icon className="size-7" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1.5">
            <h2 className="font-heading text-xl font-extrabold tracking-tight md:text-2xl">{v.title}</h2>
            <p dir="auto" className="line-clamp-3 text-sm text-muted-foreground md:text-base">
              {analysis.summary || v.line}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Pill tone="slate" icon={CalendarCheck} className="bg-card/80 dark:bg-white/10">
                Scored <DateTime value={analysis.createdAt} format="date" />
              </Pill>
              {missing.length ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Pill tone="amber" icon={TriangleAlert}>
                        {missing.length} not provided
                      </Pill>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="block">
                    Scored 0 because they were not provided: {missing.map((m) => m.label).join(", ")}. Describe them in your profile text for an accurate score.
                  </TooltipContent>
                </Tooltip>
              ) : null}
              <Button variant="outline" size="sm" className="rounded-full" onClick={onEditText}>
                <Pencil /> Update my profile text
              </Button>
            </div>
          </div>
        </div>
      </section>
    </HeroCard>
  );
}
