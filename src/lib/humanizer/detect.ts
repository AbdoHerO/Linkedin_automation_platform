/**
 * Five-check panel — TypeScript port of `detect.py`
 * (github.com/Jakeschincariol/linkedin-agent-skill, skills/li-human, MIT).
 *
 * Five LOCAL heuristics modelled on signals public AI detectors measure. Every score is computed
 * from the text alone. This is NOT GPTZero/Originality/Copyleaks/Winston/Turnitin, does not call
 * them, and cannot promise their verdicts. A high score never proves text is human-written or
 * "undetectable" — the UI must say so.
 *
 * Language handling: for EN the original algorithm runs unchanged (parity-tested). For FR/AR/Darija,
 * English-only signals (slop lexicon, contractions, pronouns, capitalised names) are marked
 * not applicable and excluded from the verdict instead of silently penalising the text.
 */
import { DEFAULT_LEXICON, countMatches, lexicalPattern, pythonStructureRegex, type Lexicon } from "./lexicon";
import { SENT_RE, pySplitCount } from "./humanize";

export type CheckName = "BURSTINESS" | "SPECIFICITY" | "SLOP DENSITY" | "FINGERPRINT" | "VOICE";
export const CHECKS: CheckName[] = ["BURSTINESS", "SPECIFICITY", "SLOP DENSITY", "FINGERPRINT", "VOICE"];

export type Verdict = "PASS" | "REVIEW" | "FLAGGED";
export type DetectorLanguage = "EN" | "FR" | "AR" | "DARIJA";

export interface CheckResult {
  name: CheckName;
  score: number;
  detail: string;
  applicable: boolean;
}

export interface DetectorResult {
  checks: CheckResult[];
  humanScore: number;
  verdict: Verdict;
  weakest: CheckName | null;
  language: DetectorLanguage;
  disclaimer: string;
}

export const DETECTOR_DISCLAIMER =
  "Local heuristics modelled on signals public AI detectors measure. Not GPTZero, Originality, Copyleaks, Winston or Turnitin; no external detector is called. A score never proves text is human-written or undetectable.";

const WORD_RE = /[A-Za-z']+/g;
const WORD_RE_UNICODE = /[\p{L}\p{M}']+/gu;
const CONTRACTIONS = /\b\w+'(?:s|t|re|ve|ll|d|m)\b/gi;
const PRONOUNS = /\b(i|me|my|mine|we|us|our|you|your)\b/gi;
const NUMBERS = /\b\d[\d,.]*%?\b|\$\d/g;
const NUMBERS_UNICODE = /\p{Nd}[\p{Nd},.٫٬]*%?|[$€£]\s?\p{Nd}|\p{Nd}+\s?(?:DH|MAD|€|\$|درهم)/gu;
const PROPER = /(?<![.!?]\s)(?<!^)\b[A-Z][a-z]{2,}\b/gm;
const SENT_RE_MULTI = /[^.!?؟۔\n]+[.!?؟۔]*/gu;

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}

/** Map value onto 0-100 where `human` -> 100 and `machine` -> 0. */
export function scale(value: number, human: number, machine: number): number {
  if (human === machine) return 50;
  return clamp(((value - machine) / (human - machine)) * 100);
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function pstdev(values: number[]): number {
  const m = mean(values);
  return Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / values.length);
}

function codePointLength(text: string): number {
  let n = 0;
  for (const _ of text) n += 1;
  return n;
}

function sentences(text: string, multilingual: boolean): string[] {
  const re = multilingual ? SENT_RE_MULTI : SENT_RE;
  return (text.match(re) ?? []).map((s) => s.trim()).filter((s) => pySplitCount(s) > 2);
}

function words(text: string, multilingual: boolean): string[] {
  return text.match(multilingual ? WORD_RE_UNICODE : WORD_RE) ?? [];
}

function checkBurstiness(text: string, multilingual: boolean): CheckResult {
  const lens = sentences(text, multilingual).map(pySplitCount);
  if (lens.length < 4) return { name: "BURSTINESS", score: 50, detail: "too short to judge", applicable: true };
  const m = mean(lens);
  const cv = m ? pstdev(lens) / m : 0;
  return {
    name: "BURSTINESS",
    score: scale(cv, 0.7, 0.22),
    detail: `variation ${cv.toFixed(2)} across ${lens.length} sentences (want 0.55+)`,
    applicable: true,
  };
}

function checkSpecificity(text: string, language: DetectorLanguage): CheckResult {
  const multilingual = language !== "EN";
  const w = words(text, multilingual);
  if (w.length < 25) return { name: "SPECIFICITY", score: 50, detail: "too short to judge", applicable: true };
  const per100 = 100 / w.length;
  const numberHits = countMatches(text, multilingual ? NUMBERS_UNICODE : NUMBERS);
  // Arabic script has no capitalisation, so proper names can't be detected heuristically.
  const properHits = language === "AR" || language === "DARIJA" ? 0 : new Set(text.match(PROPER) ?? []).size;
  const hits = numberHits + properHits;
  const density = hits * per100;
  return {
    name: "SPECIFICITY",
    score: scale(density, 6.0, 0.5),
    detail: `${hits} concrete markers, ${density.toFixed(1)} per 100 words (want 4+)${
      language === "AR" || language === "DARIJA" ? " — numbers only for Arabic script" : ""
    }`,
    applicable: true,
  };
}

function checkSlop(text: string, lex: Lexicon, language: DetectorLanguage): CheckResult {
  if (language !== "EN") {
    return {
      name: "SLOP DENSITY",
      score: 100,
      detail: "English stock-phrase lexicon; not applicable to this language",
      applicable: false,
    };
  }
  const w = words(text, false);
  if (!w.length) return { name: "SLOP DENSITY", score: 50, detail: "empty", applicable: true };
  let hits = 0;
  const found: string[] = [];
  for (const entry of [...lex.words, ...lex.phrases]) {
    const n = countMatches(text, lexicalPattern(entry.find));
    if (n) {
      hits += n;
      found.push(entry.find);
    }
  }
  const density = (hits * 100) / w.length;
  let detail = `${hits} stock terms, ${density.toFixed(1)} per 100 words`;
  if (found.length) {
    const sorted = [...found].sort();
    detail += ` (${sorted.slice(0, 4).join(", ")}${found.length > 4 ? ", ..." : ""})`;
  }
  return { name: "SLOP DENSITY", score: scale(density, 0.0, 4.0), detail, applicable: true };
}

function checkFingerprint(text: string): CheckResult {
  const invisible = countMatches(text, /\p{Cf}/gu);
  const em = text.split("—").length - 1;
  const curly = ["‘", "’", "“", "”"].reduce((a, c) => a + text.split(c).length - 1, 0);
  const ellip = text.split("…").length - 1;
  const nbsp = ["\u00A0", "\u202F", "\u2009"].reduce((a, c) => a + text.split(c).length - 1, 0);
  const total = invisible * 4 + em * 2 + curly + ellip + nbsp;
  const per1k = (total * 1000) / Math.max(codePointLength(text), 1);
  return {
    name: "FINGERPRINT",
    score: scale(per1k, 0.0, 12.0),
    detail: `${invisible} invisible, ${em} em dash, ${curly} curly quote, ${ellip} ellipsis, ${nbsp} hard space`,
    applicable: true,
  };
}

function checkVoice(text: string, lex: Lexicon, language: DetectorLanguage): CheckResult {
  if (language !== "EN") {
    return {
      name: "VOICE",
      score: 100,
      detail: "English contraction/pronoun signals; not applicable to this language",
      applicable: false,
    };
  }
  const w = words(text, false);
  if (w.length < 25) return { name: "VOICE", score: 50, detail: "too short to judge", applicable: true };
  const per100 = 100 / w.length;
  const contractions = countMatches(text, CONTRACTIONS) * per100;
  const person = countMatches(text, PRONOUNS) * per100;
  let tells = 0;
  const names: string[] = [];
  for (const s of lex.structures) {
    const re = pythonStructureRegex(s.regex);
    if (!re) continue;
    const n = countMatches(text, re);
    if (n) {
      tells += n;
      names.push(s.id);
    }
  }
  const bullets = [...text.matchAll(/^\s*[-*•]\s+(.+)$/gm)].map((m) => pySplitCount(m[1]));
  const uniform = bullets.length >= 3 && pstdev(bullets) < 1.6;
  let score =
    scale(contractions, 3.0, 0.0) * 0.35 + scale(person, 8.0, 1.0) * 0.35 + clamp(100 - tells * 22) * 0.3;
  if (uniform) {
    score -= 12;
    names.push("uniform-bullets");
  }
  let detail = `${contractions.toFixed(1)} contractions, ${person.toFixed(1)} personal pronouns per 100 words, ${tells} structural tell(s)`;
  if (names.length) detail += ` [${names.slice(0, 4).join(", ")}]`;
  return { name: "VOICE", score: clamp(score), detail, applicable: true };
}

export function detect(
  text: string,
  options: { lexicon?: Lexicon; language?: DetectorLanguage } = {},
): DetectorResult {
  const lex = options.lexicon ?? DEFAULT_LEXICON;
  const language = options.language ?? "EN";
  const multilingual = language !== "EN";
  const checks: CheckResult[] = [
    checkBurstiness(text, multilingual),
    checkSpecificity(text, language),
    checkSlop(text, lex, language),
    checkFingerprint(text),
    checkVoice(text, lex, language),
  ];
  const scored = checks.filter((c) => c.applicable).map((c) => c.score);
  // The weakest check drags the verdict: a detector only needs one signal.
  const overall = mean(scored) * 0.6 + Math.min(...scored) * 0.4;
  const minScore = Math.min(...scored);
  const verdict: Verdict = overall >= 70 && minScore >= 55 ? "PASS" : overall >= 50 ? "REVIEW" : "FLAGGED";
  const applicable = checks.filter((c) => c.applicable);
  const weakest =
    verdict === "PASS" ? null : applicable.reduce((a, b) => (b.score < a.score ? b : a), applicable[0]).name;
  return { checks, humanScore: overall, verdict, weakest, language, disclaimer: DETECTOR_DISCLAIMER };
}

export function roundScore(n: number): number {
  return Math.round(n * 10) / 10;
}
