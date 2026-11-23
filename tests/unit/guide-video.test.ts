import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CHAPTER_STARTS, formatClock, locate, segmentIndexAt, subtitleAt, TIMELINE, TOTAL_DURATION } from "@/components/guide-video/timeline";

const PUBLIC = path.resolve(__dirname, "../../public");

describe("code-rendered video guide: timeline data", () => {
  it("has the four sections, Settings, an intro and an outro, in order", () => {
    expect(TIMELINE.chapters.map((c) => c.id)).toEqual(["intro", "start", "content", "daily", "jobs", "engagement", "profile", "settings", "outro"]);
    expect(TIMELINE.chapters[0].scene).toBe("intro");
    expect(TIMELINE.chapters.at(-1)!.scene).toBe("outro");
  });

  it("ships every narration file and screenshot it references (no video file)", () => {
    for (const ch of TIMELINE.chapters) {
      expect(ch.audio).toMatch(/^\/guide\/audio\/.+\.mp3$/);
      expect(fs.existsSync(path.join(PUBLIC, ch.audio)), ch.audio).toBe(true);
    }
    for (const [id, shot] of Object.entries(TIMELINE.shots)) {
      expect(shot.src, id).toMatch(/^\/guide\/shots\/.+\.webp$/);
      expect(fs.existsSync(path.join(PUBLIC, shot.src)), shot.src).toBe(true);
    }
  });

  it("keeps segments ordered inside their chapter, with French and Arabic text", () => {
    for (const ch of TIMELINE.chapters) {
      let last = ch.preroll - 0.01;
      for (const seg of ch.segments) {
        expect(seg.start, seg.id).toBeGreaterThanOrEqual(last);
        expect(seg.end, seg.id).toBeGreaterThan(seg.start);
        expect(seg.end, seg.id).toBeLessThanOrEqual(ch.duration);
        expect(seg.fr.trim().length, seg.id).toBeGreaterThan(10);
        expect(seg.ar, seg.id).toMatch(/[؀-ۿ]/);
        last = seg.end;
      }
    }
  });

  it("points every page segment at a real screenshot, with its focus box inside the image", () => {
    for (const ch of TIMELINE.chapters.filter((c) => c.scene === "page")) {
      for (const seg of ch.segments) {
        const shot = TIMELINE.shots[seg.shot ?? ""];
        expect(shot, `${seg.id} → ${seg.shot}`).toBeTruthy();
        if (!seg.box) continue;
        const [x, y, w, h] = seg.box;
        expect(w > 0 && h > 0, seg.id).toBe(true);
        expect(x >= 0 && y >= 0 && x + w <= shot.w + 1 && y + h <= shot.h + 1, `${seg.id} box ${seg.box} in ${shot.w}x${shot.h}`).toBe(true);
      }
    }
  });
});

describe("code-rendered video guide: clock helpers", () => {
  it("maps a global time to its chapter and back", () => {
    expect(locate(0)).toEqual({ index: 0, local: 0 });
    const third = locate(CHAPTER_STARTS[2] + 4.5);
    expect(third.index).toBe(2);
    expect(third.local).toBeCloseTo(4.5);
    expect(locate(-10).index).toBe(0);
    expect(locate(TOTAL_DURATION + 50).index).toBe(TIMELINE.chapters.length - 1);
  });

  it("finds the segment being spoken and the subtitle on screen", () => {
    const ch = TIMELINE.chapters[2];
    const second = ch.segments[1];
    expect(segmentIndexAt(ch, 0)).toBe(-1);
    expect(segmentIndexAt(ch, second.start + 0.1)).toBe(1);
    expect(subtitleAt(ch, second.start + 0.1)?.id).toBe(second.id);
    expect(subtitleAt(ch, 0.1)).toBeNull(); // the title card has no subtitle
  });

  it("formats the clock as m:ss", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(65.9)).toBe("1:05");
    expect(formatClock(TOTAL_DURATION)).toMatch(/^[89]:\d\d$/);
  });
});
