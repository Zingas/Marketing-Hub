// Sends a file to Google Drive in chunks: straight to Google when the browser allows it,
// otherwise through the hub's relay at /api/social/uploads/chunk. Used for script clips
// and for location documents.

// Chunk sizes must be multiples of 256 KB for Google's resumable uploads.
const DIRECT_CHUNK = 64 * 256 * 1024; // 16 MB, straight to Google
const RELAY_CHUNK = 16 * 256 * 1024; // 4 MB, under Vercel's 4.5 MB request limit
const RETRY_DELAYS = [1000, 3000, 8000];

// Once a direct upload fails in this tab (e.g. the browser blocks it), use the relay from then on.
let relayOnly = false;

class NetworkError extends Error {}

interface Sent {
  done: boolean;
  nextOffset: number;
}

function put(url: string, body: Blob | null, headers: Record<string, string>, onProgress: (loaded: number) => void) {
  return new Promise<{ status: number; range: string | null; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => resolve({ status: xhr.status, range: xhr.getResponseHeader("Range"), text: xhr.responseText });
    xhr.onerror = () => reject(new NetworkError("Network error"));
    xhr.send(body);
  });
}

async function sendDirect(url: string, blob: Blob, range: string, onProgress: (n: number) => void): Promise<Sent> {
  const total = Number(range.split("/")[1]);
  const end = Number(range.match(/-(\d+)\//)![1]);
  const res = await put(url, blob, { "Content-Range": range }, onProgress);
  if (res.status === 200 || res.status === 201) return { done: true, nextOffset: total };
  if (res.status === 308) {
    // Google may not expose the Range header to the browser; full 256 KB-multiple chunks are kept whole.
    const got = res.range?.match(/bytes=0-(\d+)/);
    return { done: false, nextOffset: got ? Number(got[1]) + 1 : end + 1 };
  }
  throw new NetworkError(`Google returned ${res.status}`);
}

async function sendRelay(token: string, blob: Blob | null, range: string, onProgress: (n: number) => void): Promise<Sent> {
  const res = await put("/api/social/uploads/chunk", blob, { "x-upload-token": token, "x-content-range": range }, onProgress);
  const body = JSON.parse(res.text || "{}");
  if (res.status !== 200) throw new Error(body.error ?? `Upload failed (${res.status})`);
  return body as Sent;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const MAX_BYTES = 10 * 1024 ** 3;
const MEDIA_EXTENSIONS = /\.(mp4|mov|m4v|avi|webm|mkv|3gp|mts|jpe?g|png|heic|heif|webp)$/i;
export const isMedia = (file: File) => /^(video|image)\//.test(file.type) || MEDIA_EXTENSIONS.test(file.name);

/** Uploads one file in chunks, retrying each chunk a few times before giving up. */
export async function uploadFile(file: File, start: { uploadUrl: string | null; token: string }, onProgress: (sent: number) => void) {
  let direct = Boolean(start.uploadUrl) && !relayOnly;
  let offset = 0;
  let attempt = 0;
  while (offset < file.size) {
    const size = direct ? DIRECT_CHUNK : RELAY_CHUNK;
    const end = Math.min(offset + size, file.size) - 1;
    const range = `bytes ${offset}-${end}/${file.size}`;
    const blob = file.slice(offset, end + 1);
    const base = offset;
    try {
      const sent = direct
        ? await sendDirect(start.uploadUrl!, blob, range, (n) => onProgress(base + n))
        : await sendRelay(start.token, blob, range, (n) => onProgress(base + n));
      offset = sent.nextOffset;
      attempt = 0;
      onProgress(offset);
      if (sent.done) return;
    } catch (error) {
      if (direct) {
        // Switch to the relay and ask Google how much it already has.
        direct = false;
        relayOnly = true;
        if (offset > 0) offset = (await sendRelay(start.token, null, `bytes */${file.size}`, () => {})).nextOffset;
        continue;
      }
      if (attempt >= RETRY_DELAYS.length) throw error;
      await wait(RETRY_DELAYS[attempt++]);
      offset = (await sendRelay(start.token, null, `bytes */${file.size}`, () => {})).nextOffset;
    }
  }
}

