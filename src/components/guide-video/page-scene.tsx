import { ease, lerp, progress } from "./anim";
import { ChapterCard } from "./title-scenes";
import { segmentIndexAt, TIMELINE, type Box, type GuideChapter, type GuideSegment, type GuideShot } from "./timeline";

/** The browser window the screenshots live in, in stage pixels (the stage is 1920×1080). */
const FRAME = { x: 160, y: 92, w: 1600, h: 904 };
const BAR = 40;
const VIEW = { w: FRAME.w, h: FRAME.h - BAR };
const PAD = 56;

interface Cam {
  cx: number;
  cy: number;
  s: number;
}

const base = (shot: GuideShot) => VIEW.w / shot.w;

function clampCam(shot: GuideShot, cam: Cam): Cam {
  const S = base(shot) * cam.s;
  const halfW = VIEW.w / (2 * S);
  const halfH = VIEW.h / (2 * S);
  const cx = shot.w * S <= VIEW.w ? shot.w / 2 : Math.min(Math.max(cam.cx, halfW), shot.w - halfW);
  const cy = shot.h * S <= VIEW.h ? halfH : Math.min(Math.max(cam.cy, halfH), shot.h - halfH);
  return { cx, cy, s: cam.s };
}

/** Where the camera looks for a segment: the element fits with some room around it, zoom capped. */
function camFor(shot: GuideShot, seg?: GuideSegment): Cam {
  if (!seg?.box) return clampCam(shot, { cx: shot.w / 2, cy: 0, s: 1 });
  const [x, y, w, h] = seg.box;
  const S0 = base(shot);
  const fit = Math.min(VIEW.w / ((w + 2 * PAD) * S0), VIEW.h / ((h + 2 * PAD) * S0));
  const s = seg.zoom ? Math.max(1, Math.min(seg.zoom, fit)) : Math.min(Math.max(fit, 1), 1.35);
  const S = S0 * s;
  let cx = x + w / 2;
  let cy = y + h / 2;
  if (h * S > VIEW.h - 2 * PAD) cy = y - PAD / S + VIEW.h / (2 * S); // taller than the view: show its top
  if (w * S > VIEW.w - 2 * PAD) cx = x - PAD / S + VIEW.w / (2 * S);
  return clampCam(shot, { cx, cy, s });
}

function mixCam(a: Cam, b: Cam, p: number): Cam {
  return { cx: lerp(a.cx, b.cx, p), cy: lerp(a.cy, b.cy, p), s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), p)) };
}

function toView(shot: GuideShot, cam: Cam, box: Box, grow = 0) {
  const S = base(shot) * cam.s;
  return {
    x: (box[0] - cam.cx) * S + VIEW.w / 2 - grow,
    y: (box[1] - cam.cy) * S + VIEW.h / 2 - grow,
    w: box[2] * S + grow * 2,
    h: box[3] * S + grow * 2,
  };
}

function ShotLayer({ shot, cam, opacity = 1 }: { shot: GuideShot; cam: Cam; opacity?: number }) {
  const S = base(shot) * cam.s;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a frame of the code-rendered video: positioned and scaled every frame
    <img
      src={shot.src}
      alt=""
      draggable={false}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: shot.w,
        height: shot.h,
        maxWidth: "none",
        transformOrigin: "0 0",
        transform: `translate(${VIEW.w / 2 - cam.cx * S}px, ${VIEW.h / 2 - cam.cy * S}px) scale(${S})`,
        opacity,
        willChange: "transform",
      }}
    />
  );
}

/** Dims everything but the element the narration talks about. */
function Spotlight({ rect, opacity }: { rect: { x: number; y: number; w: number; h: number }; opacity: number }) {
  return (
    <svg width={VIEW.w} height={VIEW.h} style={{ position: "absolute", inset: 0, opacity, pointerEvents: "none" }}>
      <defs>
        <mask id="guide-spot">
          <rect width={VIEW.w} height={VIEW.h} fill="white" />
          <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={14} fill="black" />
        </mask>
      </defs>
      <rect width={VIEW.w} height={VIEW.h} fill="rgba(2,6,23,0.5)" mask="url(#guide-spot)" />
      <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={14} fill="none" stroke="#3B82F6" strokeWidth={4} style={{ filter: "drop-shadow(0 0 12px rgba(59,130,246,0.8))" }} />
    </svg>
  );
}

function Label({ text, rect, t }: { text: string; rect: { x: number; y: number; w: number; h: number }; t: number }) {
  const p = progress(t, 0, 0.45);
  const above = rect.y > 120;
  const width = Math.min(900, 40 + text.length * 17);
  const left = Math.min(Math.max(rect.x + rect.w / 2 - width / 2, 16), VIEW.w - width - 16);
  const below = rect.y + rect.h + 14 + 52 < VIEW.h - 90; // keep clear of the subtitles
  const top = above ? rect.y - 66 : below ? rect.y + rect.h + 14 : Math.max(rect.y + 14, 14); // else: inside the top of a tall highlight
  return (
    <div
      className="absolute flex items-center justify-center text-white"
      style={{ left, top, width, height: 52, borderRadius: 14, background: "#0A66C2", boxShadow: "0 10px 30px rgba(10,102,194,0.45)", fontSize: 26, fontWeight: 600, opacity: p, transform: `translateY(${(1 - p) * (above ? 10 : -10)}px)`, whiteSpace: "nowrap" }}
    >
      {text}
    </div>
  );
}

function Cursor({ rect, t }: { rect: { x: number; y: number; w: number; h: number }; t: number }) {
  const tx = rect.x + rect.w / 2;
  const ty = rect.y + rect.h / 2;
  const move = progress(t, 0.35, 0.8, ease.inOutCubic);
  const x = lerp(tx + 260, tx, move);
  const y = lerp(ty + 190, ty, move);
  const click = progress(t, 1.2, 0.5, ease.outCubic);
  const pressed = t > 1.15 && t < 1.4;
  return (
    <>
      {t > 1.2 ? <div className="absolute rounded-full" style={{ left: tx - 60 * click, top: ty - 60 * click, width: 120 * click, height: 120 * click, border: "4px solid rgba(96,165,250,0.9)", opacity: 1 - click }} /> : null}
      <svg width={40} height={48} viewBox="0 0 20 24" style={{ position: "absolute", left: x - 3, top: y - 2, opacity: progress(t, 0.15, 0.3), transform: `scale(${pressed ? 0.85 : 1})`, transformOrigin: "3px 2px", filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.35))" }}>
        <path d="M2 1.5 L2 19 L6.6 14.8 L9.6 21.6 L12.6 20.3 L9.7 13.6 L16 13.6 Z" fill="white" stroke="#0F172A" strokeWidth={1.4} strokeLinejoin="round" />
      </svg>
    </>
  );
}

export function PageScene({ t, chapter }: { t: number; chapter: GuideChapter }) {
  const segs = chapter.segments;
  const k = Math.max(0, segmentIndexAt(chapter, t));
  const seg = segs[k];
  const shot = TIMELINE.shots[seg.shot ?? segs[0].shot ?? ""];
  if (!shot) return <ChapterCard t={t} chapter={chapter} />;

  const before = segmentIndexAt(chapter, t) < 0;
  const target = before ? camFor(shot) : camFor(shot, seg);
  const prev = k > 0 && !before ? segs[k - 1] : null;
  const sameShot = !prev || prev.shot === seg.shot;
  const from = prev ? camFor(TIMELINE.shots[prev.shot ?? ""] ?? shot, prev) : camFor(shot);
  const move = before ? 0 : progress(t, seg.start - 0.15, 0.95, ease.inOutCubic);
  const cam = sameShot ? mixCam(from, target, move) : mixCam({ ...target, s: target.s * 0.96 }, target, progress(t, seg.start - 0.15, 0.8));
  const fade = sameShot ? 1 : progress(t, seg.start - 0.15, 0.5, ease.linear);
  const prevShot = !sameShot && prev ? TIMELINE.shots[prev.shot ?? ""] : null;

  const appear = progress(t, chapter.preroll - 0.45, 0.8, ease.outCubic);
  const local = t - seg.start;
  const next = segs[k + 1];
  const untilNext = next ? next.start - t : Infinity;
  const focusOn = !before && seg.box ? Math.min(progress(t, seg.start + 0.45, 0.4), next ? 1 - progress(t, next.start - 0.3, 0.25, ease.linear) : 1) : 0;
  const rect = !before && seg.box ? toView(shot, cam, seg.box, 10) : null;

  return (
    <>
      {t < chapter.preroll + 0.1 ? <ChapterCard t={t} chapter={chapter} /> : null}
      <div
        className="absolute overflow-hidden"
        style={{ left: FRAME.x, top: FRAME.y, width: FRAME.w, height: FRAME.h, borderRadius: 18, background: "#FFFFFF", boxShadow: "0 40px 120px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08)", opacity: appear, transform: `translateY(${(1 - appear) * 60}px) scale(${0.94 + 0.06 * appear})` }}
      >
        <div className="flex items-center" style={{ height: BAR, gap: 10, padding: "0 18px", background: "#EEF2F7", borderBottom: "1px solid #E2E8F0" }}>
          {["#F87171", "#FBBF24", "#34D399"].map((c) => (
            <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />
          ))}
          <div style={{ marginLeft: 18, height: 26, flex: "0 1 620px", borderRadius: 13, background: "#FFFFFF", border: "1px solid #E2E8F0", fontSize: 15, color: "#475569", display: "flex", alignItems: "center", padding: "0 14px" }}>
            auto-link.abdocloud.com{shot.url}
          </div>
        </div>
        <div className="relative overflow-hidden" style={{ width: VIEW.w, height: VIEW.h, background: "#FFFFFF" }}>
          {prevShot && prev ? <ShotLayer shot={prevShot} cam={camFor(prevShot, prev)} opacity={1 - fade} /> : null}
          <ShotLayer shot={shot} cam={cam} opacity={fade} />
          {rect && focusOn > 0 ? <Spotlight rect={rect} opacity={focusOn} /> : null}
          {rect && seg.label && focusOn > 0 ? <Label text={seg.label} rect={rect} t={local - 0.6} /> : null}
          {rect && seg.click && untilNext > 0.25 ? <Cursor rect={rect} t={local} /> : null}
        </div>
      </div>
    </>
  );
}
