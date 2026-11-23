import { progress } from "./anim";
import { PageScene } from "./page-scene";
import { subtitleAt, TIMELINE } from "./timeline";
import { ICONS, IntroScene, OutroScene } from "./title-scenes";

export const STAGE_W = 1920;
export const STAGE_H = 1080;
export type SubtitleMode = "ar" | "fr" | "off";

const AR_FONT = "var(--font-arabic), var(--font-geist-sans), sans-serif";

function Backdrop({ t }: { t: number }) {
  const a = Math.sin(t * 0.21) * 60;
  const b = Math.cos(t * 0.17) * 50;
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: "linear-gradient(160deg, #07101F 0%, #0B1A35 55%, #0A1328 100%)" }}>
      <div className="absolute rounded-full" style={{ left: 1180 + a, top: -260 + b, width: 900, height: 900, background: "radial-gradient(circle, rgba(10,102,194,0.35), transparent 65%)" }} />
      <div className="absolute rounded-full" style={{ left: -300 - b, top: 520 + a, width: 900, height: 900, background: "radial-gradient(circle, rgba(56,189,248,0.16), transparent 65%)" }} />
      <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(rgba(148,163,184,0.16) 1.2px, transparent 1.2px)", backgroundSize: "36px 36px" }} />
    </div>
  );
}

function ChapterChip({ index, t }: { index: number; t: number }) {
  const ch = TIMELINE.chapters[index];
  if (ch.scene !== "page") return null;
  const p = progress(t, ch.preroll - 0.3, 0.6);
  const Icon = ICONS[ch.icon ?? ""];
  return (
    <div className="absolute flex items-center" style={{ left: 160, top: 26, height: 46, gap: 12, padding: "0 20px 0 8px", borderRadius: 23, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)", opacity: p, color: "#E2E8F0", fontSize: 22, fontWeight: 600 }}>
      <span className="flex items-center justify-center" style={{ width: 32, height: 32, borderRadius: 16, background: "#0A66C2" }}>
        {Icon ? <Icon size={18} color="#FFFFFF" /> : null}
      </span>
      <span style={{ color: "#93C5FD" }}>{String(ch.num ?? "").padStart(2, "0")}</span>
      <span>{ch.titleFr}</span>
    </div>
  );
}

function Subtitles({ index, t, mode }: { index: number; t: number; mode: SubtitleMode }) {
  if (mode === "off") return null;
  const seg = subtitleAt(TIMELINE.chapters[index], t);
  if (!seg) return null;
  const opacity = Math.min(progress(t, seg.start - 0.05, 0.15), 1 - progress(t, seg.end + 0.2, 0.15));
  const ar = mode === "ar";
  return (
    <div className="absolute flex justify-center" style={{ left: 0, right: 0, bottom: 26, opacity }}>
      <div
        dir={ar ? "rtl" : "ltr"}
        style={{ maxWidth: 1560, padding: "12px 30px", borderRadius: 16, background: "rgba(2,6,23,0.82)", color: "#FFFFFF", fontSize: ar ? 40 : 36, lineHeight: 1.45, textAlign: "center", fontFamily: ar ? AR_FONT : undefined, fontWeight: 500, boxShadow: "0 10px 40px rgba(0,0,0,0.35)" }}
      >
        {ar ? seg.ar : seg.fr}
      </div>
    </div>
  );
}

/** One frame of the guide: pure function of (chapter, seconds into the chapter, subtitle language). */
export function Stage({ index, t, subtitles }: { index: number; t: number; subtitles: SubtitleMode }) {
  const chapter = TIMELINE.chapters[index];
  return (
    <div className="relative overflow-hidden select-none" style={{ width: STAGE_W, height: STAGE_H, fontFamily: "var(--font-geist-sans), sans-serif" }}>
      <Backdrop t={t + index * 37} />
      {chapter.scene === "intro" ? <IntroScene t={t} chapter={chapter} /> : chapter.scene === "outro" ? <OutroScene t={t} chapter={chapter} /> : <PageScene t={t} chapter={chapter} />}
      <ChapterChip index={index} t={t} />
      <div className="absolute" style={{ right: 160, top: 34, fontSize: 20, color: "rgba(226,232,240,0.55)", fontWeight: 500 }}>
        LinkedIn AI Assistant · Guide
      </div>
      <Subtitles index={index} t={t} mode={subtitles} />
    </div>
  );
}
