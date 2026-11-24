/**
 * The CV Markdown format shared by the master CV, the tailored CVs written by Claude and the PDF renderer.
 * It mirrors a simple, standard one-column CV:
 *
 *   # First LAST
 *   HEADLINE IN CAPITALS
 *   +212 600 000 000 | name@example.com | example.com | linkedin.com/in/handle
 *
 *   ## Profile
 *   Two or three lines.
 *
 *   ## Professional Experience
 *   ### COMPANY | Job title | City, Country | Mar. 2024 – Present
 *   - **Project:** what was built and the outcome.
 *   - **Technologies:** Java, Spring Boot, Angular.
 *
 *   ## Education
 *   ### 2022 | Master's Degree (School)
 *   Programme name **(Honors)**
 *
 *   ## Technical Skills / ## Language Skills / ## Personal Skills / ## Hobbies & Interests
 *   - **Label:** values
 *
 * The parser is tolerant: it also reads the older "### Title, Company (start - end)" headings and any
 * reasonable Markdown, so a hand-edited CV never breaks the PDF.
 */

export interface CvInline {
  text: string;
  bold: boolean;
}

export type CvContactKind = "phone" | "email" | "web" | "linkedin" | "location" | "other";

export interface CvContact {
  kind: CvContactKind;
  text: string;
  url: string | null;
}

export type CvBlock =
  | { type: "entry"; parts: string[]; body: CvInline[][]; bullets: CvInline[][] }
  | { type: "paragraph"; text: CvInline[] }
  | { type: "bullets"; items: CvInline[][] };

export type CvSectionKind = "summary" | "experience" | "education" | "skills" | "languages" | "personal" | "interests" | "generic";

export interface CvSection {
  title: string;
  kind: CvSectionKind;
  blocks: CvBlock[];
}

export interface CvDocument {
  name: string;
  headline: string | null;
  contacts: CvContact[];
  sections: CvSection[];
  /** "fr" when the section titles are French, otherwise "en". */
  language: "en" | "fr";
}

const SECTION_KINDS: Array<[CvSectionKind, RegExp]> = [
  ["summary", /^(profile|summary|about|professional summary|profil|résumé|resume|à propos|a propos)\b/i],
  ["experience", /(experience|expérience|employment|work history|parcours)/i],
  ["education", /(education|formation|études|etudes|diplômes|diplomes|academic)/i],
  ["languages", /(language|langue|linguistique)/i],
  ["skills", /(skill|compétence|competence|technolog|stack|expertise)/i],
  ["interests", /(hobbies|interests|loisirs|intérêts|interets|centres d)/i],
];

function sectionKind(title: string): CvSectionKind {
  if (/(personal|personnel|soft skills|savoir-être|savoir-etre|qualités|qualites)/i.test(title)) return "personal";
  for (const [kind, re] of SECTION_KINDS) if (re.test(title)) return kind;
  return "generic";
}

/** Splits "**bold** normal" into styled runs; removes other Markdown marks. */
export function parseInline(raw: string): CvInline[] {
  const text = raw
    .replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1") // [label](url) -> label
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1$2") // *italic* -> italic
    .replace(/__([^_]+)__/g, "**$1**");
  const out: CvInline[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false });
  return out.filter((r) => r.text.length > 0);
}

export function plainText(runs: CvInline[]): string {
  return runs.map((r) => r.text).join("");
}

function classifyContact(item: string): CvContact {
  const text = item.replace(/^\s*(tel|tél|phone|email|e-mail|web|site|linkedin)\s*:\s*/i, "").trim();
  if (/@/.test(text) && !/\s/.test(text)) return { kind: "email", text, url: `mailto:${text}` };
  if (/linkedin/i.test(text) || /^in\//i.test(text)) {
    const handle = text.replace(/^https?:\/\//i, "").replace(/^(www\.)?linkedin\.com\/in\//i, "").replace(/^in\//i, "").replace(/\/$/, "");
    return { kind: "linkedin", text: handle, url: `https://www.linkedin.com/in/${handle}` };
  }
  if (/^\+?[\d\s().-]{7,}$/.test(text)) return { kind: "phone", text, url: `tel:${text.replace(/[^\d+]/g, "")}` };
  if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(text)) {
    const bare = text.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    return { kind: "web", text: bare, url: `https://${bare}` };
  }
  return { kind: /,/.test(text) && text.length < 60 ? "location" : "other", text, url: null };
}

function looksLikeContacts(line: string): boolean {
  return /@/.test(line) || /\|/.test(line) || /\+\d{6,}/.test(line.replace(/\s/g, "")) || /linkedin/i.test(line);
}

/** "### Title, Company (start - end)" (older tailored CVs) -> [company, title, "", dates]. */
function legacyEntryParts(heading: string): string[] {
  const m = heading.match(/^(.*?)\s*\(([^()]*\d[^()]*)\)\s*$/);
  const main = (m ? m[1] : heading).trim();
  const dates = m ? m[2].trim() : "";
  const sep = main.match(/^(.*?)\s*(?:,| at | chez | @ | – | - )\s*(.+)$/i);
  if (sep) return [sep[2].trim(), sep[1].trim(), "", dates];
  return [main, "", "", dates];
}

export function parseCvMarkdown(markdown: string): CvDocument {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const doc: CvDocument = { name: "", headline: null, contacts: [], sections: [], language: "en" };
  let section: CvSection | null = null;
  let entry: Extract<CvBlock, { type: "entry" }> | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = parseInline(paragraph.join(" ").replace(/\s+/g, " ").trim());
    paragraph = [];
    if (!text.length) return;
    if (entry) entry.body.push(text);
    else if (section) section.blocks.push({ type: "paragraph", text });
  };
  const ensureSection = () => {
    if (!section) {
      section = { title: "", kind: "generic", blocks: [] };
      doc.sections.push(section);
    }
    return section;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      continue;
    }
    if (/^#\s+/.test(line) && !doc.name) {
      doc.name = line.replace(/^#\s+/, "").replace(/\*\*/g, "").trim();
      continue;
    }
    if (/^##\s+/.test(line)) {
      flushParagraph();
      entry = null;
      const title = line.replace(/^##\s+/, "").replace(/\*\*/g, "").trim();
      section = { title, kind: sectionKind(title), blocks: [] };
      doc.sections.push(section);
      continue;
    }
    if (/^###\s+/.test(line)) {
      flushParagraph();
      const heading = line.replace(/^###\s+/, "").replace(/\*\*/g, "").trim();
      const parts = heading.includes("|") ? heading.split("|").map((p) => p.trim()) : legacyEntryParts(heading);
      entry = { type: "entry", parts, body: [], bullets: [] };
      ensureSection().blocks.push(entry);
      continue;
    }
    if (!section) {
      // Header lines between the name and the first section.
      const cleaned = line.replace(/^[*_]+|[*_]+$/g, "").trim();
      if (looksLikeContacts(cleaned)) {
        for (const item of cleaned.split(/\s*[|·•]\s*/).map((s) => s.trim()).filter(Boolean)) doc.contacts.push(classifyContact(item));
      } else if (!doc.headline) {
        doc.headline = cleaned.replace(/\*\*/g, "");
      } else {
        paragraph.push(cleaned);
      }
      continue;
    }
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      const runs = parseInline(bullet[1]);
      if (entry) entry.bullets.push(runs);
      else {
        const current = ensureSection();
        const last = current.blocks.at(-1);
        if (last?.type === "bullets") last.items.push(runs);
        else current.blocks.push({ type: "bullets", items: [runs] });
      }
      continue;
    }
    paragraph.push(line);
  }
  flushParagraph();
  const titles = doc.sections.map((s) => s.title).join(" ");
  doc.language = /(expérience|formation|compétences|langues|loisirs|profil\b)/i.test(titles) ? "fr" : "en";
  return doc;
}

/** True when the text follows the CV format closely enough for a clean PDF (a name and at least one section). */
export function isStructuredCv(markdown: string): boolean {
  const doc = parseCvMarkdown(markdown);
  return Boolean(doc.name) && doc.sections.filter((s) => s.title).length >= 2;
}
