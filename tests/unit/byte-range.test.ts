import { describe, expect, it } from "vitest";

import { formatTimestamp, GUIDE_CHAPTERS } from "@/config/video-guide";
import { parseByteRange } from "@/lib/http/byte-range";

describe("HTTP byte ranges (video guide streaming)", () => {
  const size = 1000;

  it("serves the whole file without a usable Range header", () => {
    expect(parseByteRange(null, size)).toBeNull();
    expect(parseByteRange("", size)).toBeNull();
    expect(parseByteRange("items=0-10", size)).toBeNull();
    expect(parseByteRange("bytes=-", size)).toBeNull();
    expect(parseByteRange("bytes=0-10,20-30", size)).toBeNull(); // multi-range → whole file
  });

  it("parses closed, open-ended and suffix ranges", () => {
    expect(parseByteRange("bytes=0-99", size)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange("bytes=500-", size)).toEqual({ start: 500, end: 999 });
    expect(parseByteRange("bytes=-100", size)).toEqual({ start: 900, end: 999 });
    expect(parseByteRange("bytes=-5000", size)).toEqual({ start: 0, end: 999 });
  });

  it("clamps the end and rejects ranges past the end of the file", () => {
    expect(parseByteRange("bytes=990-5000", size)).toEqual({ start: 990, end: 999 });
    expect(parseByteRange("bytes=1000-", size)).toBe("unsatisfiable");
    expect(parseByteRange("bytes=-0", size)).toBe("unsatisfiable");
    expect(parseByteRange("bytes=50-10", size)).toBeNull();
  });
});

describe("video guide chapters", () => {
  it("are in order and start at zero", () => {
    expect(GUIDE_CHAPTERS[0]!.start).toBe(0);
    for (let i = 1; i < GUIDE_CHAPTERS.length; i++) expect(GUIDE_CHAPTERS[i]!.start).toBeGreaterThan(GUIDE_CHAPTERS[i - 1]!.start);
  });

  it("formats timestamps as m:ss", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(65.9)).toBe("1:05");
    expect(formatTimestamp(843.1)).toBe("14:03");
  });
});
