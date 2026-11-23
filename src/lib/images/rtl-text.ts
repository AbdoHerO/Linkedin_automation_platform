import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import opentype, { type Font } from "opentype.js";

/**
 * Right-to-left text (Arabic, Darija) for the image templates, drawn as SVG paths.
 *
 * Satori shapes Arabic letters but measures and orders words wrongly. opentype.js shapes each word correctly
 * (contextual forms, lam-alef ligatures) and gives exact advances; this module does the rest: line breaking on
 * measured widths, words placed right to left, and punctuation on the correct side of each word. Latin words and
 * numbers inside the text stay left-to-right within their own box (word-level bidi, enough for short headlines).
 */
type Weight = 500 | 700;

const fonts = new Map<Weight, Font>();
function font(weight: Weight): Font {
  let f = fonts.get(weight);
  if (!f) {
    const file = weight === 700 ? "IBMPlexSansArabic-Bold.ttf" : "IBMPlexSansArabic-Medium.ttf";
    const buf = readFileSync(join(process.cwd(), "public", "fonts", file));
    f = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    fonts.set(weight, f);
  }
  return f;
}

const PUNCT = /^([«"'“(\[]*)(.*?)([.,:;!?،؛؟…»"'”)\]]*)$/u;

interface Token {
  lead: string;
  core: string;
  trail: string;
  width: number;
}

function measure(f: Font, s: string, size: number) {
  return s ? f.getAdvanceWidth(s, size) : 0;
}

export interface RtlSvg {
  svg: string;
  width: number;
  height: number;
}

export function rtlTextSvg(text: string, opts: { size: number; color: string; weight?: Weight; maxWidth: number; lineHeight?: number }): RtlSvg {
  const f = font(opts.weight ?? 700);
  const size = opts.size;
  const lineHeight = (opts.lineHeight ?? 1.45) * size;
  const space = measure(f, " ", size);

  const tokens: Token[] = text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const m = PUNCT.exec(word) ?? [word, "", word, ""];
      const core = m[2] || word;
      const lead = m[2] ? m[1]! : "";
      const trail = m[2] ? m[3]! : "";
      return { lead, core, trail, width: measure(f, lead + core + trail, size) };
    });

  // greedy line breaking on real widths
  const lines: Token[][] = [];
  let line: Token[] = [];
  let lineWidth = 0;
  for (const t of tokens) {
    const add = line.length ? space + t.width : t.width;
    if (line.length && lineWidth + add > opts.maxWidth) {
      lines.push(line);
      line = [t];
      lineWidth = t.width;
    } else {
      line.push(t);
      lineWidth += add;
    }
  }
  if (line.length) lines.push(line);

  const widths = lines.map((l) => l.reduce((w, t) => w + t.width, 0) + space * Math.max(0, l.length - 1));
  const width = Math.ceil(Math.min(opts.maxWidth, Math.max(1, ...widths)));
  const ascent = (f.ascender / f.unitsPerEm) * size;
  const height = Math.ceil(lineHeight * (lines.length - 1) + ascent - (f.descender / f.unitsPerEm) * size);

  let d = "";
  lines.forEach((l, i) => {
    const y = ascent + i * lineHeight;
    // right-aligned: the first (logical) word starts at the right edge
    let x = width;
    for (const t of l) {
      x -= t.width;
      // In a right-to-left paragraph: leading punctuation on the right, trailing punctuation on the left — for
      // Latin words too ("LinkedIn." ends with its period at the far left). The word itself keeps its own direction.
      const wTrail = measure(f, t.trail, size);
      const wCore = measure(f, t.core, size);
      if (t.trail) d += f.getPath(t.trail, x, y, size).toPathData(2);
      d += f.getPath(t.core, x + wTrail, y, size).toPathData(2);
      if (t.lead) d += f.getPath(t.lead, x + wTrail + wCore, y, size).toPathData(2);
      x -= space;
    }
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><path d="${d}" fill="${opts.color}"/></svg>`;
  return { svg, width, height };
}

export function svgDataUri(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
