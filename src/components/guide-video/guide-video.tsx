"use client";

import { Captions, LoaderCircle, Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

import { Stage, STAGE_H, STAGE_W, type SubtitleMode } from "./stage";
import { CHAPTER_STARTS, formatClock, locate, segmentIndexAt, TIMELINE, TOTAL_DURATION } from "./timeline";

const CHAPTERS = TIMELINE.chapters;
const SUBS_KEY = "guide-subtitles";
const RATES = [1, 1.25, 1.5] as const;
const POSTER = { index: 0, t: 9.5 };

const noSubscription = () => () => {};
function readSavedSubs(): SubtitleMode | null {
  try {
    const saved = window.localStorage.getItem(SUBS_KEY);
    return saved === "ar" || saved === "fr" || saved === "off" ? saved : null;
  } catch {
    return null; // storage unavailable: Arabic by default
  }
}

/**
 * The video guide, rendered by code in the browser (no video file). The current chapter's narration is the clock;
 * if it cannot play, a silent timer drives the same frames so the guide still works with subtitles.
 */
export function GuideVideo({ startAt }: { startAt?: number }) {
  const [initial] = useState(() => (startAt === undefined ? null : locate(startAt)));
  const audio = useRef<HTMLAudioElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(initial?.index ?? 0);
  const [t, setT] = useState(initial?.local ?? 0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(initial !== null);
  const [ended, setEnded] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState<number>(1);
  const [chosenSubs, setChosenSubs] = useState<SubtitleMode | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const tRef = useRef(initial?.local ?? 0);
  const playingRef = useRef(false);
  const pendingSeek = useRef<number | null>(initial?.local ?? 0);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // Subtitle preference (per viewer, optional): the saved choice, until the viewer picks another one.
  const savedSubs = useSyncExternalStore(noSubscription, readSavedSubs, () => null);
  const subs: SubtitleMode = chosenSubs ?? savedSubs ?? "ar";
  const changeSubs = useCallback((mode: SubtitleMode) => {
    setChosenSubs(mode);
    try {
      window.localStorage.setItem(SUBS_KEY, mode);
    } catch {
      /* ignore */
    }
  }, []);

  // The chapter's narration file.
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const src = CHAPTERS[index].audio;
    if (!el.src.endsWith(src)) {
      el.src = src;
      el.load();
    }
  }, [index]);

  useEffect(() => {
    if (audio.current) audio.current.muted = muted;
  }, [muted]);
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    el.defaultPlaybackRate = rate;
    el.playbackRate = rate;
  }, [rate]);

  // Warm the next chapter's screenshots so cuts never show an empty frame.
  useEffect(() => {
    for (const ch of [CHAPTERS[index], CHAPTERS[index + 1]]) {
      if (!ch) continue;
      for (const seg of ch.segments) {
        const shot = seg.shot ? TIMELINE.shots[seg.shot] : null;
        if (shot) new Image().src = shot.src;
      }
    }
  }, [index]);

  const goNext = useCallback(() => {
    if (index < CHAPTERS.length - 1) {
      pendingSeek.current = 0;
      tRef.current = 0;
      setT(0);
      setIndex(index + 1);
    } else {
      setPlaying(false);
      setEnded(true);
      audio.current?.pause();
    }
  }, [index]);

  // Frame clock.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const duration = CHAPTERS[index].duration;
    const tick = (now: number) => {
      const el = audio.current;
      let local = tRef.current;
      if (audioFailed) local = tRef.current + ((now - last) / 1000) * rate;
      else if (el && el.readyState >= 1 && pendingSeek.current === null) local = el.currentTime;
      last = now;
      tRef.current = local;
      setT(local);
      if (audioFailed && local >= duration) {
        goNext();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, index, audioFailed, rate, goNext]);

  const startAudio = useCallback(() => {
    const el = audio.current;
    if (!el || audioFailed) return;
    el.play().catch((error: unknown) => {
      if ((error as { name?: string })?.name !== "AbortError") setAudioFailed(true);
    });
  }, [audioFailed]);

  const seek = useCallback(
    (globalT: number) => {
      const target = locate(globalT);
      setEnded(false);
      tRef.current = target.local;
      setT(target.local);
      if (target.index !== index) {
        pendingSeek.current = target.local;
        setIndex(target.index);
      } else if (pendingSeek.current !== null) {
        pendingSeek.current = target.local;
      } else if (audio.current && !audioFailed) {
        audio.current.currentTime = target.local;
      }
    },
    [index, audioFailed],
  );

  const play = useCallback(() => {
    setStarted(true);
    if (ended) {
      setEnded(false);
      pendingSeek.current = 0;
      tRef.current = 0;
      setT(0);
      setIndex(0);
      if (index === 0 && audio.current) {
        audio.current.currentTime = 0;
        pendingSeek.current = null;
      }
    }
    setPlaying(true);
    if (pendingSeek.current === null) startAudio();
  }, [ended, index, startAudio]);

  const pause = useCallback(() => {
    setPlaying(false);
    audio.current?.pause();
  }, []);
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play]);

  // Stable handlers for the memoized lists.
  const seekRef = useRef(seek);
  const playRef = useRef(play);
  useEffect(() => {
    seekRef.current = seek;
    playRef.current = play;
  }, [seek, play]);
  const jump = useCallback((globalT: number) => {
    seekRef.current(globalT);
    playRef.current();
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = shell.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void el.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const globalT = CHAPTER_STARTS[index] + t;
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
    const keys: Record<string, () => void> = {
      " ": toggle,
      k: toggle,
      ArrowLeft: () => seek(globalT - 5),
      ArrowRight: () => seek(globalT + 5),
      f: toggleFullscreen,
      m: () => setMuted((v) => !v),
      c: () => changeSubs(subs === "ar" ? "fr" : subs === "fr" ? "off" : "ar"),
    };
    const action = keys[e.key];
    if (action) {
      e.preventDefault();
      action();
    }
  };

  const chapter = CHAPTERS[index];
  const showPoster = !started;
  const segIndex = segmentIndexAt(chapter, t);
  const activeSegment = segIndex >= 0 ? chapter.segments[segIndex].id : null;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <div
          ref={shell}
          tabIndex={0}
          onKeyDown={onKeyDown}
          aria-label="Video guide player. Space: play or pause. Arrows: 5 seconds back or forward. F: full screen. C: subtitles."
          className={cn("overflow-hidden rounded-xl border bg-[#07101F] outline-none focus-visible:ring-2 focus-visible:ring-ring", fullscreen && "flex h-full flex-col rounded-none border-0")}
        >
          <ScaledStage
            fullscreen={fullscreen}
            onClick={toggle}
            overlay={
              showPoster || ended ? (
                <span className="flex size-20 items-center justify-center rounded-full bg-[#0A66C2] text-white shadow-2xl ring-8 ring-white/15 sm:size-24" aria-hidden>
                  {ended ? <RotateCcw className="size-9" /> : <Play className="ms-1 size-10" />}
                </span>
              ) : buffering && playing ? (
                <LoaderCircle className="size-12 animate-spin text-white/80" aria-hidden />
              ) : null
            }
          >
            <Stage index={showPoster ? POSTER.index : index} t={showPoster ? POSTER.t : t} subtitles={showPoster ? "off" : subs} />
          </ScaledStage>
          <Controls
            globalT={globalT}
            playing={playing}
            buffering={buffering && playing}
            muted={muted}
            rate={rate}
            subs={subs}
            fullscreen={fullscreen}
            chapterTitle={chapter.titleFr}
            onToggle={toggle}
            onSeek={seek}
            onMute={() => setMuted((v) => !v)}
            onRate={() => setRate(RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length])}
            onSubs={changeSubs}
            onFullscreen={toggleFullscreen}
          />
          {/* The narration (master clock) and the next chapter's file, fetched ahead. */}
          <audio
            ref={audio}
            preload="auto"
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              el.playbackRate = rate;
              if (pendingSeek.current !== null) {
                el.currentTime = Math.min(pendingSeek.current, Math.max(0, el.duration - 0.05));
                pendingSeek.current = null;
              }
              if (playingRef.current) startAudio();
            }}
            onEnded={goNext}
            onWaiting={() => setBuffering(true)}
            onPlaying={() => setBuffering(false)}
            onCanPlay={() => setBuffering(false)}
            onError={() => {
              setAudioFailed(true);
              setBuffering(false);
              pendingSeek.current = null;
            }}
          />
          {CHAPTERS[index + 1] ? <audio src={CHAPTERS[index + 1].audio} preload="auto" muted className="hidden" /> : null}
        </div>
        {showPoster || ended ? <StartBar ended={ended} onPlay={play} /> : null}
        {audioFailed ? <p className="text-xs text-muted-foreground">The narration could not be loaded: the guide plays silently, with subtitles.</p> : null}
        <Transcript activeId={activeSegment} activeChapter={index} onJump={jump} />
      </div>
      <ChapterList active={index} onJump={jump} />
    </div>
  );
}

/** Scales the 1920×1080 stage to the available width (or the screen, in full screen). */
function ScaledStage({ children, fullscreen, onClick, overlay }: { children: React.ReactNode; fullscreen: boolean; onClick: () => void; overlay: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = size.w ? Math.min(size.w / STAGE_W, size.h / STAGE_H) : 0;
  return (
    <div ref={box} onClick={onClick} className={cn("relative w-full cursor-pointer overflow-hidden", fullscreen ? "min-h-0 flex-1" : "aspect-video")}>
      {scale > 0 ? (
        <div style={{ position: "absolute", left: (size.w - STAGE_W * scale) / 2, top: (size.h - STAGE_H * scale) / 2, width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          {children}
        </div>
      ) : null}
      {overlay ? <div className="pointer-events-none absolute inset-0 flex items-center justify-center">{overlay}</div> : null}
    </div>
  );
}

function StartBar({ ended, onPlay }: { ended: boolean; onPlay: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
      <button type="button" onClick={onPlay} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90">
        {ended ? <RotateCcw className="size-4" /> : <Play className="size-4" />} {ended ? "Watch again" : "Play the guide"}
      </button>
      <span className="text-muted-foreground">
        {formatClock(TOTAL_DURATION)} · French voice-over · Arabic subtitles (switch to French or off with <Captions className="inline size-4 align-text-bottom" />)
      </span>
    </div>
  );
}

interface ControlsProps {
  globalT: number;
  playing: boolean;
  buffering: boolean;
  muted: boolean;
  rate: number;
  subs: SubtitleMode;
  fullscreen: boolean;
  chapterTitle: string;
  onToggle: () => void;
  onSeek: (t: number) => void;
  onMute: () => void;
  onRate: () => void;
  onSubs: (mode: SubtitleMode) => void;
  onFullscreen: () => void;
}

function Controls(p: ControlsProps) {
  const pct = (p.globalT / TOTAL_DURATION) * 100;
  const iconBtn = "inline-flex size-9 items-center justify-center rounded-md text-zinc-100 hover:bg-white/10";
  return (
    <div className="space-y-1.5 bg-zinc-950 px-3 pt-2 pb-2.5 text-zinc-100">
      <div className="relative h-4">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-[#0A66C2]" style={{ width: `${pct}%` }} />
        </div>
        {CHAPTER_STARTS.slice(1).map((s) => (
          <span key={s} className="absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-zinc-950" style={{ left: `${(s / TOTAL_DURATION) * 100}%` }} />
        ))}
        <span className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${pct}%` }} />
        <input
          type="range"
          aria-label="Position in the guide"
          min={0}
          max={TOTAL_DURATION}
          step={0.1}
          value={p.globalT}
          onChange={(e) => p.onSeek(Number(e.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={iconBtn} onClick={p.onToggle} aria-label={p.playing ? "Pause" : "Play"}>
          {p.buffering ? <LoaderCircle className="size-5 animate-spin" /> : p.playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </button>
        <span className="px-1 font-mono text-xs tabular-nums text-zinc-300">
          {formatClock(p.globalT)} / {formatClock(TOTAL_DURATION)}
        </span>
        <span className="ms-2 hidden min-w-0 truncate text-xs text-zinc-400 sm:inline">{p.chapterTitle}</span>
        <div className="ms-auto flex items-center gap-0.5">
          <div role="group" aria-label="Subtitles" className="flex items-center rounded-md bg-white/5 p-0.5 text-xs">
            <Captions className="mx-1 size-4 text-zinc-400" aria-hidden />
            {(["ar", "fr", "off"] as const).map((m) => (
              <button key={m} type="button" onClick={() => p.onSubs(m)} aria-pressed={p.subs === m} className={cn("rounded px-2 py-1", p.subs === m ? "bg-white/20 font-medium text-white" : "text-zinc-400 hover:text-white")}>
                {m === "ar" ? "عربي" : m === "fr" ? "FR" : "Off"}
              </button>
            ))}
          </div>
          <button type="button" className={cn(iconBtn, "w-12 font-mono text-xs")} onClick={p.onRate} aria-label="Playback speed">
            {p.rate}×
          </button>
          <button type="button" className={iconBtn} onClick={p.onMute} aria-label={p.muted ? "Unmute" : "Mute"}>
            {p.muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
          <button type="button" className={iconBtn} onClick={p.onFullscreen} aria-label={p.fullscreen ? "Exit full screen" : "Full screen"}>
            {p.fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

const ChapterList = memo(function ChapterList({ active, onJump }: { active: number; onJump: (t: number) => void }) {
  return (
    <nav aria-label="Chapters" className="self-start rounded-xl border p-2">
      <p className="px-2 pt-1 pb-2 text-sm font-medium">Chapters</p>
      <ol className="space-y-0.5">
        {CHAPTERS.map((ch, i) => (
          <li key={ch.id}>
            <button
              type="button"
              onClick={() => onJump(CHAPTER_STARTS[i] + (ch.scene === "page" ? 0.01 : 0))}
              className={cn("flex w-full items-start gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent", i === active && "bg-accent font-medium")}
            >
              <span className="w-10 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground tabular-nums">{formatClock(CHAPTER_STARTS[i])}</span>
              <span className="min-w-0 flex-1">
                <span className="block">{ch.titleFr}</span>
                <span dir="rtl" className="block text-left text-xs text-muted-foreground">
                  {ch.titleAr}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 px-2 text-xs text-muted-foreground">
        Rendered live in your browser from the app&apos;s screens (demo data). Voice: Kokoro TTS (ff_siwis, SIWIS corpus, CC BY 4.0).
      </p>
    </nav>
  );
});

const Transcript = memo(function Transcript({ activeId, activeChapter, onJump }: { activeId: string | null; activeChapter: number; onJump: (t: number) => void }) {
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Transcript (French · Arabic)</summary>
      <div className="mt-3 space-y-4">
        {CHAPTERS.map((ch, ci) => (
          <section key={ch.id}>
            <h3 className={cn("mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase", ci === activeChapter && "text-foreground")}>{ch.titleFr}</h3>
            <ol className="space-y-1">
              {ch.segments.map((seg) => (
                <li key={seg.id}>
                  <button
                    type="button"
                    onClick={() => onJump(CHAPTER_STARTS[ci] + seg.start)}
                    className={cn("grid grid-cols-1 w-full gap-x-3 rounded-md px-2 py-1 text-left hover:bg-accent sm:grid-cols-[3rem_1fr_1fr]", seg.id === activeId && "bg-accent")}
                  >
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">{formatClock(CHAPTER_STARTS[ci] + seg.start)}</span>
                    <span>{seg.fr}</span>
                    <span dir="rtl" className="font-[family-name:var(--font-arabic)] text-muted-foreground">
                      {seg.ar}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </details>
  );
});
