import "server-only";

import { ImageResponse } from "next/og";

import { loadImageFonts } from "./templates";

/**
 * The image of the weekly tech-news post: a 1200×1500 (4:5) card listing the week's stories, each with its source,
 * on a light "paper" background. Rendered on the server with next/og (Satori), like the other built-in images.
 */
export const NEWS_CARD_WIDTH = 1200;
export const NEWS_CARD_HEIGHT = 1500;

const INK = "#1F2430";
const MUTED = "#4B5263";
const ACCENT = "#4F46E5";
const PAPER = "#FBF9F6";

const SOURCE_COLORS: Record<string, string> = {
  "Hacker News": "#FF6600",
  "DEV Community": "#0A0A0A",
  "The Hacker News": "#1F6FEB",
};

export interface NewsCardInput {
  /** e.g. "Week of 30 Nov 2026". */
  weekLabel: string;
  title: string;
  items: Array<{ headline: string; takeaway: string; source: string }>;
  /** Source labels shown at the top right, e.g. ["Hacker News", "DEV Community"]. */
  sources: string[];
  authorName: string;
  authorHandle: string | null;
}

function dotsSvg() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${NEWS_CARD_WIDTH}" height="${NEWS_CARD_HEIGHT}"><defs><pattern id="d" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="#E4DDD2"/></pattern><radialGradient id="g" cx="0.92" cy="0.06" r="0.55"><stop offset="0" stop-color="${ACCENT}" stop-opacity="0.16"/><stop offset="1" stop-color="${ACCENT}" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#d)"/><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export async function renderNewsCard(input: NewsCardInput): Promise<Buffer> {
  const items = input.items.slice(0, 5);
  const n = items.length;
  const headlineSize = n <= 3 ? 40 : n === 4 ? 36 : 33;
  const takeawaySize = n <= 3 ? 28 : n === 4 ? 26 : 24;
  const gap = n <= 3 ? 26 : 20;
  const handle = input.authorHandle && !/\d{4,}/.test(input.authorHandle) ? `in/${input.authorHandle}` : null;

  const res = new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: PAPER, fontFamily: "Archivo", color: INK }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws plain img elements */}
        <img src={dotsSvg()} width={NEWS_CARD_WIDTH} height={NEWS_CARD_HEIGHT} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: 0, top: 0, width: NEWS_CARD_WIDTH, height: NEWS_CARD_HEIGHT, padding: "72px 80px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 22px", flexShrink: 0, borderRadius: 999, border: `2px solid ${ACCENT}55`, background: `${ACCENT}12`, color: ACCENT, fontSize: 22, fontWeight: 900, letterSpacing: 2 }}>
              {`TECH NEWS · ${input.weekLabel.toUpperCase()}`}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", marginTop: 46 }}>
            <div style={{ display: "flex", fontSize: n <= 3 ? 76 : 68, fontWeight: 900, lineHeight: 1.04, letterSpacing: -2 }}>{input.title}</div>
            <div style={{ display: "flex", marginTop: 22, width: 140, height: 10, borderRadius: 999, background: ACCENT }} />
          </div>

          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", gap }}>
            {items.map((it, i) => {
              const color = SOURCE_COLORS[it.source] ?? ACCENT;
              return (
                <div key={i} style={{ display: "flex", gap: 26, alignItems: "flex-start", background: "#FFFFFF", border: "2px solid #ECE6DC", borderRadius: 26, padding: "26px 30px" }}>
                  <div style={{ display: "flex", flexShrink: 0, width: 58, height: 58, borderRadius: 999, backgroundImage: `linear-gradient(135deg, ${ACCENT}, #06B6D4)`, color: "#FFFFFF", alignItems: "center", justifyContent: "center", fontSize: 28, fontWeight: 900 }}>
                    {String(i + 1)}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexShrink: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20 }}>
                      <div style={{ display: "flex", fontSize: headlineSize, fontWeight: 700, lineHeight: 1.16, flexShrink: 1 }}>{it.headline}</div>
                      <div style={{ display: "flex", flexShrink: 0, marginTop: 4, padding: "6px 14px", borderRadius: 10, background: `${color}14`, color, fontSize: 18, fontWeight: 700 }}>{it.source}</div>
                    </div>
                    {it.takeaway ? <div style={{ display: "flex", marginTop: 10, fontSize: takeawaySize, fontWeight: 500, lineHeight: 1.32, color: MUTED }}>{it.takeaway}</div> : null}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", paddingTop: 26, borderTop: "2px solid #E6E0D6" }}>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 21, fontWeight: 500, color: "#6B7280" }}>
              <div style={{ display: "flex", fontWeight: 700, color: MUTED }}>{input.sources.join(" · ")}</div>
              <div style={{ display: "flex" }}>Links to every source are in the post</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <div style={{ display: "flex", fontSize: 28, fontWeight: 900 }}>{input.authorName}</div>
              {handle ? <div style={{ display: "flex", fontSize: 21, fontWeight: 500, color: MUTED }}>{handle}</div> : null}
            </div>
          </div>
        </div>
      </div>
    ),
    { width: NEWS_CARD_WIDTH, height: NEWS_CARD_HEIGHT, fonts: await loadImageFonts() },
  );
  return Buffer.from(await res.arrayBuffer());
}
