import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import type { ImagePalette, ImageTemplateKind } from "@/prompts/post-image";

import { rtlTextSvg, svgDataUri } from "./rtl-text";

/**
 * Built-in post images, rendered on the server with next/og (Satori): no external service, no cost.
 * 1200×1200 PNG (a square shows large in the LinkedIn feed). Fonts are OFL files in public/fonts.
 *
 * Design ("aurora"): a deep or paper background with soft colour glows, an abstract glossy orb with rings, glass
 * cards, an accent on the key words of the headline and a discreet author line. Each palette has three colour
 * variants picked from the headline, so a series of posts does not repeat the same image.
 *
 * Satori shapes Arabic letters but lays words out left to right, so right-to-left text is drawn as vector paths
 * (`rtlTextSvg`), which also wraps lines in the right order.
 */
export const IMAGE_SIZE = 1200;
const PADDING = 88;
const CONTENT_WIDTH = IMAGE_SIZE - 2 * PADDING;

interface Theme {
  /** Background (a colour or a CSS gradient). */
  bg: string;
  fg: string;
  muted: string;
  /** Accent for highlighted words, numbers and labels. */
  accent: string;
  /** Three glow colours, from the main one to the secondary ones. */
  glows: [string, string, string];
  glowOpacity: number;
  card: string;
  cardBorder: string;
  /** Badge gradient (numbers in lists, avatar). */
  badge: [string, string];
  badgeText: string;
  /** Grid lines or dots drawn over the background. */
  pattern: string;
  dark: boolean;
}

const VARIANTS: Record<ImagePalette, Theme[]> = {
  dark: [
    { bg: "#070A14", fg: "#F5F7FB", muted: "#A3ADC2", accent: "#8EA8FF", glows: ["#5B5BF7", "#2563EB", "#22D3EE"], glowOpacity: 0.55, card: "rgba(255,255,255,0.055)", cardBorder: "rgba(255,255,255,0.12)", badge: ["#6D5BFF", "#22D3EE"], badgeText: "#FFFFFF", pattern: "rgba(255,255,255,0.05)", dark: true },
    { bg: "#05100F", fg: "#F2FBF8", muted: "#9DB8B0", accent: "#5EEAD4", glows: ["#10B981", "#0EA5E9", "#A3E635"], glowOpacity: 0.5, card: "rgba(255,255,255,0.05)", cardBorder: "rgba(255,255,255,0.11)", badge: ["#10B981", "#0EA5E9"], badgeText: "#FFFFFF", pattern: "rgba(255,255,255,0.045)", dark: true },
    { bg: "#0E0814", fg: "#FBF6FA", muted: "#BDA9BC", accent: "#FDA4AF", glows: ["#F43F5E", "#8B5CF6", "#F59E0B"], glowOpacity: 0.5, card: "rgba(255,255,255,0.055)", cardBorder: "rgba(255,255,255,0.12)", badge: ["#F43F5E", "#F59E0B"], badgeText: "#FFFFFF", pattern: "rgba(255,255,255,0.045)", dark: true },
  ],
  light: [
    { bg: "#F6F4EF", fg: "#0B0F19", muted: "#4B5563", accent: "#4338CA", glows: ["#A5B4FC", "#F9A8D4", "#67E8F9"], glowOpacity: 0.75, card: "rgba(255,255,255,0.72)", cardBorder: "rgba(15,23,42,0.08)", badge: ["#4F46E5", "#06B6D4"], badgeText: "#FFFFFF", pattern: "rgba(15,23,42,0.06)", dark: false },
    { bg: "#F3F6F2", fg: "#0A1410", muted: "#475A52", accent: "#047857", glows: ["#86EFAC", "#FDE68A", "#7DD3FC"], glowOpacity: 0.75, card: "rgba(255,255,255,0.74)", cardBorder: "rgba(10,20,16,0.08)", badge: ["#059669", "#0EA5E9"], badgeText: "#FFFFFF", pattern: "rgba(10,20,16,0.06)", dark: false },
    { bg: "#F8F3EE", fg: "#1A0F0A", muted: "#5F4B42", accent: "#C2410C", glows: ["#FDBA74", "#FDA4AF", "#C4B5FD"], glowOpacity: 0.75, card: "rgba(255,255,255,0.72)", cardBorder: "rgba(26,15,10,0.08)", badge: ["#EA580C", "#E11D48"], badgeText: "#FFFFFF", pattern: "rgba(26,15,10,0.06)", dark: false },
  ],
  blue: [
    { bg: "linear-gradient(140deg, #172554 0%, #1D4ED8 48%, #6D28D9 100%)", fg: "#FFFFFF", muted: "rgba(255,255,255,0.78)", accent: "#A5F3FC", glows: ["#38BDF8", "#A78BFA", "#F0ABFC"], glowOpacity: 0.55, card: "rgba(255,255,255,0.11)", cardBorder: "rgba(255,255,255,0.24)", badge: ["#FFFFFF", "#C7D2FE"], badgeText: "#1E1B4B", pattern: "rgba(255,255,255,0.07)", dark: true },
    { bg: "linear-gradient(140deg, #042F2E 0%, #0F766E 50%, #1D4ED8 100%)", fg: "#FFFFFF", muted: "rgba(255,255,255,0.8)", accent: "#FDE68A", glows: ["#2DD4BF", "#60A5FA", "#FDE68A"], glowOpacity: 0.5, card: "rgba(255,255,255,0.11)", cardBorder: "rgba(255,255,255,0.24)", badge: ["#FFFFFF", "#CCFBF1"], badgeText: "#042F2E", pattern: "rgba(255,255,255,0.07)", dark: true },
    { bg: "linear-gradient(140deg, #3B0764 0%, #7E22CE 45%, #DB2777 100%)", fg: "#FFFFFF", muted: "rgba(255,255,255,0.8)", accent: "#FBCFE8", glows: ["#F472B6", "#818CF8", "#FDBA74"], glowOpacity: 0.5, card: "rgba(255,255,255,0.11)", cardBorder: "rgba(255,255,255,0.24)", badge: ["#FFFFFF", "#FCE7F3"], badgeText: "#3B0764", pattern: "rgba(255,255,255,0.07)", dark: true },
  ],
};

export interface TemplateInput {
  template: ImageTemplateKind;
  palette: ImagePalette;
  eyebrow: string;
  headline: string;
  number: string;
  caption: string;
  items: string[];
  rtl: boolean;
  authorName: string;
  authorHandle: string | null;
}

let fontCache: Array<{ name: string; data: Buffer; weight: 500 | 700 | 900; style: "normal" }> | null = null;
export async function loadImageFonts() {
  if (fontCache) return fontCache;
  const dir = join(process.cwd(), "public", "fonts");
  const [black, bold, medium, arBold, arMedium] = await Promise.all([
    readFile(join(dir, "Archivo-w1000-900.ttf")),
    readFile(join(dir, "Archivo-w1000-700.ttf")),
    readFile(join(dir, "Archivo-w1000-500.ttf")),
    readFile(join(dir, "IBMPlexSansArabic-Bold.ttf")),
    readFile(join(dir, "IBMPlexSansArabic-Medium.ttf")),
  ]);
  fontCache = [
    { name: "Archivo", data: black, weight: 900, style: "normal" },
    { name: "Archivo", data: bold, weight: 700, style: "normal" },
    { name: "Archivo", data: medium, weight: 500, style: "normal" },
    { name: "PlexArabic", data: arBold, weight: 700, style: "normal" },
    { name: "PlexArabic", data: arMedium, weight: 500, style: "normal" },
  ];
  return fontCache;
}

/** Stable small hash, to pick a colour variant and a composition from the text. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The same colour at zero opacity, so a fading gradient never turns grey. */
function clear(hex: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}00` : "rgba(255,255,255,0)";
}

/** Font size that keeps `text` readable within the card. */
function fit(text: string, max: number, min: number, perChar: number) {
  return Math.round(Math.max(min, Math.min(max, max - (text.length - 20) * perChar)));
}

// --------------------------------------------------------------------------------------------------------------
// Decorations (SVG drawn by resvg inside Satori)
// --------------------------------------------------------------------------------------------------------------

function Svg({ svg, width, height, style }: { svg: string; width: number; height: number; style?: React.CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element -- rendered by Satori, not a page image
  return <img src={svgDataUri(svg)} width={width} height={height} alt="" style={style} />;
}

/** A fine grid that fades out from the top corner. */
function gridSvg(color: string, fromRight: boolean) {
  const step = 60;
  const lines: string[] = [];
  for (let x = 0; x <= IMAGE_SIZE; x += step) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${IMAGE_SIZE}"/>`);
  for (let y = 0; y <= IMAGE_SIZE; y += step) lines.push(`<line x1="0" y1="${y}" x2="${IMAGE_SIZE}" y2="${y}"/>`);
  const cx = fromRight ? "85%" : "15%";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" viewBox="0 0 ${IMAGE_SIZE} ${IMAGE_SIZE}">
<defs><radialGradient id="f" cx="${cx}" cy="8%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<mask id="m"><rect width="100%" height="100%" fill="url(#f)"/></mask></defs>
<g mask="url(#m)" stroke="${color}" stroke-width="1.2">${lines.join("")}</g></svg>`;
}

/** Concentric rings with a few dots on them, around the orb. */
function ringsSvg(size: number, color: string, accent: string) {
  const c = size / 2;
  const rings = [0.36, 0.46, 0.58]
    .map((r, i) => `<circle cx="${c}" cy="${c}" r="${(size * r).toFixed(1)}" fill="none" stroke="${color}" stroke-width="${i === 1 ? 2 : 1.4}" ${i === 2 ? 'stroke-dasharray="3 10"' : ""}/>`)
    .join("");
  const dot = (r: number, angle: number, d: number) => {
    const a = (angle * Math.PI) / 180;
    return `<circle cx="${(c + size * r * Math.cos(a)).toFixed(1)}" cy="${(c + size * r * Math.sin(a)).toFixed(1)}" r="${d}" fill="${accent}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rings}${dot(0.46, 250, 9)}${dot(0.58, 300, 6)}${dot(0.36, 340, 5)}</svg>`;
}

/** A glossy sphere: light from the top left, colour in the middle, shadow at the bottom right. */
function Orb({ size, theme, style }: { size: number; theme: Theme; style: React.CSSProperties }) {
  const [a, b, c] = theme.glows;
  return (
    <div style={{ display: "flex", position: "absolute", width: size, height: size, ...style }}>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: -size * 0.35,
          top: -size * 0.35,
          width: size * 1.7,
          height: size * 1.7,
          borderRadius: 9999,
          backgroundImage: `radial-gradient(circle at 50% 50%, ${a} 0%, ${clear(a)} 62%)`,
          opacity: theme.dark ? 0.45 : 0.35,
        }}
      />
      <Svg svg={ringsSvg(Math.round(size * 1.6), theme.pattern.replace(/[\d.]+\)$/, theme.dark ? "0.22)" : "0.18)"), theme.accent)} width={Math.round(size * 1.6)} height={Math.round(size * 1.6)} style={{ position: "absolute", left: -size * 0.3, top: -size * 0.3 }} />
      <div
        style={{
          display: "flex",
          width: size,
          height: size,
          borderRadius: 9999,
          backgroundImage: `radial-gradient(circle at 32% 28%, #FFFFFF 0%, ${c} 16%, ${a} 46%, ${b} 78%, ${theme.dark ? "#0B1020" : b} 100%)`,
          boxShadow: `0 40px 120px ${theme.dark ? "rgba(0,0,0,0.55)" : "rgba(15,23,42,0.18)"}`,
        }}
      />
    </div>
  );
}

function Background({ theme, flip }: { theme: Theme; flip: boolean }) {
  const [a, b, c] = theme.glows;
  const glow = (color: string, size: number, pos: React.CSSProperties, opacity: number) => (
    <div style={{ display: "flex", position: "absolute", width: size, height: size, borderRadius: 9999, backgroundImage: `radial-gradient(circle at 50% 50%, ${color} 0%, ${clear(color)} 68%)`, opacity, ...pos }} />
  );
  return (
    <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: IMAGE_SIZE, height: IMAGE_SIZE }}>
      {glow(a, 1100, flip ? { left: -380, top: -420 } : { right: -380, top: -420 }, theme.glowOpacity)}
      {glow(b, 900, flip ? { right: -360, bottom: -380 } : { left: -360, bottom: -380 }, theme.glowOpacity * 0.85)}
      {glow(c, 520, flip ? { right: 120, top: 260 } : { left: 140, top: 300 }, theme.glowOpacity * 0.45)}
      <Svg svg={gridSvg(theme.pattern, !flip)} width={IMAGE_SIZE} height={IMAGE_SIZE} style={{ position: "absolute", left: 0, top: 0 }} />
    </div>
  );
}

// --------------------------------------------------------------------------------------------------------------
// Text
// --------------------------------------------------------------------------------------------------------------

function RtlText({ text, size, weight, color, maxWidth = CONTENT_WIDTH }: { text: string; size: number; weight: 500 | 700 | 900; color: string; maxWidth?: number }) {
  const { svg, width, height } = rtlTextSvg(text, { size, color, weight: weight === 500 ? 500 : 700, maxWidth, lineHeight: 1.45 });
  return <Svg svg={svg} width={width} height={height} />;
}

function Text({ text, size, weight, color, rtl, lineHeight = 1.25, maxWidth = CONTENT_WIDTH }: { text: string; size: number; weight: 500 | 700 | 900; color: string; rtl: boolean; lineHeight?: number; maxWidth?: number }) {
  if (rtl) return <RtlText text={text} size={size} weight={weight} color={color} maxWidth={maxWidth} />;
  return <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: weight, fontSize: size, color, lineHeight, maxWidth }}>{text}</div>;
}

/** The headline with its last words in the accent colour (the words that carry the idea). */
function Headline({ text, size, theme, rtl, maxWidth = CONTENT_WIDTH }: { text: string; size: number; theme: Theme; rtl: boolean; maxWidth?: number }) {
  if (rtl) return <RtlText text={text} size={size} weight={900} color={theme.fg} maxWidth={maxWidth} />;
  const words = text.trim().split(/\s+/);
  const accentFrom = words.length <= 3 ? words.length : words.length - Math.min(3, Math.max(1, Math.round(words.length / 3)));
  return (
    <div style={{ display: "flex", flexWrap: "wrap", maxWidth, columnGap: Math.round(size * 0.26), rowGap: Math.round(size * 0.04) }}>
      {words.map((w, i) => (
        <div key={i} style={{ display: "flex", fontFamily: "Archivo", fontWeight: 900, fontSize: size, lineHeight: 1.06, letterSpacing: size > 70 ? -2.4 : -1.2, color: i >= accentFrom ? theme.accent : theme.fg }}>
          {w}
        </div>
      ))}
    </div>
  );
}

function Eyebrow({ text, theme, rtl }: { text: string; theme: Theme; rtl: boolean }) {
  if (!text) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 24px 12px 18px", borderRadius: 9999, background: theme.card, border: `1.5px solid ${theme.cardBorder}`, flexDirection: rtl ? "row-reverse" : "row" }}>
      <div style={{ display: "flex", width: 12, height: 12, borderRadius: 9999, backgroundImage: `linear-gradient(135deg, ${theme.badge[0]}, ${theme.badge[1]})` }} />
      {rtl ? (
        <RtlText text={text} size={24} weight={700} color={theme.fg} maxWidth={600} />
      ) : (
        <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 700, fontSize: 22, letterSpacing: 3.5, color: theme.fg }}>{text.toUpperCase()}</div>
      )}
    </div>
  );
}

function Footer({ input, theme }: { input: TemplateInput; theme: Theme }) {
  const initials = input.authorName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  // Vanity handles with long numbers ("name-7480b1153") look like noise on an image: keep the name only.
  const handle = input.authorHandle && !/\d{4,}/.test(input.authorHandle) ? `in/${input.authorHandle}` : null;
  const name = input.authorName
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", flexDirection: input.rtl ? "row-reverse" : "row" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, flexDirection: input.rtl ? "row-reverse" : "row" }}>
        <div style={{ display: "flex", width: 60, height: 60, borderRadius: 9999, backgroundImage: `linear-gradient(135deg, ${theme.badge[0]}, ${theme.badge[1]})`, color: theme.badgeText, alignItems: "center", justifyContent: "center", fontFamily: "Archivo", fontWeight: 900, fontSize: 22, letterSpacing: 0.5 }}>
          {initials || "in"}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: input.rtl ? "flex-end" : "flex-start" }}>
          <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 700, fontSize: 27, color: theme.fg }}>{name}</div>
          {handle ? <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 500, fontSize: 21, color: theme.muted }}>{handle}</div> : null}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        {[1, 0.5, 0.25].map((o, i) => (
          <div key={i} style={{ display: "flex", width: i === 0 ? 34 : 12, height: 12, borderRadius: 9999, background: theme.accent, opacity: o }} />
        ))}
      </div>
    </div>
  );
}

// --------------------------------------------------------------------------------------------------------------
// Layouts
// --------------------------------------------------------------------------------------------------------------

function Body({ input, theme }: { input: TemplateInput; theme: Theme }) {
  const align = input.rtl ? "flex-end" : "flex-start";
  const dir = input.rtl ? "row-reverse" : "row";

  switch (input.template) {
    case "stat":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 30, alignItems: align, width: "100%" }}>
          <Eyebrow text={input.eyebrow} theme={theme} rtl={input.rtl} />
          <div
            style={{
              display: "flex",
              fontFamily: "Archivo",
              fontWeight: 900,
              fontSize: fit(input.number, 290, 170, 14),
              lineHeight: 0.95,
              letterSpacing: -8,
              color: theme.accent,
            }}
          >
            {input.number}
          </div>
          <div style={{ display: "flex", width: 140, height: 8, borderRadius: 9999, backgroundImage: `linear-gradient(90deg, ${theme.badge[0]}, ${theme.badge[1]})` }} />
          <Headline text={input.headline} size={fit(input.headline, 66, 46, 0.5)} theme={theme} rtl={input.rtl} maxWidth={CONTENT_WIDTH - 60} />
          {input.caption ? <Text text={input.caption} size={32} weight={500} color={theme.muted} rtl={input.rtl} lineHeight={1.4} maxWidth={CONTENT_WIDTH - 140} /> : null}
        </div>
      );
    case "list": {
      const items = input.items.slice(0, 4);
      const itemSize = fit(items.reduce((m, s) => (s.length > m.length ? s : m), ""), 36, 28, 0.3);
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 34, alignItems: align, width: "100%" }}>
          <Eyebrow text={input.eyebrow} theme={theme} rtl={input.rtl} />
          <Headline text={input.headline} size={fit(input.headline, 68, 48, 0.55)} theme={theme} rtl={input.rtl} maxWidth={CONTENT_WIDTH - 40} />
          <div style={{ display: "flex", flexDirection: "column", gap: 16, width: "100%" }}>
            {items.map((item, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 24,
                  flexDirection: dir,
                  padding: "22px 28px",
                  borderRadius: 28,
                  background: theme.card,
                  border: `1.5px solid ${theme.cardBorder}`,
                  boxShadow: theme.dark ? "0 18px 40px rgba(0,0,0,0.25)" : "0 18px 40px rgba(15,23,42,0.07)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    width: 58,
                    height: 58,
                    minWidth: 58,
                    borderRadius: 18,
                    backgroundImage: `linear-gradient(135deg, ${theme.badge[0]}, ${theme.badge[1]})`,
                    color: theme.badgeText,
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: "Archivo",
                    fontWeight: 900,
                    fontSize: 24,
                  }}
                >
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div style={{ display: "flex", flex: 1, justifyContent: align }}>
                  <Text text={item} size={itemSize} weight={700} color={theme.fg} rtl={input.rtl} lineHeight={1.22} maxWidth={CONTENT_WIDTH - 140} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case "quote":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 34, alignItems: align, width: "100%" }}>
          <Svg
            svg={`<svg xmlns="http://www.w3.org/2000/svg" width="150" height="116" viewBox="0 0 150 116"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${theme.badge[0]}"/><stop offset="1" stop-color="${theme.badge[1]}"/></linearGradient></defs><path fill="url(#g)" d="M0 116V70C0 30 22 6 62 0l6 18C46 26 36 40 35 58h31v58H0zm84 0V70c0-40 22-64 62-70l4 18c-22 8-32 22-33 40h31v58H84z"/></svg>`}
            width={150}
            height={116}
            style={input.rtl ? { transform: "scaleX(-1)" } : undefined}
          />
          <Headline text={input.headline} size={fit(input.headline, 84, 54, 0.55)} theme={theme} rtl={input.rtl} maxWidth={CONTENT_WIDTH - 30} />
          {input.caption ? (
            <div style={{ display: "flex", alignItems: "center", gap: 18, flexDirection: dir }}>
              <div style={{ display: "flex", width: 56, height: 4, borderRadius: 9999, background: theme.accent }} />
              <Text text={input.caption} size={30} weight={500} color={theme.muted} rtl={input.rtl} lineHeight={1.4} maxWidth={CONTENT_WIDTH - 120} />
            </div>
          ) : null}
        </div>
      );
    case "title":
    default:
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 34, alignItems: align, width: "100%" }}>
          <Eyebrow text={input.eyebrow} theme={theme} rtl={input.rtl} />
          <Headline text={input.headline} size={fit(input.headline, 100, 62, 0.75)} theme={theme} rtl={input.rtl} maxWidth={CONTENT_WIDTH - 20} />
          {input.caption ? <Text text={input.caption} size={34} weight={500} color={theme.muted} rtl={input.rtl} lineHeight={1.4} maxWidth={CONTENT_WIDTH - 160} /> : null}
        </div>
      );
  }
}

/** Where the orb sits: out of the way of the text, a little different for each template. */
function orbPlacement(template: ImageTemplateKind, rtl: boolean, h: number): { size: number; style: React.CSSProperties } | null {
  const side = (offset: number) => (rtl ? { left: offset } : { right: offset });
  switch (template) {
    case "list":
      return { size: 230, style: { ...side(-60), top: -50 } };
    case "stat":
      return { size: 250, style: { ...side(-70), top: -60 - (h % 30) } };
    case "quote":
      return { size: 320, style: { ...side(-100), top: -100 } };
    default:
      return { size: 420, style: { ...side(-120), top: -110 } };
  }
}

export async function renderTemplateImage(input: TemplateInput): Promise<Buffer> {
  const h = hash(`${input.headline}|${input.template}`);
  const variants = VARIANTS[input.palette] ?? VARIANTS.dark;
  const theme = variants[h % variants.length]!;
  const flip = input.rtl ? (h & 8) === 0 : (h & 8) !== 0;
  const orb = orbPlacement(input.template, input.rtl, h);

  const res = new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: theme.bg, overflow: "hidden" }}>
        <Background theme={theme} flip={flip} />
        {orb ? <Orb size={orb.size} theme={theme} style={orb.style} /> : null}
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: IMAGE_SIZE, height: IMAGE_SIZE, padding: PADDING, flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", height: 8 }} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: input.rtl ? "flex-end" : "flex-start", width: "100%" }}>
            <Body input={input} theme={theme} />
          </div>
          <Footer input={input} theme={theme} />
        </div>
      </div>
    ),
    { width: IMAGE_SIZE, height: IMAGE_SIZE, fonts: await loadImageFonts() },
  );
  return Buffer.from(await res.arrayBuffer());
}
