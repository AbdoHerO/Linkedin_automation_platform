/**
 * Deterministic humanizer — TypeScript port of `humanize.py`
 * (github.com/Jakeschincariol/linkedin-agent-skill, skills/li-human, MIT).
 *
 * Three passes, in this order:
 *   1. INVISIBLE   delete/normalise characters a keyboard never produces
 *   2. TYPOGRAPHIC em dash -> comma, en dash -> hyphen, curly quotes -> straight, ...
 *   3. LEXICAL     replace the slop lexicon with plain words (case preserved, URLs untouched)
 * Structural tells are REPORTED, never auto-rewritten.
 *
 * Behaviour intentionally mirrors the Python original (verified by golden tests in
 * tests/unit/humanizer.parity.test.ts), including its quirks, so scores stay comparable.
 */
import {
  DEFAULT_LEXICON,
  countMatches,
  escapeForCharClass,
  lexicalPattern,
  parseCodePoint,
  pythonStructureRegex,
  type Lexicon,
} from "./lexicon";

export interface InvisibleHit {
  name: string;
  count: number;
  action: "delete" | "space";
}
export interface TypographicHit {
  name: string;
  count: number;
  to: string;
}
export interface LexicalHit {
  find: string;
  replace: string;
  count: number;
  family: string;
}
export interface StructureFlag {
  id: string;
  name: string;
  count: number;
  fix: string;
}
export interface HumanizeReport {
  invisible: InvisibleHit[];
  typographic: TypographicHit[];
  lexical: LexicalHit[];
  structures: StructureFlag[];
}
export interface HumanizeResult {
  text: string;
  report: HumanizeReport;
  /** Total machine artefacts removed (invisible + typographic + lexical). */
  artefactsRemoved: number;
}

export interface HumanizeOptions {
  lexicon?: Lexicon;
  /**
   * Keep bidirectional marks (U+061C, U+200E, U+200F). They are legitimate in Arabic/mixed-direction
   * text; the original script (English-focused) deletes them. Default: false (parity).
   */
  preserveBidiMarks?: boolean;
}

const URL_RE = /https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+/g;
export const SENT_RE = /[^.!?\n]+[.!?]*/g;
const BIDI_MARKS = new Set([0x061c, 0x200e, 0x200f]);

export function pySplitCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

function protectUrls(text: string): { text: string; urls: string[] } {
  const urls: string[] = [];
  const replaced = text.replace(URL_RE, (m) => {
    urls.push(m);
    return `\u0000URL${urls.length - 1}\u0000`;
  });
  return { text: replaced, urls };
}

function restoreUrls(text: string, urls: string[]): string {
  let out = text;
  urls.forEach((url, i) => {
    out = out.split(`\u0000URL${i}\u0000`).join(url);
  });
  return out;
}

function passInvisible(input: string, lex: Lexicon, preserveBidi: boolean): { text: string; hits: InvisibleHit[] } {
  let text = input;
  const hits: InvisibleHit[] = [];
  for (const entry of lex.invisible) {
    const cp = parseCodePoint(entry.cp);
    if (!Array.isArray(cp) && preserveBidi && BIDI_MARKS.has(cp)) continue;
    const pattern = Array.isArray(cp)
      ? new RegExp(`[${escapeForCharClass(cp[0])}-${escapeForCharClass(cp[1])}]`, "gu")
      : new RegExp(escapeForCharClass(cp), "gu");
    const n = countMatches(text, pattern);
    if (n) {
      hits.push({ name: `${entry.cp} ${entry.name}`, count: n, action: entry.action });
      text = text.replace(pattern, entry.action === "delete" ? "" : " ");
    }
  }
  // Any remaining Cf (format) character is invisible by definition.
  const strayRe = preserveBidi ? /(?![\u061C\u200E\u200F])\p{Cf}/gu : /\p{Cf}/gu;
  const stray = countMatches(text, strayRe);
  if (stray) {
    hits.push({ name: "other invisible format chars", count: stray, action: "delete" });
    text = text.replace(strayRe, "");
  }
  return { text, hits };
}

function passTypographic(input: string, lex: Lexicon): { text: string; hits: TypographicHit[] } {
  let text = input;
  const hits: TypographicHit[] = [];
  for (const entry of lex.typographic) {
    const ch = entry.from;
    const n = text.split(ch).length - 1;
    if (!n) continue;
    hits.push({ name: `${ch} ${entry.name}`, count: n, to: entry.to.trim() || "(space)" });
    if (ch === "—") {
      text = text.replace(/\s*—\s*/g, ", ");
    } else if (ch === "–") {
      text = text.replace(/\s*–\s*(?=\d)/g, "-");
      text = text.replace(/\s+–\s+/g, ", ");
      text = text.split("–").join("-");
    } else {
      text = text.split(ch).join(entry.to);
    }
  }
  // A comma inserted before existing punctuation reads wrong.
  text = text.replace(/,\s*([,.;:!?])/g, "$1");
  text = text.replace(/,\s*\n/g, "\n");
  return { text, hits };
}

function isPyUpper(s: string): boolean {
  return s === s.toUpperCase() && s !== s.toLowerCase();
}

function matchCase(src: string, repl: string): string {
  if (!repl) return repl;
  if (isPyUpper(src) && src.length > 1) return repl.toUpperCase();
  if (src[0] && src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase()) {
    return repl[0].toUpperCase() + repl.slice(1);
  }
  return repl;
}

function passLexical(input: string, lex: Lexicon): { text: string; hits: LexicalHit[] } {
  let text = input;
  const hits: LexicalHit[] = [];
  // Longest first so phrases win (stable sort, same as Python's sorted()).
  const entries = [...lex.phrases, ...lex.words].sort((a, b) => b.find.length - a.find.length);
  for (const entry of entries) {
    const pattern = lexicalPattern(entry.find);
    const n = countMatches(text, pattern);
    if (!n) continue;
    hits.push({ find: entry.find, replace: entry.replace || "(deleted)", count: n, family: entry.family });
    text = text.replace(pattern, (m) => matchCase(m, entry.replace));
  }
  // Clean up after deletions.
  text = text.replace(/[ \t]{2,}/g, " ");
  text = text.replace(/^[ \t]*([,.;:])\s*/gm, "");
  text = text.replace(/\s+([,.;:!?])/g, "$1");
  text = text.replace(/^[ \t]+$/gm, "");
  text = text.replace(/\n{3,}/g, "\n\n");
  // An em dash that became a comma, followed by a connective, leaves a splice. Promote to a full stop.
  text = text.replace(
    /,\s*(also|so|still|basically|in the end)\s*,\s*/g,
    (_m, word: string) => `. ${word[0].toUpperCase()}${word.slice(1)}, `,
  );
  return { text, hits };
}

export function scanStructures(text: string, lex: Lexicon = DEFAULT_LEXICON): StructureFlag[] {
  const flags: StructureFlag[] = [];
  for (const s of lex.structures) {
    const re = pythonStructureRegex(s.regex);
    if (!re) continue;
    const n = countMatches(text, re);
    if (n) flags.push({ id: s.id, name: s.name, count: n, fix: s.fix });
  }
  // Sentence-length uniformity is structural too.
  const lens = (text.match(SENT_RE) ?? []).map(pySplitCount).filter((n) => n > 2);
  if (lens.length >= 4) {
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const variance = lens.reduce((a, n) => a + (n - mean) ** 2, 0) / lens.length;
    const cv = mean ? Math.sqrt(variance) / mean : 0;
    if (cv < 0.35) {
      flags.push({
        id: "uniform-sentences",
        name: `Uniform sentence length (variation ${cv.toFixed(2)})`,
        count: lens.length,
        fix: "Break one sentence in half. Let another run long. Machines write even.",
      });
    }
  }
  return flags;
}

export function humanize(raw: string, options: HumanizeOptions = {}): HumanizeResult {
  const lex = options.lexicon ?? DEFAULT_LEXICON;
  const protectedText = protectUrls(raw);
  const inv = passInvisible(protectedText.text, lex, options.preserveBidiMarks ?? false);
  const typo = passTypographic(inv.text, lex);
  const lexi = passLexical(typo.text, lex);
  const restored = restoreUrls(lexi.text, protectedText.urls);
  const text = `${restored.trim()}\n`;
  const report: HumanizeReport = {
    invisible: inv.hits,
    typographic: typo.hits,
    lexical: lexi.hits,
    structures: scanStructures(restored, lex),
  };
  const artefactsRemoved =
    report.invisible.reduce((a, h) => a + h.count, 0) +
    report.typographic.reduce((a, h) => a + h.count, 0) +
    report.lexical.reduce((a, h) => a + h.count, 0);
  return { text, report, artefactsRemoved };
}
