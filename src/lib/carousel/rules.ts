/**
 * Carousel (document post) copy rules — linkedin-agent-skill/li-carousel (MIT).
 *
 *   1      COVER    the hook, 6 words or fewer, plus one line of promise
 *   2      STAKE    why this matters, in one sentence
 *   3-N    CONTENT  one idea per slide: a 3-7 word headline and at most 25 words under it
 *   N+1    RECAP    the whole thing as a list, so the screenshot is useful
 *   LAST   CTA      one action
 *
 * 8-12 slides: under 8 is a text post, over 12 and completion falls off a cliff.
 * Pure functions shared by the server (generation, approval) and the browser (live editor validation).
 */

export const SLIDE_KINDS = ["COVER", "STAKE", "CONTENT", "RECAP", "CTA"] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];

export const MIN_SLIDES = 8;
export const MAX_SLIDES = 12;
export const DEFAULT_SLIDES = 10;

/** Hard input caps (characters) — far above the word limits, they only stop abuse. */
export const MAX_HEADLINE_CHARS = 140;
export const MAX_BODY_CHARS = 600;
export const MAX_POST_TEXT_CHARS = 3000;

export interface SlideCopy {
  kind: SlideKind;
  headline: string;
  body: string;
}

export interface SlideLimits {
  headlineMin: number;
  headlineMax: number;
  bodyMax: number;
}

export const SLIDE_LIMITS: Record<SlideKind, SlideLimits> = {
  COVER: { headlineMin: 1, headlineMax: 6, bodyMax: 20 },
  STAKE: { headlineMin: 1, headlineMax: 7, bodyMax: 25 },
  CONTENT: { headlineMin: 3, headlineMax: 7, bodyMax: 25 },
  RECAP: { headlineMin: 1, headlineMax: 7, bodyMax: 60 },
  CTA: { headlineMin: 1, headlineMax: 7, bodyMax: 25 },
};

export const SLIDE_KIND_LABELS: Record<SlideKind, string> = {
  COVER: "Cover",
  STAKE: "The stake",
  CONTENT: "Idea",
  RECAP: "Recap",
  CTA: "Call to action",
};

const PLACEHOLDER_RE = /\{\{[^{}]*\}\}/g;

/** Words as people read them (works for Latin and Arabic script); a {{placeholder}} counts as one word. */
export function countWords(text: string): number {
  const normalized = (text ?? "").replace(PLACEHOLDER_RE, " placeholder ");
  return normalized.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

export function findPlaceholders(text: string): string[] {
  return [...new Set((text ?? "").match(PLACEHOLDER_RE) ?? [])];
}

/** The kind a slide must have at a given position (cover first, stake second, recap and CTA last). */
export function expectedKindAt(index: number, total: number): SlideKind {
  if (index === 0) return "COVER";
  if (index === total - 1) return "CTA";
  if (index === total - 2 && total >= 4) return "RECAP";
  if (index === 1 && total >= 4) return "STAKE";
  return "CONTENT";
}

/** Trims copy and re-assigns kinds by position so the structure always holds. */
export function normalizeSlides(slides: ReadonlyArray<{ kind?: string | null; headline?: string | null; body?: string | null }>): SlideCopy[] {
  return slides.map((slide, index) => ({
    kind: expectedKindAt(index, slides.length),
    headline: (slide.headline ?? "").replace(/\s+/g, " ").trim(),
    body: (slide.body ?? "")
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  }));
}

/** "3/10" — numbering every slide lifts completion because people can see the end. */
export function slideNumberLabel(index: number, total: number): string {
  return `${index + 1}/${total}`;
}

export interface CarouselIssue {
  /** 1-based slide number, or null for carousel-level issues. */
  slide: number | null;
  field: "count" | "structure" | "headline" | "body" | "postText" | "handle";
  message: string;
}

export interface CarouselValidation {
  ok: boolean;
  errors: CarouselIssue[];
  warnings: CarouselIssue[];
}

/**
 * Validates slide copy against the li-carousel rules. Errors block copy approval, PDF export and
 * publishing; warnings are advice.
 */
export function validateSlides(slides: ReadonlyArray<SlideCopy>): CarouselValidation {
  const errors: CarouselIssue[] = [];
  const warnings: CarouselIssue[] = [];
  const total = slides.length;

  if (total < MIN_SLIDES) {
    errors.push({ slide: null, field: "count", message: `A carousel needs at least ${MIN_SLIDES} slides (${total} now). Under ${MIN_SLIDES} is a text post.` });
  } else if (total > MAX_SLIDES) {
    errors.push({ slide: null, field: "count", message: `Keep it to ${MAX_SLIDES} slides or fewer (${total} now). Completion falls off after ${MAX_SLIDES}.` });
  }

  slides.forEach((slide, index) => {
    const n = index + 1;
    const expected = expectedKindAt(index, total);
    if (slide.kind !== expected) {
      errors.push({ slide: n, field: "structure", message: `Slide ${n} should be the ${SLIDE_KIND_LABELS[expected].toLowerCase()} slide.` });
    }
    const limits = SLIDE_LIMITS[slide.kind] ?? SLIDE_LIMITS.CONTENT;
    const headlineWords = countWords(slide.headline);
    const bodyWords = countWords(slide.body);

    if (!slide.headline.trim()) {
      errors.push({ slide: n, field: "headline", message: `Slide ${n} has no headline.` });
    } else if (headlineWords > limits.headlineMax) {
      errors.push({
        slide: n,
        field: "headline",
        message:
          slide.kind === "COVER"
            ? `The cover hook is ${headlineWords} words; keep it to ${limits.headlineMax} or fewer. Slide 1 is 80% of the result.`
            : `Slide ${n} headline is ${headlineWords} words (max ${limits.headlineMax}).`,
      });
    } else if (headlineWords < limits.headlineMin) {
      warnings.push({ slide: n, field: "headline", message: `Slide ${n} headline is ${headlineWords} word(s); ${limits.headlineMin}-${limits.headlineMax} reads best.` });
    }

    if (bodyWords > limits.bodyMax) {
      errors.push({
        slide: n,
        field: "body",
        message: `Slide ${n} body is ${bodyWords} words (max ${limits.bodyMax}). If a slide needs a paragraph, it is two slides.`,
      });
    }
    if (slide.headline.length > MAX_HEADLINE_CHARS || slide.body.length > MAX_BODY_CHARS) {
      errors.push({ slide: n, field: "body", message: `Slide ${n} is too long to fit at a readable size.` });
    }
    const placeholders = findPlaceholders(`${slide.headline} ${slide.body}`);
    if (placeholders.length) {
      errors.push({ slide: n, field: "body", message: `Slide ${n}: replace ${placeholders.join(", ")} with your real figure or remove it.` });
    }
    if (slide.kind === "COVER" && !slide.body.trim()) {
      warnings.push({ slide: n, field: "body", message: "Add one line of promise under the cover hook." });
    }
    if (slide.kind === "RECAP" && slide.body.split("\n").filter((line) => line.trim()).length < 2) {
      warnings.push({ slide: n, field: "body", message: "Make the recap a list (one line per idea) so the screenshot is useful on its own." });
    }
  });

  return { ok: errors.length === 0, errors, warnings };
}

/** The 2-3 lines that sit above the carousel in the feed — the actual hook. */
export function validatePostText(text: string): CarouselValidation {
  const errors: CarouselIssue[] = [];
  const warnings: CarouselIssue[] = [];
  const value = (text ?? "").trim();
  if (!value) {
    errors.push({ slide: null, field: "postText", message: "Write the 2-3 lines that go above the carousel (they are the hook in the feed)." });
  } else {
    if (value.length > MAX_POST_TEXT_CHARS) {
      errors.push({ slide: null, field: "postText", message: `The post text is ${value.length} characters (LinkedIn allows ${MAX_POST_TEXT_CHARS}).` });
    }
    const placeholders = findPlaceholders(value);
    if (placeholders.length) {
      errors.push({ slide: null, field: "postText", message: `Replace ${placeholders.join(", ")} in the post text with your real figure or remove it.` });
    }
    const lines = value.split("\n").filter((line) => line.trim()).length;
    if (lines > 4 || value.length > 700) {
      warnings.push({ slide: null, field: "postText", message: "A carousel needs only 2-3 lines above it; the slides carry the rest." });
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function validateCarousel(input: { slides: ReadonlyArray<SlideCopy>; postText: string; handle?: string | null }): CarouselValidation {
  const slides = validateSlides(input.slides);
  const post = validatePostText(input.postText);
  const warnings = [...slides.warnings, ...post.warnings];
  if (!input.handle?.trim()) {
    warnings.push({ slide: null, field: "handle", message: "Add your handle: it goes on every slide because screenshots travel without you." });
  }
  const errors = [...slides.errors, ...post.errors];
  return { ok: errors.length === 0, errors, warnings };
}

/** True when two slide lists carry the same copy (used to keep copy approval when only the design changed). */
export function sameCopy(a: ReadonlyArray<SlideCopy>, b: ReadonlyArray<SlideCopy>): boolean {
  if (a.length !== b.length) return false;
  return a.every((slide, i) => slide.kind === b[i].kind && slide.headline === b[i].headline && slide.body === b[i].body);
}

/** Moves one item and returns a new array (used for drag-and-drop and the up/down buttons). */
export function moveItem<T>(items: ReadonlyArray<T>, from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Content slides can move only between the stake and the recap; cover/stake/recap/CTA stay pinned. */
export function contentRange(total: number): { first: number; last: number } {
  return { first: 2, last: Math.max(1, total - 3) };
}
