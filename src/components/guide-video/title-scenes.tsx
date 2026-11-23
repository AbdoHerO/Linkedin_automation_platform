import { BriefcaseBusiness, CalendarClock, IdCard, MessagesSquare, PenLine, Rocket, Settings, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";

import { ease, enter, progress } from "./anim";
import type { GuideChapter } from "./timeline";

export const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  rocket: Rocket,
  "calendar-clock": CalendarClock,
  briefcase: BriefcaseBusiness,
  messages: MessagesSquare,
  "id-card": IdCard,
  settings: Settings,
  shield: ShieldCheck,
};

const SECTIONS: { name: string; icon: LucideIcon; fr: string; ar: string }[] = [
  { name: "Content", icon: Sparkles, fr: "Publier régulièrement", ar: "النشر بانتظام" },
  { name: "Jobs", icon: BriefcaseBusiness, fr: "Trouver le bon poste", ar: "إيجاد الوظيفة المناسبة" },
  { name: "Engagement", icon: MessagesSquare, fr: "Entretenir son réseau", ar: "العناية بالشبكة" },
  { name: "Profile", icon: IdCard, fr: "Être trouvé", ar: "أن يجدك الآخرون" },
];

const AR_FONT = "var(--font-arabic), var(--font-geist-sans), sans-serif";

export function LogoMark({ size = 96 }: { size?: number }) {
  return (
    <div
      className="flex items-center justify-center font-bold text-white"
      style={{ width: size, height: size, borderRadius: size * 0.24, background: "linear-gradient(135deg, #0A66C2, #2563EB)", fontSize: size * 0.48, boxShadow: "0 20px 60px rgba(10,102,194,0.45)" }}
    >
      in
    </div>
  );
}

function SectionCards({ t, starts, highlight }: { t: number; starts: number[]; highlight: number | null }) {
  return (
    <div className="absolute flex" style={{ left: 180, top: 470, gap: 40 }}>
      {SECTIONS.map((s, i) => {
        const e = enter(t, starts[i], 0.7, 40);
        const on = highlight === i;
        const Icon = s.icon;
        return (
          <div
            key={s.name}
            style={{
              ...e,
              width: 360,
              height: 290,
              borderRadius: 28,
              padding: 32,
              background: on ? "rgba(10,102,194,0.28)" : "rgba(255,255,255,0.06)",
              border: `2px solid ${on ? "rgba(96,165,250,0.9)" : "rgba(255,255,255,0.12)"}`,
              boxShadow: on ? "0 0 60px rgba(59,130,246,0.35)" : "none",
              transition: "background 300ms, border-color 300ms, box-shadow 300ms",
            }}
          >
            <div className="flex items-center justify-center" style={{ width: 64, height: 64, borderRadius: 18, background: "rgba(96,165,250,0.16)" }}>
              <Icon size={34} color="#93C5FD" strokeWidth={2} />
            </div>
            <div style={{ marginTop: 26, fontSize: 40, fontWeight: 700, color: "#F8FAFC" }}>{s.name}</div>
            <div style={{ marginTop: 6, fontSize: 26, color: "#CBD5E1" }}>{s.fr}</div>
            <div dir="rtl" style={{ marginTop: 4, fontSize: 24, color: "#94A3B8", fontFamily: AR_FONT, textAlign: "left" }}>
              {s.ar}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RuleLine({ t, start, icon: Icon, fr, ar, top }: { t: number; start: number; icon: LucideIcon; fr: string; ar: string; top: number }) {
  const e = enter(t, start, 0.7, 24);
  return (
    <div className="absolute flex items-center" style={{ ...e, left: 180, width: 1560, top, gap: 28, padding: "18px 34px", borderRadius: 24, background: "rgba(16,185,129,0.10)", border: "2px solid rgba(52,211,153,0.35)" }}>
      <Icon size={42} color="#6EE7B7" strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <div style={{ fontSize: 32, fontWeight: 600, color: "#ECFDF5" }}>{fr}</div>
        <div dir="rtl" style={{ fontSize: 26, color: "#A7F3D0", fontFamily: AR_FONT, textAlign: "left" }}>
          {ar}
        </div>
      </div>
    </div>
  );
}

function Heading({ t, fr, ar, top = 150 }: { t: number; fr: string; ar: string; top?: number }) {
  return (
    <div className="absolute text-center" style={{ left: 0, right: 0, top }}>
      <div style={{ ...enter(t, 0.5, 0.8, 30), fontSize: 76, fontWeight: 800, color: "#F8FAFC", letterSpacing: -1.5 }}>{fr}</div>
      <div dir="rtl" style={{ ...enter(t, 0.85, 0.8, 24), fontSize: 44, color: "#93C5FD", fontFamily: AR_FONT, marginTop: 10 }}>
        {ar}
      </div>
    </div>
  );
}

/** Highlighted card while its name is spoken: the four names come in order across the segment. */
function spokenIndex(t: number, start: number, end: number): number | null {
  if (t < start + 1.6 || t > end + 0.3) return null;
  return Math.min(3, Math.floor(((t - start - 1.6) / Math.max(0.5, end - start - 1.6)) * 4));
}

export function IntroScene({ t, chapter }: { t: number; chapter: GuideChapter }) {
  const s = chapter.segments;
  const logo = progress(t, 0.1, 0.8, ease.outBack);
  const lift = progress(t, s[1].start, 0.8);
  return (
    <>
      <div className="absolute flex justify-center" style={{ left: 0, right: 0, top: 70 - lift * 10, opacity: Math.min(1, logo * 1.4), transform: `scale(${0.6 + 0.4 * logo})` }}>
        <LogoMark />
      </div>
      <div style={{ position: "absolute", inset: 0, transform: `translateY(${-lift * 20}px)` }}>
        <Heading t={t} fr={chapter.titleFr} ar={chapter.titleAr} top={200} />
      </div>
      <SectionCards t={t} starts={[0, 1, 2, 3].map((i) => s[1].start + 0.6 + i * 1.05)} highlight={spokenIndex(t, s[2].start, s[2].end)} />
      <RuleLine t={t} start={s[3].start + 0.4} icon={ShieldCheck} fr="Rien n'est publié ni envoyé sans votre accord" ar="لا يُنشر ولا يُرسل أي شيء دون موافقتك" top={800} />
    </>
  );
}

export function OutroScene({ t, chapter }: { t: number; chapter: GuideChapter }) {
  const s = chapter.segments;
  const end = chapter.duration;
  const fade = 1 - progress(t, end - 0.9, 0.9, ease.linear);
  const bye = enter(t, s[2].end + 0.5, 0.8, 20);
  return (
    <div style={{ position: "absolute", inset: 0, opacity: fade }}>
      <Heading t={t} fr="À retenir" ar="للتذكير" top={90} />
      <div style={{ position: "absolute", inset: 0, transform: "translateY(-150px)" }}>
        <SectionCards t={t} starts={[0, 1, 2, 3].map((i) => s[0].start + 0.9 + i * 1.6)} highlight={null} />
      </div>
      <RuleLine t={t} start={s[1].start + 0.3} icon={ShieldCheck} fr="Rien n'est publié sans votre accord (Auto Publish : seulement si vous l'activez)" ar="لا يُنشر شيء دون موافقتك (النشر التلقائي فقط إذا فعّلته)" top={640} />
      <RuleLine t={t} start={s[2].start + 0.3} icon={PenLine} fr="Commentaires, messages, invitations : des brouillons que vous envoyez" ar="التعليقات والرسائل والدعوات: مسودات ترسلها بنفسك" top={782} />
      <div className="absolute text-center" style={{ ...bye, left: 0, right: 0, top: 950, fontSize: 44, fontWeight: 700, color: "#93C5FD" }}>
        Bonne recherche !
      </div>
    </div>
  );
}

/** Title card at the start of a page chapter (its preroll). */
export function ChapterCard({ t, chapter }: { t: number; chapter: GuideChapter }) {
  const out = progress(t, chapter.preroll - 0.55, 0.5, ease.inOutCubic);
  const Icon = ICONS[chapter.icon ?? ""] ?? Sparkles;
  const num = progress(t, 0.05, 0.7, ease.outBack);
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - out, transform: `scale(${1 + out * 0.06})` }}>
      <div
        className="absolute font-black"
        style={{ left: 170, top: 250, fontSize: 260, lineHeight: 1, color: "transparent", WebkitTextStroke: "3px rgba(96,165,250,0.55)", opacity: num, transform: `translateX(${(1 - num) * -40}px)` }}
      >
        {String(chapter.num ?? 0).padStart(2, "0")}
      </div>
      <div className="absolute" style={{ left: 640, top: 300, width: 1120 }}>
        <div className="flex items-center justify-center" style={{ ...enter(t, 0.2, 0.6, 20), width: 84, height: 84, borderRadius: 24, background: "rgba(10,102,194,0.35)", border: "2px solid rgba(96,165,250,0.6)" }}>
          <Icon size={44} color="#BFDBFE" strokeWidth={2} />
        </div>
        <div style={{ ...enter(t, 0.35, 0.7, 30), marginTop: 30, fontSize: 70, fontWeight: 800, lineHeight: 1.1, color: "#F8FAFC", letterSpacing: -1 }}>{chapter.titleFr}</div>
        <div dir="rtl" style={{ ...enter(t, 0.6, 0.7, 24), marginTop: 18, fontSize: 46, color: "#93C5FD", fontFamily: AR_FONT, textAlign: "left" }}>
          {chapter.titleAr}
        </div>
        <div style={{ marginTop: 40, height: 6, width: 520, borderRadius: 3, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${progress(t, 0.2, chapter.preroll - 0.4, ease.linear) * 100}%`, background: "linear-gradient(90deg, #0A66C2, #38BDF8)" }} />
        </div>
      </div>
    </div>
  );
}
