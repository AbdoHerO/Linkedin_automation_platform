import { jsPDF } from "jspdf";

import { parseCvMarkdown, plainText, type CvBlock, type CvContact, type CvDocument, type CvInline, type CvSection } from "./cv-markdown";

/**
 * Renders a CV (see cv-markdown.ts) as an A4 PDF with real, selectable text, in the layout of the owner's own
 * CV: name, headline and contact line at the top with an optional photo on the right; uppercase section titles
 * followed by a thin rule; experience entries with the company and role on the left and the place and dates in
 * italics on the right; bullets with bold labels; education with the year in a left column; skills as bullets;
 * languages in three columns and personal skills in two.
 *
 * Fonts are the standard PDF Helvetica family (metric-compatible with Arial), so the file is small and opens
 * everywhere. Text is limited to the Windows-1252 range (all French and English characters).
 */

export interface CvPhoto {
  data: Uint8Array;
  mime: "image/jpeg" | "image/png";
}

const PAGE_H = 841.89;
const LEFT = 33;
const RIGHT = 561;
const TOP = 34;
const BOTTOM = PAGE_H - 40;

const INK = "#404040";
const TITLE_INK = "#262626";
const ROLE_INK = "#7f7f7f";
const DATE_INK = "#5c5c5c";
const LINK = "#0563c1";

type Style = "normal" | "bold" | "italic" | "bolditalic";

/** Characters outside Windows-1252 are replaced by close equivalents (the standard fonts cannot draw them). */
export function pdfSafe(text: string): string {
  return text
    .replace(/[   ]/g, " ")
    .replace(/[‐‑‒]/g, "-")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/≈/g, "~")
    .replace(/[✓✔✅]/g, "-")
    .replace(/[​-‍﻿]/g, "")
    .replace(/[^\x09\x0a\x0d\x20-\x7e -ÿŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™]/g, "");
}

class Writer {
  doc: jsPDF;
  y = TOP;
  constructor() {
    this.doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  }
  font(style: Style, size: number, color = INK) {
    this.doc.setFont("helvetica", style);
    this.doc.setFontSize(size);
    this.doc.setTextColor(color);
  }
  /** Width as drawn: without kerning, because the text is written without kerning adjustments. */
  width(text: string, style: Style, size: number) {
    this.doc.setFont("helvetica", style);
    this.doc.setFontSize(size);
    const unit = (this.doc.getStringUnitWidth as (t: string, o?: Record<string, unknown>) => number)(pdfSafe(text), { doKerning: false });
    return (unit * size) / this.doc.internal.scaleFactor;
  }
  text(text: string, x: number, y: number, opts?: { align?: "left" | "right" }) {
    this.doc.text(pdfSafe(text), x, y, { align: opts?.align ?? "left", baseline: "alphabetic" });
  }
  /** Starts a new page when fewer than `needed` points remain. */
  ensure(needed: number) {
    if (this.y + needed > BOTTOM) {
      this.doc.addPage("a4", "portrait");
      this.y = TOP + 6;
    }
  }
  /** Lays out styled runs over several lines; returns the lines as lists of positioned words. */
  wrap(runs: CvInline[], size: number, maxWidth: number, baseStyle: Style = "normal"): Array<Array<{ text: string; style: Style; x: number; spaceBefore: boolean }>> {
    const words: Array<{ text: string; style: Style }> = [];
    for (const run of runs) {
      const style: Style = run.bold ? (baseStyle === "italic" ? "bolditalic" : "bold") : baseStyle;
      const parts = pdfSafe(run.text).split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) words.push({ text: " ", style });
        else words.push({ text: part, style });
      }
    }
    const lines: Array<Array<{ text: string; style: Style; x: number; spaceBefore: boolean }>> = [[]];
    let x = 0;
    let pendingSpace = false;
    for (const w of words) {
      const line = lines[lines.length - 1];
      if (w.text === " ") {
        if (line.length) {
          x += this.width(" ", w.style, size);
          pendingSpace = true;
        }
        continue;
      }
      const ww = this.width(w.text, w.style, size);
      if (x + ww > maxWidth && line.length) {
        lines.push([]);
        x = 0;
        pendingSpace = false;
      }
      lines[lines.length - 1].push({ text: w.text, style: w.style, x, spaceBefore: pendingSpace });
      pendingSpace = false;
      x += ww;
    }
    return lines.filter((l) => l.length);
  }
  /** Draws wrapped runs starting at baseline `this.y`; advances `this.y` past the last line. */
  paragraph(runs: CvInline[], x: number, size: number, maxWidth: number, lineHeight: number, color = INK, baseStyle: Style = "normal") {
    const lines = this.wrap(runs, size, maxWidth, baseStyle);
    for (const [i, line] of lines.entries()) {
      if (i > 0) {
        this.ensure(lineHeight);
        this.y += lineHeight;
      }
      // Each word is placed at its own measured position (viewers use slightly different Helvetica widths, so
      // long strings would drift and swallow the space before a bold word), and keeps a real trailing space so
      // text extraction (copy-paste, applicant tracking systems) reads "Java, Spring Boot", not "Java,Spring".
      for (const [j, w] of line.entries()) {
        const next = line[j + 1];
        this.font(w.style, size, color);
        this.text(w.text + (next?.spaceBefore ? " " : ""), x + w.x, this.y);
      }
    }
    return lines.length;
  }
}

// ---------------------------------------------------------------------------------------------- header

function icon(w: Writer, kind: CvContact["kind"], x: number, baseline: number) {
  const d = w.doc;
  const s = 6.2;
  const top = baseline - s + 0.6;
  d.setDrawColor(INK);
  d.setFillColor(INK);
  d.setLineWidth(0.7);
  switch (kind) {
    case "phone":
      d.roundedRect(x + 1.2, top, s - 2.4, s, 0.8, 0.8, "F");
      d.setFillColor("#ffffff");
      d.rect(x + 1.9, top + 0.9, s - 3.8, s - 2.6, "F");
      d.setFillColor(INK);
      break;
    case "email":
      d.rect(x, top + 1, s + 1, s - 1.6, "S");
      d.line(x, top + 1, x + (s + 1) / 2, top + s / 2 + 0.4);
      d.line(x + s + 1, top + 1, x + (s + 1) / 2, top + s / 2 + 0.4);
      break;
    case "web":
      d.triangle(x - 0.2, top + 2.8, x + s / 2 + 0.3, top, x + s + 0.8, top + 2.8, "F");
      d.rect(x + 0.9, top + 2.7, s - 1.4, s - 2.7, "F");
      break;
    case "linkedin":
      d.roundedRect(x, top, s, s, 0.9, 0.9, "F");
      d.setFont("helvetica", "bold");
      d.setFontSize(4.6);
      d.setTextColor("#ffffff");
      d.text("in", x + 1.05, top + s - 1.35);
      break;
    case "location":
      d.circle(x + s / 2, top + 2.3, 2, "F");
      d.triangle(x + s / 2 - 1.8, top + 3.2, x + s / 2 + 1.8, top + 3.2, x + s / 2, top + s, "F");
      break;
    default:
      d.circle(x + s / 2, top + s / 2, 1.6, "F");
  }
}

function header(w: Writer, cv: CvDocument, photo: { dataUrl: string; format: "JPEG" | "PNG"; width: number; height: number } | null) {
  const textRight = photo ? 486 : RIGHT;
  if (photo) {
    const boxW = 66;
    const boxH = 88;
    const scale = Math.min(boxW / photo.width, boxH / photo.height);
    const pw = photo.width * scale;
    const ph = photo.height * scale;
    w.doc.addImage(photo.dataUrl, photo.format, RIGHT + 1 - pw, 8, pw, ph, undefined, "FAST");
  }
  w.font("bold", 14, INK);
  w.text(cv.name || "", 35.3, 29);
  let y = 29;
  if (cv.headline) {
    w.font("bold", 8, INK);
    const lines = w.wrap([{ text: cv.headline.toUpperCase(), bold: true }], 8, textRight - 36);
    for (const line of lines) {
      y += 11.5;
      w.font("bold", 8, INK);
      w.text(line.map((word, i) => (i > 0 && word.spaceBefore ? " " : "") + word.text).join(""), 35.3 + line[0].x, y);
    }
  }
  if (cv.contacts.length) {
    y += 17;
    let x = 35.3;
    for (const c of cv.contacts) {
      const label = pdfSafe(c.text);
      const tw = w.width(label, "bold", 7);
      if (x + 9 + tw > textRight && x > 36) {
        x = 35.3;
        y += 11;
      }
      icon(w, c.kind, x, y);
      const tx = x + 9.5;
      const link = c.kind === "web" || c.kind === "linkedin";
      w.font("bold", 7, link ? LINK : INK);
      w.text(label, tx, y);
      if (link && c.url) {
        w.doc.setDrawColor(LINK);
        w.doc.setLineWidth(0.6);
        w.doc.line(tx, y + 1.2, tx + tw, y + 1.2);
        w.doc.link(tx, y - 7, tw, 9, { url: c.url });
      } else if (c.kind === "email" && c.url) {
        w.doc.link(tx, y - 7, tw, 9, { url: c.url });
      }
      x = tx + tw + 16;
    }
  }
  w.y = Math.max(y + 22, photo ? 100 : y + 22);
}

// ---------------------------------------------------------------------------------------------- sections

function sectionTitle(w: Writer, title: string, first: boolean) {
  w.ensure(60);
  w.y += first ? 6 : 30;
  w.font("bold", 14, TITLE_INK);
  const text = pdfSafe(title.toUpperCase());
  w.text(text, LEFT, w.y);
  const end = LEFT + w.width(text, "bold", 14) + 6;
  w.doc.setDrawColor("#000000");
  w.doc.setLineWidth(0.72);
  if (end < RIGHT - 10) w.doc.line(end, w.y - 4, RIGHT, w.y - 4);
  w.y += 12;
}

function bullets(w: Writer, items: CvInline[][], opts: { dotX: number; textX: number; size: number; lineHeight: number; gap: number }) {
  for (const item of items) {
    w.ensure(opts.lineHeight + 2);
    w.y += opts.gap;
    w.font("normal", opts.size, INK);
    w.text("•", opts.dotX, w.y);
    w.paragraph(item, opts.textX, opts.size, RIGHT - opts.textX, opts.lineHeight);
  }
}

function experienceEntry(w: Writer, block: Extract<CvBlock, { type: "entry" }>, first: boolean) {
  const [company = "", role = "", place = "", dates = ""] = block.parts;
  w.ensure(60);
  w.y += first ? 8 : 24;
  w.font("bold", 11, INK);
  w.text(company.toUpperCase(), LEFT, w.y);
  if (place) {
    w.font("italic", 10, "#000000");
    w.text(place, RIGHT, w.y, { align: "right" });
  }
  if (role || dates) {
    w.y += 12.5;
    if (role) {
      w.font("bold", 9, ROLE_INK);
      w.text(role, LEFT, w.y);
    }
    if (dates) {
      w.font("italic", 9, DATE_INK);
      w.text(dates, RIGHT, w.y, { align: "right" });
    }
  }
  w.y += 4;
  for (const line of block.body) {
    w.y += 12;
    w.paragraph(line, LEFT, 9, RIGHT - LEFT, 11);
  }
  bullets(w, block.bullets, { dotX: LEFT, textX: 46.5, size: 9, lineHeight: 10.8, gap: 14.8 });
}

function educationEntry(w: Writer, block: Extract<CvBlock, { type: "entry" }>, first: boolean) {
  const [year = "", title = "", extra = ""] = block.parts;
  w.ensure(36);
  w.y += first ? 10 : 20;
  w.font("italic", 10, "#111111");
  w.text(year, 37, w.y + 3);
  w.font("bold", 10, INK);
  w.paragraph([{ text: [title, extra].filter(Boolean).join(" | "), bold: true }], 108.4, 10, RIGHT - 108.4, 12);
  for (const line of block.body) {
    w.y += 12;
    w.paragraph(line, 108.4, 10, RIGHT - 108.4, 12);
  }
  if (block.bullets.length) bullets(w, block.bullets, { dotX: 108.4, textX: 118, size: 9.5, lineHeight: 11.5, gap: 12.5 });
}

function columns(w: Writer, items: CvInline[][], count: number, size: number, rowGap: number) {
  const colW = (RIGHT - 40) / count;
  for (let i = 0; i < items.length; i += count) {
    w.ensure(rowGap);
    w.y += i === 0 ? 8 : rowGap;
    const row = items.slice(i, i + count);
    let tallest = 1;
    const startY = w.y;
    for (const [j, item] of row.entries()) {
      w.y = startY;
      const lines = w.paragraph(item, 40 + j * colW, size, colW - 12, size + 2.5);
      tallest = Math.max(tallest, lines);
    }
    w.y = startY + (tallest - 1) * (size + 2.5);
  }
}

function renderSection(w: Writer, section: CvSection, firstSection: boolean) {
  if (section.title) sectionTitle(w, section.title, firstSection);
  const blocks = section.blocks;
  let firstEntry = true;
  for (const block of blocks) {
    if (block.type === "entry") {
      if (section.kind === "education") educationEntry(w, block, firstEntry);
      else experienceEntry(w, block, firstEntry);
      firstEntry = false;
      continue;
    }
    if (block.type === "paragraph") {
      w.ensure(14);
      w.y += 8;
      w.paragraph(block.text, LEFT, 9.5, RIGHT - LEFT, 12.2);
      w.y += 2;
      continue;
    }
    // Bullet lists, laid out by section type like the reference CV.
    if (section.kind === "languages") columns(w, block.items, 3, 8, 14);
    else if (section.kind === "personal") columns(w, block.items, 2, 8.5, 20);
    else if (section.kind === "skills") bullets(w, block.items, { dotX: 40, textX: 52, size: 9.8, lineHeight: 12, gap: 16 });
    else if (section.kind === "interests") bullets(w, block.items, { dotX: 35, textX: 47, size: 9.2, lineHeight: 11, gap: 12 });
    else bullets(w, block.items, { dotX: LEFT, textX: 46.5, size: 9, lineHeight: 10.8, gap: 14.8 });
    firstEntry = false;
  }
}

function photoInfo(doc: jsPDF, photo: CvPhoto | null) {
  if (!photo) return null;
  const base64 = Buffer.from(photo.data).toString("base64");
  const dataUrl = `data:${photo.mime};base64,${base64}`;
  try {
    const props = doc.getImageProperties(dataUrl);
    return { dataUrl, format: photo.mime === "image/png" ? ("PNG" as const) : ("JPEG" as const), width: props.width, height: props.height };
  } catch {
    return null;
  }
}

/** Builds the PDF of a CV written in the CV Markdown format. */
export function renderCvPdf(markdown: string, options: { photo?: CvPhoto | null; title?: string } = {}): Uint8Array {
  const cv = parseCvMarkdown(markdown);
  const w = new Writer();
  w.doc.setProperties({ title: options.title ?? `${cv.name || "CV"}`, subject: "Curriculum vitae", creator: cv.name || "CV", author: cv.name || "" });
  header(w, cv, photoInfo(w.doc, options.photo ?? null));
  cv.sections.forEach((section, i) => renderSection(w, section, i === 0));
  return new Uint8Array(w.doc.output("arraybuffer"));
}

/** A file name such as "Abderrahmane OUHNA - CV - Company - EN.pdf". */
export function cvPdfFileName(markdown: string, company?: string | null): string {
  const cv = parseCvMarkdown(markdown);
  const parts = [cv.name || "CV", "CV", company?.trim() || null, cv.language.toUpperCase()].filter(Boolean) as string[];
  return `${parts.join(" - ").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()}.pdf`;
}

export { plainText };
