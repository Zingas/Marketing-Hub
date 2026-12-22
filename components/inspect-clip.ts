import { loudnessOf, type ClipFacts } from "@/lib/clip-check";

const LISTEN_MAX_BYTES = 150 * 1024 * 1024;

const within = <T>(ms: number, promise: Promise<T>) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Took too long")), ms))]);

function measure(file: File): Promise<Omit<ClipFacts, "loudness">> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  return within(
    8_000,
    new Promise<Omit<ClipFacts, "loudness">>((resolve, reject) => {
      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () => resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration });
      video.onerror = () => reject(new Error("This browser can't open the clip"));
      video.src = url;
    }),
  ).finally(() => {
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
  });
}

async function listen(file: File): Promise<number | null> {
  if (file.size > LISTEN_MAX_BYTES || typeof OfflineAudioContext === "undefined") return null;
  try {
    const audio = await within(20_000, new OfflineAudioContext(1, 1, 16_000).decodeAudioData(await file.arrayBuffer()));
    return loudnessOf(audio.getChannelData(0), audio.sampleRate);
  } catch {
    return null; // No sound track, or one this browser can't read.
  }
}

/** Looks at a video on the person's own device, before anything uploads. Null if the browser can't open it. */
export async function inspectClip(file: File, withSound: boolean): Promise<ClipFacts | null> {
  try {
    const facts = await measure(file);
    if (!facts.width || !Number.isFinite(facts.duration)) return null;
    return { ...facts, loudness: withSound ? await listen(file) : null };
  } catch {
    return null;
  }
}
