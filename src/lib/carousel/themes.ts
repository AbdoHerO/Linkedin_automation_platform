/**
 * Carousel design templates. li-carousel: 1080x1350 (4:5) pages, a single accent colour, and type no
 * smaller than 28px because people read these on a phone at thumbnail size.
 * Pure data + helpers, safe in the browser and on the server.
 */

export const SLIDE_WIDTH = 1080;
export const SLIDE_HEIGHT = 1350;
export const MIN_FONT_PX = 28;

export const TEMPLATE_IDS = ["minimal-light", "bold-dark", "linkedin-blue", "warm-paper"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export interface TypeScale {
  coverHeadline: number;
  coverBody: number;
  headline: number;
  body: number;
  recapItem: number;
  /** Handle and slide number ("3/10"). */
  meta: number;
}

export interface CarouselTemplate {
  id: TemplateId;
  name: string;
  description: string;
  background: string;
  text: string;
  muted: string;
  /** Subtle surface used behind recap lists and the CTA block. */
  surface: string;
  defaultAccent: string;
  /** Text colour on top of an accent-filled block. */
  onAccent: string;
  headlineWeight: number;
  /** Cover layout: big left-aligned hook, centred hook, or hook on an accent band. */
  cover: "left" | "center" | "band";
  type: TypeScale;
}

const BASE_TYPE: TypeScale = { coverHeadline: 112, coverBody: 46, headline: 78, body: 46, recapItem: 42, meta: 30 };

export const TEMPLATES: Record<TemplateId, CarouselTemplate> = {
  "minimal-light": {
    id: "minimal-light",
    name: "Minimal light",
    description: "White page, near-black type, one accent for numbers and highlights.",
    background: "#FFFFFF",
    text: "#111827",
    muted: "#6B7280",
    surface: "#F3F4F6",
    defaultAccent: "#0A66C2",
    onAccent: "#FFFFFF",
    headlineWeight: 700,
    cover: "left",
    type: BASE_TYPE,
  },
  "bold-dark": {
    id: "bold-dark",
    name: "Bold dark",
    description: "Dark page, heavy type, a bright accent that pops on mobile.",
    background: "#0B0F19",
    text: "#F9FAFB",
    muted: "#9CA3AF",
    surface: "#1F2937",
    defaultAccent: "#F59E0B",
    onAccent: "#0B0F19",
    headlineWeight: 800,
    cover: "center",
    type: { ...BASE_TYPE, coverHeadline: 118, headline: 82 },
  },
  "linkedin-blue": {
    id: "linkedin-blue",
    name: "LinkedIn blue",
    description: "Light page with an accent band on the cover and the CTA.",
    background: "#F8FAFC",
    text: "#0F172A",
    muted: "#64748B",
    surface: "#E2E8F0",
    defaultAccent: "#0A66C2",
    onAccent: "#FFFFFF",
    headlineWeight: 700,
    cover: "band",
    type: BASE_TYPE,
  },
  "warm-paper": {
    id: "warm-paper",
    name: "Warm paper",
    description: "Off-white page and dark ink, calm and editorial.",
    background: "#FBF7F0",
    text: "#1C1917",
    muted: "#78716C",
    surface: "#F0E8DA",
    defaultAccent: "#C2410C",
    onAccent: "#FFFFFF",
    headlineWeight: 700,
    cover: "left",
    type: { ...BASE_TYPE, headline: 76 },
  },
};

export function isTemplateId(value: unknown): value is TemplateId {
  return typeof value === "string" && (TEMPLATE_IDS as readonly string[]).includes(value);
}

export function resolveTemplate(id: string | null | undefined): CarouselTemplate {
  return isTemplateId(id) ? TEMPLATES[id] : TEMPLATES["minimal-light"];
}

/** Design settings stored in Carousel.theme (JSON). One accent colour, optional logo and background image. */
export interface ThemeSettings {
  accent: string;
  logoAssetId: string | null;
  backgroundAssetId: string | null;
  /** 0-0.85 darkening/lightening veil over a background image so the type stays readable. */
  backgroundVeil: number;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_RE.test(value);
}

export function defaultThemeSettings(templateId: string | null | undefined): ThemeSettings {
  return { accent: resolveTemplate(templateId).defaultAccent, logoAssetId: null, backgroundAssetId: null, backgroundVeil: 0.6 };
}

/** Parses untrusted JSON into valid settings (falls back to the template defaults field by field). */
export function parseThemeSettings(json: unknown, templateId: string | null | undefined): ThemeSettings {
  const base = defaultThemeSettings(templateId);
  if (!json || typeof json !== "object" || Array.isArray(json)) return base;
  const raw = json as Record<string, unknown>;
  const id = (v: unknown) => (typeof v === "string" && /^[a-z0-9]{8,40}$/i.test(v) ? v : null);
  const veil = typeof raw.backgroundVeil === "number" && Number.isFinite(raw.backgroundVeil) ? raw.backgroundVeil : base.backgroundVeil;
  return {
    accent: isHexColor(raw.accent) ? raw.accent.toUpperCase() : base.accent,
    logoAssetId: id(raw.logoAssetId),
    backgroundAssetId: id(raw.backgroundAssetId),
    backgroundVeil: Math.min(0.85, Math.max(0, Math.round(veil * 100) / 100)),
  };
}

function channel(hex: string, offset: number): number {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG contrast ratio between two #RRGGBB colours (1-21). */
export function contrastRatio(a: string, b: string): number {
  if (!isHexColor(a) || !isHexColor(b)) return 1;
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/**
 * Shrinks a font size for longer copy so it still fits 1080x1350 — never below `floor`, and never
 * below the 28px readability minimum.
 */
export function fitFontSize(base: number, text: string, opts: { comfortableChars: number; floor: number }): number {
  const length = (text ?? "").trim().length;
  const floor = Math.max(MIN_FONT_PX, opts.floor);
  if (length <= opts.comfortableChars) return Math.max(base, floor);
  const scaled = Math.round(base * Math.sqrt(opts.comfortableChars / length));
  return Math.max(floor, Math.min(base, scaled));
}

/** Every size a template uses, for the ≥28px guarantee (unit-tested). */
export function allTypeSizes(template: CarouselTemplate): number[] {
  return Object.values(template.type);
}
