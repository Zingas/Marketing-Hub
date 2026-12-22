import "server-only";
import { isDemo } from "./config";
import { readNote, signNote } from "./signed";

// When a browser can't upload straight to Google, it sends chunks through the hub with this
// token. The token names the upload session the hub created and who it was created for,
// so the relay can't be pointed at any other URL or used by anyone else.

const PURPOSE = "upload";
const TTL_MS = 24 * 60 * 60 * 1000;

export function createUploadToken(sessionUrl: string, email: string): string {
  return signNote(PURPOSE, { u: sessionUrl, e: email }, TTL_MS);
}

/** Returns the session URL if the token is valid for this person, otherwise null. */
export function readUploadToken(token: string, email: string): string | null {
  const data = readNote(PURPOSE, token);
  if (!data || data.e !== email || typeof data.u !== "string") return null;
  if (data.u.startsWith("demo:")) return isDemo ? data.u : null;
  try {
    const url = new URL(data.u);
    return url.protocol === "https:" && url.hostname === "www.googleapis.com" && url.pathname.startsWith("/upload/drive/v3/files") ? data.u : null;
  } catch {
    return null;
  }
}
