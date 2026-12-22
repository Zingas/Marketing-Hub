import type { ClipKind } from "./types";

// Decides what's worth mentioning about a clip before it uploads. The measuring happens in the
// browser (components/inspect-clip.ts); this part is plain rules, tested in tests/clip-check.test.ts.

export interface ClipFacts {
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
  /** How loud the louder parts are, in dBFS (0 is the loudest possible). Null when it can't be measured. */
  loudness: number | null;
}

/** "15 to 20 seconds" → 15 to 20. "1 minute" → 60 to 60. Null when there's no length to go by. */
export function parseLength(text: string): { min: number; max: number } | null {
  const m = text.toLowerCase().match(/(\d+(?:\.\d+)?)(?:\s*(?:to|-|–)\s*(\d+(?:\.\d+)?))?\s*(s|m)/);
  if (!m) return null;
  const unit = m[3] === "m" ? 60 : 1;
  const min = Number(m[1]) * unit;
  return { min, max: (m[2] ? Number(m[2]) : Number(m[1])) * unit };
}

export function sayLength(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} ${s === 1 ? "second" : "seconds"}`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m} ${m === 1 ? "minute" : "minutes"}${rest ? ` ${rest} ${rest === 1 ? "second" : "seconds"}` : ""}`;
}

/** Speech on a phone usually lands around -25 to -12. */
const QUIET = -38;

export function clipProblems(facts: ClipFacts, clip: ClipKind, scriptLength: string): string[] {
  const problems: string[] = [];
  if (facts.width > facts.height) problems.push("It's sideways. Turn the phone upright and film it again so it fills the screen on social.");
  if (clip === "broll") {
    if (facts.duration < 3) problems.push(`It's only ${sayLength(facts.duration)} long. Hold each shot for at least five.`);
    return problems;
  }
  if (facts.loudness !== null && facts.loudness < QUIET) problems.push("The sound is very quiet. Move the phone closer or use a microphone, somewhere out of the wind.");
  const target = parseLength(scriptLength);
  if (target && facts.duration < target.min * 0.6) {
    problems.push(`It's ${sayLength(facts.duration)} long and the script runs about ${sayLength(target.min)}. It may have been cut off.`);
  } else if (target && facts.duration > target.max * 2.5) {
    problems.push(`It's ${sayLength(facts.duration)} long and the script runs about ${sayLength(target.max)}. Trim it to your best take.`);
  }
  return problems;
}

/** Loudness of the louder parts of a recording: the level 95% of its short slices stay under. */
export function loudnessOf(samples: Float32Array, sampleRate: number): number {
  const size = Math.max(1, Math.floor(sampleRate / 20));
  const slices: number[] = [];
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += samples[j] * samples[j];
    slices.push(Math.sqrt(sum / size));
  }
  if (!slices.length) return -100;
  slices.sort((a, b) => a - b);
  const level = slices[Math.floor((slices.length - 1) * 0.95)];
  return level > 0 ? Math.max(-100, 20 * Math.log10(level)) : -100;
}
