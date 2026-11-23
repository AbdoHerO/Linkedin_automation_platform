import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import type { ImagePalette, ImageTemplateKind } from "@/prompts/post-image";

import { rtlTextSvg, svgDataUri } from "./rtl-text";

/**
 * Built-in post image templates, rendered on the server with next/og (Satori) — no external service, no cost.
 * 1200×1200 PNG (square shows large in the LinkedIn feed). Fonts are OFL files in public/fonts (copied into the
 * production image with the rest of /public).
 *
 * Satori shapes Arabic letters but lays words out left to right, so right-to-left text is rendered word by word
 * in a reversed flex row (`RtlText`), which also wraps lines in the right order.
 */
export const IMAGE_SIZE = 1200;
const PADDING = 96;
const CONTENT_WIDTH = IMAGE_SIZE - 2 * PADDING;

const PALETTES: Record<ImagePalette, { bg: string; fg: string; muted: string; accent: string; line: string; tile: string }> = {
  dark: { bg: "#0B1220", fg: "#F3F1EC", muted: "#9AA7BD", accent: "#4C9AFF", line: "#1F2B44", tile: "#0A66C2" },
  light: { bg: "#F7F7F8", fg: "#111318", muted: "#5B6474", accent: "#0A66C2", line: "#E3E6EB", tile: "#0A66C2" },
  blue: { bg: "#0A66C2", fg: "#FFFFFF", muted: "#CFE1F7", accent: "#FFFFFF", line: "#2F7FD1", tile: "#0B1220" },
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
async function fonts() {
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

/** Font size that keeps a line of `text` readable within the card. */
function fit(text: string, max: number, min: number, perChar: number) {
  return Math.round(Math.max(min, Math.min(max, max - (text.length - 20) * perChar)));
}

function Text({ text, size, weight, color, rtl, lineHeight = 1.12, maxWidth = CONTENT_WIDTH }: { text: string; size: number; weight: 500 | 700 | 900; color: string; rtl: boolean; lineHeight?: number; maxWidth?: number }) {
  if (!rtl) {
    return <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: weight, fontSize: size, color, lineHeight, letterSpacing: size > 60 ? -1.5 : 0 }}>{text}</div>;
  }
  // Arabic/Darija: drawn as vector paths with real shaping and right-to-left word order (see rtl-text.ts).
  const { svg, width, height } = rtlTextSvg(text, { size, color, weight: weight === 500 ? 500 : 700, maxWidth, lineHeight: 1.45 });
  // eslint-disable-next-line @next/next/no-img-element -- rendered by Satori, not a page image
  return <img src={svgDataUri(svg)} width={width} height={height} alt="" />;
}

function Footer({ input, c }: { input: TemplateInput; c: (typeof PALETTES)[ImagePalette] }) {
  const initials = input.authorName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 22, flexDirection: input.rtl ? "row-reverse" : "row" }}>
      <div style={{ display: "flex", width: 72, height: 72, borderRadius: 18, background: c.tile, color: "#FFFFFF", alignItems: "center", justifyContent: "center", fontFamily: "Archivo", fontWeight: 900, fontSize: 30 }}>
        {initials || "in"}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: input.rtl ? "flex-end" : "flex-start" }}>
        <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 700, fontSize: 32, color: c.fg }}>{input.authorName}</div>
        {input.authorHandle ? <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 500, fontSize: 26, color: c.muted }}>{input.authorHandle}</div> : null}
      </div>
    </div>
  );
}

function Body({ input, c }: { input: TemplateInput; c: (typeof PALETTES)[ImagePalette] }) {
  const align = input.rtl ? "flex-end" : "flex-start";
  const eyebrow = input.eyebrow ? (
    <div style={{ display: "flex", alignSelf: align }}>
      <Text text={input.rtl ? input.eyebrow : input.eyebrow.toUpperCase()} size={30} weight={700} color={c.accent} rtl={input.rtl} />
    </div>
  ) : null;

  switch (input.template) {
    case "stat":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 28, alignItems: align }}>
          {eyebrow}
          <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 900, fontSize: fit(input.number, 300, 170, 14), color: c.accent, lineHeight: 1, letterSpacing: -6 }}>{input.number}</div>
          <Text text={input.headline} size={fit(input.headline, 66, 46, 0.5)} weight={900} color={c.fg} rtl={input.rtl} />
          {input.caption ? <Text text={input.caption} size={36} weight={500} color={c.muted} rtl={input.rtl} lineHeight={1.3} /> : null}
        </div>
      );
    case "list":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 40, alignItems: align, width: "100%" }}>
          {eyebrow}
          <Text text={input.headline} size={fit(input.headline, 72, 50, 0.6)} weight={900} color={c.fg} rtl={input.rtl} />
          <div style={{ display: "flex", flexDirection: "column", gap: 26, width: "100%" }}>
            {input.items.slice(0, 4).map((item, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 26, flexDirection: input.rtl ? "row-reverse" : "row" }}>
                <div style={{ display: "flex", width: 64, height: 64, minWidth: 64, borderRadius: 32, background: c.accent, color: c.bg, alignItems: "center", justifyContent: "center", fontFamily: "Archivo", fontWeight: 900, fontSize: 32 }}>
                  {i + 1}
                </div>
                <div style={{ display: "flex", flex: 1, justifyContent: align }}>
                  <Text text={item} size={fit(item, 44, 34, 0.4)} weight={700} color={c.fg} rtl={input.rtl} lineHeight={1.2} maxWidth={CONTENT_WIDTH - 90} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case "quote":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 24, alignItems: align }}>
          <div style={{ display: "flex", fontFamily: "Archivo", fontWeight: 900, fontSize: 220, color: c.accent, lineHeight: 0.8, height: 140 }}>{input.rtl ? "”" : "“"}</div>
          <Text text={input.headline} size={fit(input.headline, 82, 54, 0.55)} weight={900} color={c.fg} rtl={input.rtl} />
          {input.caption ? <Text text={input.caption} size={36} weight={500} color={c.muted} rtl={input.rtl} lineHeight={1.3} /> : null}
        </div>
      );
    case "title":
    default:
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 30, alignItems: align }}>
          {eyebrow}
          <Text text={input.headline} size={fit(input.headline, 96, 60, 0.7)} weight={900} color={c.fg} rtl={input.rtl} />
          {input.caption ? <Text text={input.caption} size={40} weight={500} color={c.muted} rtl={input.rtl} lineHeight={1.3} /> : null}
        </div>
      );
  }
}

export async function renderTemplateImage(input: TemplateInput): Promise<Buffer> {
  const c = PALETTES[input.palette] ?? PALETTES.dark;
  const res = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: c.bg, padding: PADDING, flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", width: 120, height: 10, borderRadius: 5, background: c.accent, alignSelf: input.rtl ? "flex-end" : "flex-start" }} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: input.rtl ? "flex-end" : "flex-start" }}>
          <Body input={input} c={c} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
          <div style={{ display: "flex", height: 2, background: c.line, width: "100%" }} />
          <div style={{ display: "flex", justifyContent: input.rtl ? "flex-end" : "flex-start" }}>
            <Footer input={input} c={c} />
          </div>
        </div>
      </div>
    ),
    { width: IMAGE_SIZE, height: IMAGE_SIZE, fonts: await fonts() },
  );
  return Buffer.from(await res.arrayBuffer());
}
