"use client";

import { ExternalLink, GalleryHorizontalEnd, LoaderCircle, PenLine, Quote, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/app/copy-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { RepurposeIdeaView, RepurposeSessionView } from "@/services/repurpose";
import { DateTime } from "@/components/app/date-time";
import { formatCount } from "@/lib/format";

const KIND_LABELS: Record<string, string> = {
  claims: "Claims",
  numbers: "Numbers",
  stories: "Stories",
  mechanisms: "Mechanisms",
  mistakes: "Mistakes",
  lines: "Quotable lines",
};

const FORMAT_LABELS: Record<string, string> = {
  SHORT_EDUCATIONAL: "Short educational",
  STORYTELLING: "Storytelling",
  PROFESSIONAL_OPINION: "Professional opinion",
  PROOF: "Proof",
  TEACHING: "Teaching",
  OTHER: "Post",
};

const ROLE_LABELS: Record<string, string> = {
  STRONGEST_CLAIM: "Strongest claim",
  STORY: "Story",
  MECHANISM: "Mechanism",
  NUMBER: "Number",
  MISTAKE: "Mistake",
  LINE: "Quotable line",
  OTHER: "Angle",
};

function IdeaRow({
  idea,
  draftingId,
  draftPending,
  onDraft,
  canDraft,
}: {
  idea: RepurposeIdeaView;
  draftingId: string | null;
  draftPending: boolean;
  onDraft: (id: string) => void;
  canDraft: boolean;
}) {
  const drafting = draftingId === idea.id && draftPending;
  return (
    <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:items-start">
      <div className="text-sm font-semibold tabular-nums">{idea.day ?? `#${idea.order}`}</div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {idea.hookFormulaId ? (
            <Badge variant="secondary">
              #{idea.hookFormulaId} {idea.hookName}
            </Badge>
          ) : (
            <Badge variant="destructive">No hook formula</Badge>
          )}
          <Badge variant="outline">{ROLE_LABELS[idea.role] ?? idea.role}</Badge>
          <Badge variant="outline">{FORMAT_LABELS[idea.format] ?? idea.format}</Badge>
          {idea.extractIds.length ? <span className="text-xs text-muted-foreground">from {idea.extractIds.join(", ")}</span> : null}
        </div>
        <p className="font-medium" dir="auto">
          {idea.title}
        </p>
        <p className="text-sm text-muted-foreground" dir="auto">
          {idea.angle}
        </p>
        {idea.hookLine ? (
          <p className="text-sm" dir="auto">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">Line 1 idea: </span>
            {idea.hookLine}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {idea.postId ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/studio/posts/${idea.postId}`}>
              <ExternalLink /> Open draft
            </Link>
          </Button>
        ) : canDraft ? (
          <Button size="sm" disabled={draftPending} onClick={() => onDraft(idea.id)}>
            {drafting ? <LoaderCircle className="animate-spin" /> : <PenLine />} Draft this one
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function SessionView({
  session,
  saved,
  draftingId,
  draftPending,
  onDraft,
  onDelete,
  deleting,
}: {
  session: RepurposeSessionView;
  saved: boolean;
  draftingId: string | null;
  draftPending: boolean;
  onDraft: (ideaId: string) => void;
  onDelete: (sessionId: string) => void;
  deleting: boolean;
}) {
  const source = session.source;
  const drafted = [...session.week, ...session.alternatives].filter((i) => i.postId).length;
  const refIsUrl = Boolean(source.ref && /^https?:\/\//i.test(source.ref));

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2" dir="auto">
            {source.title}
          </CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{source.typeLabel}</span>
            {source.ref ? (
              refIsUrl ? (
                <a href={source.ref} target="_blank" rel="noreferrer noopener" className="max-w-full truncate underline">
                  {source.ref}
                </a>
              ) : (
                <span className="truncate">{source.ref}</span>
              )
            ) : null}
            {source.words ? <span>· {formatCount(source.words)} words</span> : null}
            <span>· <DateTime value={session.createdAt} /></span>
            {source.ownership === "THIRD_PARTY" ? <Badge variant="outline">Credits {source.author ?? "the author"}</Badge> : <Badge variant="outline">Your content</Badge>}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {source.about ? (
            <p className="text-sm" dir="auto">
              {source.about}
            </p>
          ) : null}
          <div className="space-y-2">
            <p className="font-mono text-sm">
              <span className="font-semibold">FOUND</span> {session.found}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(session.counts).map(([kind, count]) => (
                <Badge key={kind} variant={count ? "secondary" : "outline"} className="tabular-nums">
                  {KIND_LABELS[kind] ?? kind}: {count}
                </Badge>
              ))}
              <Badge variant={session.thin ? "destructive" : "secondary"} className="tabular-nums">
                Total: {session.total}
              </Badge>
            </div>
          </div>
          {session.thin ? (
            <Alert variant="destructive">
              <TriangleAlert />
              <AlertTitle>Thin source</AlertTitle>
              <AlertDescription>
                Fewer than four usable items were found. Four posts squeezed out of it will be thin too; consider a richer source or fewer posts.
              </AlertDescription>
            </Alert>
          ) : null}
          {session.warnings.filter((w) => !w.startsWith("Thin source")).length ? (
            <ul className="space-y-1 text-sm text-amber-700 dark:text-amber-400">
              {session.warnings
                .filter((w) => !w.startsWith("Thin source"))
                .map((w) => (
                  <li key={w} className="flex gap-1.5">
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {w}
                  </li>
                ))}
            </ul>
          ) : null}
          {source.excerpt ? (
            <details className="rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer font-medium">What was analysed{source.chars ? ` (${formatCount(source.chars)} characters)` : ""}</summary>
              <p dir="auto" className="post-preview content-text pt-2 text-xs text-muted-foreground">
                {source.excerpt}
                {source.chars && source.chars > source.excerpt.length ? "…" : ""}
              </p>
            </details>
          ) : source.type === "PDF" ? (
            <p className="text-xs text-muted-foreground">The PDF {source.fileName ? `“${source.fileName}”` : ""} was read by Claude directly as a document.</p>
          ) : null}
          {saved ? (
            <div className="flex justify-end">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="sm" variant="ghost" disabled={deleting}>
                    Delete this session
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this repurposing session?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The extraction and the planned angles are removed. Drafts already written stay in AI Content Studio.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => onDelete(session.sessionId)}>Delete</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {session.week.length ? (
        <Card>
          <CardHeader>
            <CardTitle>The week</CardTitle>
            <CardDescription>
              Strongest claim first, the story midweek, the mechanism last; a different hook formula for each. Draft them one at a time ({drafted} drafted so far): four finished
              posts dumped at once all sound the same.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y border-t">
              {session.week.map((idea) => (
                <IdeaRow key={idea.id} idea={idea} draftingId={draftingId} draftPending={draftPending} onDraft={onDraft} canDraft={saved} />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {session.alternatives.length ? (
        <Card>
          <CardHeader>
            <CardTitle>More angles from the same source</CardTitle>
            <CardDescription>Not scheduled in the week; draft one instead of a planned post if it fits better.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y border-t">
              {session.alternatives.map((idea) => (
                <IdeaRow key={idea.id} idea={idea} draftingId={draftingId} draftPending={draftPending} onDraft={onDraft} canDraft={saved} />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Extraction</CardTitle>
          <CardDescription>Everything that stands alone in the source. Posts are built only from these items; quotes are verbatim.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {Object.entries(session.extract).map(([kind, items]) =>
            items.length ? (
              <details key={kind} className="rounded-lg border p-3" open={kind === "claims"}>
                <summary className="cursor-pointer text-sm font-medium">
                  {KIND_LABELS[kind] ?? kind} ({items.length})
                </summary>
                <ul className="space-y-2 pt-2">
                  {items.map((item) => (
                    <li key={item.id} className="text-sm" dir="auto">
                      <span className="me-1.5 font-mono text-xs text-muted-foreground">{item.id}</span>
                      {item.text}
                      {item.quote ? (
                        <span className="mt-1 flex gap-1.5 text-xs text-muted-foreground">
                          <Quote className="mt-0.5 size-3 shrink-0" /> {item.quote}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null,
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GalleryHorizontalEnd className="size-4" /> Carousel outline
          </CardTitle>
          <CardDescription>{session.carousel.suitable ? "Part of this source has sequence, so it can also work as a document post." : session.carousel.reason || "No part of this source has the sequence a carousel needs."}</CardDescription>
        </CardHeader>
        {session.carousel.suitable ? (
          <CardContent className="space-y-3">
            <ol className="space-y-1 text-sm">
              {session.carousel.slides.map((slide, i) => (
                <li key={i} className={cn("flex gap-2", slide.kind !== "CONTENT" && "text-muted-foreground")} dir="auto">
                  <span className="w-10 shrink-0 tabular-nums">{i + 1}.</span>
                  <span>
                    <span className="font-medium">{slide.headline}</span>
                    {slide.body ? <span className="text-muted-foreground"> · {slide.body.replace(/\n/g, " / ")}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2">
              {saved && session.anchorIdeaId ? (
                <Button asChild size="sm">
                  <Link href={`/carousels?prefill=${session.anchorIdeaId}`}>
                    <GalleryHorizontalEnd /> Open in Carousel Studio
                  </Link>
                </Button>
              ) : null}
              <CopyButton
                text={session.carousel.slides.map((s, i) => `${i + 1}. ${s.headline}${s.body ? `\n${s.body}` : ""}`).join("\n\n")}
                label="Copy outline"
              />
            </div>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}
