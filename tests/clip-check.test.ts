import { describe, expect, it } from "vitest";
import { clipProblems, loudnessOf, parseLength, sayLength } from "@/lib/clip-check";

const upright = { width: 1080, height: 1920, duration: 32, loudness: -20 };

describe("script lengths", () => {
  it("reads what HQ types", () => {
    expect(parseLength("30 seconds")).toEqual({ min: 30, max: 30 });
    expect(parseLength("15 to 20 seconds")).toEqual({ min: 15, max: 20 });
    expect(parseLength("45-60 sec")).toEqual({ min: 45, max: 60 });
    expect(parseLength("1 minute")).toEqual({ min: 60, max: 60 });
    expect(parseLength("short")).toBeNull();
    expect(parseLength("")).toBeNull();
  });
  it("says lengths plainly", () => {
    expect(sayLength(1)).toBe("1 second");
    expect(sayLength(61)).toBe("1 minute 1 second");
    expect(sayLength(120)).toBe("2 minutes");
  });
});

describe("clip problems", () => {
  it("has nothing to say about a good take", () => {
    expect(clipProblems(upright, "talking", "30 seconds")).toEqual([]);
  });
  it("catches sideways, quiet and cut-off clips", () => {
    expect(clipProblems({ ...upright, width: 1920, height: 1080 }, "talking", "")).toHaveLength(1);
    expect(clipProblems({ ...upright, loudness: -50 }, "talking", "")[0]).toMatch(/quiet/);
    expect(clipProblems({ ...upright, duration: 8 }, "talking", "30 seconds")[0]).toMatch(/cut off/);
    expect(clipProblems({ ...upright, duration: 300 }, "talking", "30 seconds")[0]).toMatch(/Trim/);
  });
  it("doesn't judge sound or script length on B-roll", () => {
    expect(clipProblems({ ...upright, duration: 8, loudness: -90 }, "broll", "30 seconds")).toEqual([]);
    expect(clipProblems({ ...upright, duration: 1.5 }, "broll", "")).toHaveLength(1);
  });
  it("says nothing about sound it couldn't measure", () => {
    expect(clipProblems({ ...upright, loudness: null }, "talking", "30 seconds")).toEqual([]);
  });
});

describe("loudness", () => {
  const tone = (level: number) => Float32Array.from({ length: 16_000 }, (_, i) => level * Math.sin(i / 5));
  it("measures speech-like and near-silent recordings", () => {
    expect(loudnessOf(tone(0.3), 16_000)).toBeGreaterThan(-20);
    expect(loudnessOf(tone(0.003), 16_000)).toBeLessThan(-45);
    expect(loudnessOf(new Float32Array(16_000), 16_000)).toBe(-100);
    expect(loudnessOf(new Float32Array(0), 16_000)).toBe(-100);
  });
});
