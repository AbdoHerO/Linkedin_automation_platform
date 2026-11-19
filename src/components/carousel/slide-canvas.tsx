/* eslint-disable @next/next/no-img-element -- slides are rasterised by html-to-image, which needs plain <img> elements */
import type { CSSProperties } from "react";

import { slideNumberLabel, type SlideCopy } from "@/lib/carousel/rules";
import { fitFontSize, SLIDE_HEIGHT, SLIDE_WIDTH, type CarouselTemplate, type ThemeSettings } from "@/lib/carousel/themes";

/**
 * One carousel slide at its real size (1080x1350). Inline styles only, so the browser preview and the
 * html-to-image PDF export render identically. Every slide carries the handle and "3/10"; every font
 * size is at least 28px (MIN_FONT_PX); one accent colour.
 */
export interface SlideCanvasProps {
  slide: SlideCopy;
  index: number;
  total: number;
  template: CarouselTemplate;
  theme: ThemeSettings;
  handle: string | null;
  rtl: boolean;
  lang?: string;
}

const PAD = 96;

function listLines(body: string): string[] {
  return body
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

export function SlideCanvas({ slide, index, total, template, theme, handle, rtl, lang }: SlideCanvasProps) {
  const accent = theme.accent;
  const isCover = slide.kind === "COVER";
  const band = isCover && template.cover === "band";
  const centered = isCover && template.cover === "center";
  const bgUrl = theme.backgroundAssetId ? `/api/assets/${theme.backgroundAssetId}` : null;
  const logoUrl = theme.logoAssetId ? `/api/assets/${theme.logoAssetId}` : null;
  const tracking = rtl ? 0 : "-0.02em";
  const fontFamily = rtl
    ? "var(--font-arabic), var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif"
    : "var(--font-geist-sans), var(--font-arabic), ui-sans-serif, system-ui, sans-serif";

  const headlineSize = isCover
    ? fitFontSize(template.type.coverHeadline, slide.headline, { comfortableChars: 26, floor: 72 })
    : fitFontSize(template.type.headline, slide.headline, { comfortableChars: 34, floor: 56 });
  const bodySize = isCover
    ? fitFontSize(template.type.coverBody, slide.body, { comfortableChars: 90, floor: 36 })
    : fitFontSize(template.type.body, slide.body, { comfortableChars: 150, floor: 36 });

  const root: CSSProperties = {
    position: "relative",
    width: SLIDE_WIDTH,
    height: SLIDE_HEIGHT,
    overflow: "hidden",
    boxSizing: "border-box",
    background: template.background,
    color: template.text,
    fontFamily,
  };
  const headline: CSSProperties = {
    margin: 0,
    fontSize: headlineSize,
    fontWeight: template.headlineWeight,
    lineHeight: rtl ? 1.3 : 1.08,
    letterSpacing: tracking,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  };
  const body: CSSProperties = {
    margin: 0,
    fontSize: bodySize,
    fontWeight: 400,
    lineHeight: rtl ? 1.6 : 1.38,
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  };

  let main: React.ReactNode;
  if (isCover) {
    main = band ? (
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ height: 560, display: "flex", alignItems: "flex-end" }}>
          <h1 style={{ ...headline, color: template.onAccent }}>{slide.headline}</h1>
        </div>
        {slide.body ? <p style={{ ...body, marginTop: 120, color: template.text }}>{slide.body}</p> : null}
      </div>
    ) : (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, textAlign: centered ? "center" : "start", alignItems: centered ? "center" : "stretch" }}>
        <h1 style={headline}>{slide.headline}</h1>
        <div style={{ width: 160, height: 14, borderRadius: 7, background: accent, margin: centered ? "56px auto" : "56px 0" }} />
        {slide.body ? <p style={{ ...body, color: template.muted }}>{slide.body}</p> : null}
      </div>
    );
  } else if (slide.kind === "RECAP") {
    const lines = listLines(slide.body);
    const itemSize = fitFontSize(template.type.recapItem, slide.body, { comfortableChars: 220, floor: 32 });
    main = (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
        <h2 style={{ ...headline, marginBottom: 56 }}>{slide.headline}</h2>
        <div style={{ background: template.surface, borderRadius: 36, padding: 56, display: "flex", flexDirection: "column", gap: 28 }}>
          {(lines.length ? lines : [slide.body]).map((line, i) => (
            <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 28 }}>
              <span style={{ flex: "0 0 auto", width: 22, height: 22, borderRadius: 6, background: accent, marginTop: Math.round(itemSize * 0.42) }} />
              <span style={{ ...body, fontSize: itemSize, fontWeight: 500 }}>{line}</span>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (slide.kind === "CTA") {
    main = (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
        <h2 style={{ ...headline, color: accent }}>{slide.headline}</h2>
        {slide.body ? <p style={{ ...body, marginTop: 48 }}>{slide.body}</p> : null}
        {handle ? (
          <div style={{ marginTop: 72, display: "inline-flex", alignSelf: "flex-start", padding: "20px 36px", borderRadius: 999, background: accent, color: template.onAccent, fontSize: 44, fontWeight: 600 }}>
            <span dir="ltr">{handle}</span>
          </div>
        ) : null}
      </div>
    );
  } else if (slide.kind === "STAKE") {
    const edge = rtl ? { borderRight: `14px solid ${accent}`, paddingRight: 56 } : { borderLeft: `14px solid ${accent}`, paddingLeft: 56 };
    main = (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
        <div style={edge}>
          <h2 style={headline}>{slide.headline}</h2>
          {slide.body ? <p style={{ ...body, marginTop: 40 }}>{slide.body}</p> : null}
        </div>
      </div>
    );
  } else {
    const ideaNumber = Math.max(1, index - 1);
    main = (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
        <div
          style={{ width: 112, height: 112, borderRadius: 999, background: accent, color: template.onAccent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 52, fontWeight: 700, marginBottom: 64 }}
        >
          <span dir="ltr">{ideaNumber}</span>
        </div>
        <h2 style={headline}>{slide.headline}</h2>
        {slide.body ? <p style={{ ...body, marginTop: 44 }}>{slide.body}</p> : null}
      </div>
    );
  }

  return (
    <div data-slide={index} dir={rtl ? "rtl" : "ltr"} lang={lang} style={root}>
      {bgUrl ? (
        <>
          <div style={{ position: "absolute", inset: 0, backgroundImage: `url(${bgUrl})`, backgroundSize: "cover", backgroundPosition: "center" }} />
          <div style={{ position: "absolute", inset: 0, background: template.background, opacity: theme.backgroundVeil }} />
        </>
      ) : null}
      {band ? <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 790, background: accent }} /> : null}
      <div style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column", padding: PAD, boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 72 }}>
          <div style={{ width: 120, height: 12, borderRadius: 6, background: band ? template.onAccent : accent }} />
          {logoUrl ? <img src={logoUrl} alt="" style={{ maxHeight: 72, maxWidth: 280, objectFit: "contain" }} /> : null}
        </div>
        {main}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: template.type.meta, color: template.muted, marginTop: 40 }}>
          <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{handle ?? ""}</span>
          <span dir="ltr" style={{ fontWeight: 700, color: band ? template.muted : accent }}>
            {slideNumberLabel(index, total)}
          </span>
        </div>
      </div>
    </div>
  );
}
