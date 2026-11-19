/**
 * Lexicon loader for the Humanizer TypeScript port.
 *
 * Data: `slop.json` from github.com/Jakeschincariol/linkedin-agent-skill (MIT, see
 * src/lib/skills-data/linkedin-agent-skill/LICENSE). The original Python scripts
 * (`humanize.py`, `detect.py`) use Python `re` syntax; this module converts those patterns
 * to equivalent JavaScript regular expressions.
 */
import slop from "@/lib/skills-data/linkedin-agent-skill/slop.json";

export interface InvisibleEntry {
  cp: string;
  name: string;
  action: "delete" | "space";
}
export interface TypographicEntry {
  from: string;
  name: string;
  to: string;
}
export interface LexiconEntry {
  find: string;
  replace: string;
  family: string;
}
export interface StructureEntry {
  id: string;
  regex: string;
  name: string;
  fix: string;
}
export interface Lexicon {
  version: string;
  invisible: InvisibleEntry[];
  typographic: TypographicEntry[];
  words: LexiconEntry[];
  phrases: LexiconEntry[];
  structures: StructureEntry[];
}

export const DEFAULT_LEXICON = slop as Lexicon;

/** Python 3.7+ `re.escape`: escapes only characters with special meaning (plus whitespace). */
const PY_SPECIAL = new Set("()[]{}?*+-|^$\\.&~# \t\n\r\v\f".split(""));
export function pyReEscape(input: string): string {
  let out = "";
  for (const ch of input) out += PY_SPECIAL.has(ch) ? `\\${ch}` : ch;
  return out;
}

/**
 * Lexical pattern exactly as built by humanize.py / detect.py:
 *   r"\b" + re.escape(find).replace(r"\ ", r"\s+") + r"\b"   (re.IGNORECASE)
 * No `u` flag: Python's escaped `\-`, `\&`, `\#` are only valid identity escapes in non-unicode JS mode.
 */
export function lexicalPattern(find: string): RegExp {
  const body = pyReEscape(find).split("\\ ").join("\\s+");
  return new RegExp(`\\b${body}\\b`, "gi");
}

/**
 * Convert a Python regex (as stored in slop.json "structures") to JavaScript.
 * - leading `(?i)` inline flag  -> `i` flag
 * - `\UXXXXXXXX` escapes        -> `\u{X}` (requires the `u` flag)
 * Python compiles these with re.MULTILINE, so `m` is always set.
 */
export function pythonStructureRegex(pattern: string): RegExp | null {
  let source = pattern;
  let flags = "gmu";
  if (source.startsWith("(?i)")) {
    source = source.slice(4);
    flags += "i";
  }
  source = source.replace(/\\U([0-9A-Fa-f]{8})/g, (_m, hex: string) => `\\u{${parseInt(hex, 16).toString(16)}}`);
  try {
    return new RegExp(source, flags);
  } catch {
    return null; // humanize.py skips patterns that fail to compile (re.error)
  }
}

export function countMatches(text: string, re: RegExp): number {
  const global = re.flags.includes("g") ? re : new RegExp(re.source, `${re.flags}g`);
  global.lastIndex = 0;
  let count = 0;
  for (const m of text.matchAll(global)) {
    if (m[0] === "" && m.index === undefined) break;
    count += 1;
  }
  return count;
}

/** Parse "U+200B" -> code point, "U+E0000-U+E007F" -> [start, end]. */
export function parseCodePoint(spec: string): number | [number, number] {
  if (spec.includes("-")) {
    const [a, b] = spec.split("-");
    return [parseInt(a.slice(2), 16), parseInt(b.slice(2), 16)];
  }
  return parseInt(spec.slice(2), 16);
}

export function escapeForCharClass(cp: number): string {
  return `\\u{${cp.toString(16)}}`;
}
