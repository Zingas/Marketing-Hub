import "server-only";
import { randomUUID } from "node:crypto";
import { config, isDemo } from "./config";
import { googleFetch, googleJson } from "./google";
import { monthFolderName, slugify } from "./months";
import { safeName, scriptFolderName } from "./names";
import type { ClipKind, JobDetails, Script, Upload } from "./types";
import { checkNotViewing } from "./view-as";

export { safeName, scriptFolderName };

// Franchisee uploads live in a Shared Drive, one folder per location:
//   <uploads Shared Drive>/<Location>/<2026-11 November>/<Script title>/<files>
// Each location folder is shared with that location's people, so it also appears in
// their own Google Drive and they can add files from the Drive app.

const FOLDER = "application/vnd.google-apps.folder";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";
const ALL_DRIVES = "supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives";
const JSON_HEADERS = { "Content-Type": "application/json; charset=UTF-8" };

export const MAX_UPLOAD_BYTES = 10 * 1024 ** 3;
const MEDIA_EXTENSIONS = /\.(mp4|mov|m4v|avi|webm|mkv|3gp|mts|jpe?g|png|heic|heif|webp)$/i;

export function uploadsEnabled() {
  return isDemo || Boolean(config.uploadsFolderId);
}

/** Videos and photos only. Phones sometimes send no type for .mov files, so the extension counts too. */
export function isMediaFile(name: string, type: string) {
  return /^(video|image)\//.test(type) || MEDIA_EXTENSIONS.test(name);
}

export function driveFolderLink(id: string) {
  return isDemo ? null : `https://drive.google.com/drive/folders/${id}`;
}

function quote(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

// ---- Demo mode: an in-memory stand-in for Drive --------------------------------

interface DemoSession {
  folderId: string;
  name: string;
  size: number;
  mimeType: string;
  received: number;
  uploadedBy: string;
  extra: Partial<Upload>;
  chunks: Uint8Array[];
}

/** Demo clips play back if they're small enough to keep in memory. */
const DEMO_KEEP_BYTES = 40 * 1024 * 1024;

interface DemoDrive {
  files: Map<string, Upload[]>;
  sessions: Map<string, DemoSession>;
  bytes: Map<string, Uint8Array>;
  /** Folder id → the folders above it, starting under the uploads folder. */
  paths: Map<string, string[]>;
}

// On globalThis because Next bundles pages and API routes separately.
const demoGlobal = globalThis as typeof globalThis & { __hubDemoDrive?: DemoDrive };
const demo: DemoDrive = (demoGlobal.__hubDemoDrive ??= { files: new Map(), sessions: new Map(), bytes: new Map(), paths: new Map() });
const DEMO_ROOT = "demo-uploads";

function demoFind(fileId: string): { file: Upload; folderId: string } | null {
  for (const [folderId, list] of demo.files) {
    const file = list.find((f) => f.id === fileId);
    if (file) return { file, folderId };
  }
  return null;
}

// ---- Folders ---------------------------------------------------------------------

const FOLDER_CACHE_MS = 10 * 60 * 1000;
const folderCache = new Map<string, { at: number; id: Promise<string> }>();

/** Finds a folder by name under a parent, creating it if needed. Concurrent calls share one lookup. */
export async function folderIn(parentId: string, name: string): Promise<string> {
  const key = `${parentId}/${name}`;
  const hit = folderCache.get(key);
  if (hit && Date.now() - hit.at < FOLDER_CACHE_MS) return hit.id;

  const id = (async () => {
    if (isDemo) {
      // slugify trims long text, so keep the start and the end of the path apart.
      const id = `${parentId}.${slugify(name)}`;
      demo.paths.set(id, [...(demo.paths.get(parentId) ?? []), name]);
      return id;
    }
    const q = `'${parentId}' in parents and name = '${quote(name)}' and mimeType = '${FOLDER}' and trashed = false`;
    const found = await googleJson<{ files: { id: string }[] }>(
      `${API}?q=${encodeURIComponent(q)}&fields=files(id)&orderBy=createdTime&${ALL_DRIVES}`,
      {},
      "write",
    );
    if (found.files[0]) return found.files[0].id;
    const created = await googleJson<{ id: string }>(
      `${API}?supportsAllDrives=true&fields=id`,
      { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parentId] }) },
      "write",
    );
    return created.id;
  })();
  folderCache.set(key, { at: Date.now(), id });
  id.catch(() => folderCache.delete(key));
  return id;
}

/** Finds a folder without creating it. */
async function existingFolder(parentId: string, name: string): Promise<string | null> {
  const q = `'${parentId}' in parents and name = '${quote(name)}' and mimeType = '${FOLDER}' and trashed = false`;
  const found = await googleJson<{ files: { id: string }[] }>(`${API}?q=${encodeURIComponent(q)}&fields=files(id)&orderBy=createdTime&${ALL_DRIVES}`, {}, "write");
  return found.files[0]?.id ?? null;
}

/** Whether any of these locations has uploaded clips for a script. */
export async function hasClips(script: Script, locations: string[]): Promise<boolean> {
  if (!uploadsEnabled()) return false;
  const checks = await Promise.all(
    locations.map(async (location) => {
      if (isDemo) {
        const { scriptFolderIds } = await ensureFolders(location, script.month, [script], []);
        return (await listUploads(scriptFolderIds[script.id])).length > 0;
      }
      let id: string | null = config.uploadsFolderId;
      for (const name of [safeName(location), monthFolderName(script.month), scriptFolderName(script)]) {
        id = await existingFolder(id, name);
        if (!id) return false;
      }
      return (await listUploads(id)).length > 0;
    }),
  );
  return checks.some(Boolean);
}

/** The folder every upload goes under. */
export function uploadsRoot(): string {
  if (isDemo) return DEMO_ROOT;
  if (!config.uploadsFolderId) throw new Error("HUB_UPLOADS_FOLDER_ID is not set. See README → Video uploads and reviews.");
  return config.uploadsFolderId;
}

const sharedAlready = new Set<string>();

/** Gives each person at the location edit access to its folder. Failures are logged, not fatal. */
async function shareFolder(folderId: string, emails: string[]) {
  if (isDemo || !config.shareUploadFolders || !emails.length) return;
  const key = `${folderId}:${[...emails].sort().join(",")}`;
  if (sharedAlready.has(key)) return;

  const existing = await googleJson<{ permissions: { emailAddress?: string }[] }>(
    `${API}/${folderId}/permissions?supportsAllDrives=true&fields=permissions(emailAddress)&pageSize=100`,
    {},
    "write",
  );
  const have = new Set(existing.permissions.map((p) => p.emailAddress?.toLowerCase()));
  for (const email of emails.filter((e) => !have.has(e))) {
    const res = await googleFetch(
      `${API}/${folderId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
      { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ type: "user", role: "writer", emailAddress: email }) },
      "write",
    );
    if (!res.ok) console.warn(`Couldn't share upload folder ${folderId} with ${email}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  sharedAlready.add(key);
}

export interface UploadFolders {
  locationFolderId: string;
  monthFolderId: string;
  /** Keyed by script id. */
  scriptFolderIds: Record<string, string>;
}

/** Makes sure the location, month and script folders exist, and that the location's people can open them. */
export async function ensureFolders(location: string, month: string, scripts: Script[], shareWith: string[]): Promise<UploadFolders> {
  const root = uploadsRoot();
  const locationFolderId = await folderIn(root, safeName(location));
  await shareFolder(locationFolderId, shareWith).catch((error) => console.warn("Sharing the upload folder failed:", error));
  const monthFolderId = await folderIn(locationFolderId, monthFolderName(month));
  const ids = await Promise.all(scripts.map((s) => folderIn(monthFolderId, scriptFolderName(s))));
  return { locationFolderId, monthFolderId, scriptFolderIds: Object.fromEntries(scripts.map((s, i) => [s.id, ids[i]])) };
}

// ---- Files -----------------------------------------------------------------------

export async function listUploads(folderId: string): Promise<Upload[]> {
  if (isDemo) return demo.files.get(folderId) ?? [];
  const q = `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER}'`;
  const data = await googleJson<{ files: DriveUpload[] }>(
    `${API}?q=${encodeURIComponent(q)}&fields=files(${UPLOAD_FIELDS})&orderBy=createdTime desc&pageSize=200&${ALL_DRIVES}`,
    {},
    "write",
  );
  return data.files.map(toUpload);
}

interface DriveUpload {
  id: string;
  name: string;
  size?: string;
  mimeType: string;
  createdTime: string;
  appProperties?: Record<string, string>;
}

const UPLOAD_FIELDS = "id,name,size,mimeType,createdTime,appProperties";

function toUpload(f: DriveUpload): Upload {
  const p = f.appProperties ?? {};
  return {
    id: f.id,
    name: f.name,
    size: f.size ? Number(f.size) : null,
    mimeType: f.mimeType,
    createdTime: f.createdTime,
    uploadedBy: p.hubUploader,
    review: p.hubReview === "approved" || p.hubReview === "reshoot" ? p.hubReview : undefined,
    reviewNote: p.hubReviewNote || undefined,
    clip: p.hubClip === "talking" || p.hubClip === "broll" ? p.hubClip : undefined,
    job: p.hubJob ? { location: p.hubJob, product: p.hubProduct ?? "", town: p.hubTown ?? "", moment: p.hubMoment ?? "", consentBy: p.hubConsentBy ?? "" } : undefined,
  };
}

// ---- Job photos and B-roll, sent without a script -----------------------------------

const JOBS_FOLDER = "Job photos and B-roll";

/** Where a location's job photos go this month: <Location>/Job photos and B-roll/<2026-12 December>. */
export async function jobsFolder(location: string, month: string, shareWith: string[]): Promise<string> {
  const locationFolderId = await folderIn(uploadsRoot(), safeName(location));
  await shareFolder(locationFolderId, shareWith).catch((error) => console.warn("Sharing the upload folder failed:", error));
  return folderIn(await folderIn(locationFolderId, JOBS_FOLDER), monthFolderName(month));
}

/** The newest job photos and clips, from one location or all of them. */
export async function listJobs(location: string | null): Promise<Upload[]> {
  const mine = (u: Upload) => u.job && (!location || u.job.location.toLowerCase() === location.toLowerCase());
  if (isDemo) return [...demo.files.values()].flat().filter(mine).sort((a, b) => b.createdTime.localeCompare(a.createdTime));
  const where = location ? `appProperties has { key='hubJob' and value='${quote(location)}' }` : "appProperties has { key='hubJobFile' and value='1' }";
  const files: DriveUpload[] = [];
  let pageToken = "";
  do {
    const page = await googleJson<{ files: DriveUpload[]; nextPageToken?: string }>(
      `${API}?q=${encodeURIComponent(`${where} and trashed = false`)}&fields=nextPageToken,files(${UPLOAD_FIELDS})&orderBy=createdTime desc&pageSize=200&${ALL_DRIVES}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
      {},
      "write",
    );
    files.push(...page.files);
    pageToken = page.nextPageToken ?? "";
  } while (pageToken && files.length < 1000);
  return files.map(toUpload).filter(mine);
}

// ---- One file, and where it is --------------------------------------------------------

export interface StoredClip extends Upload {
  /** The folders it's in, from the location down: ["Vero Beach, FL", "2026-12 December", "Our favorite install"]. */
  path: string[];
  parentId: string;
}

const pathCache = new Map<string, Promise<string[] | null>>();

/** The names of the folders above a file, starting just under the uploads folder. Null if it isn't in there. */
async function pathOf(folderId: string, depth = 0): Promise<string[] | null> {
  if (folderId === uploadsRoot()) return [];
  if (depth > 8) return null;
  const hit = pathCache.get(folderId);
  if (hit) return hit;
  const path = (async () => {
    const folder = await googleJson<{ name: string; parents?: string[] }>(`${API}/${encodeURIComponent(folderId)}?fields=name,parents&supportsAllDrives=true`, {}, "write");
    const above = folder.parents?.[0] ? await pathOf(folder.parents[0], depth + 1) : null;
    return above && [...above, folder.name];
  })();
  pathCache.set(folderId, path);
  path.catch(() => pathCache.delete(folderId));
  return path;
}

/** An uploaded file and the folders it's in, or null if it isn't one of the hub's uploads. */
export async function findUpload(fileId: string): Promise<StoredClip | null> {
  if (isDemo) {
    const found = demoFind(fileId);
    return found && { ...found.file, path: demo.paths.get(found.folderId) ?? [], parentId: found.folderId };
  }
  const file = await googleJson<DriveUpload & { parents?: string[]; trashed?: boolean }>(
    `${API}/${encodeURIComponent(fileId)}?fields=${UPLOAD_FIELDS},parents,trashed&supportsAllDrives=true`,
    {},
    "write",
  ).catch(() => null);
  const parentId = file?.parents?.[0];
  if (!file || file.trashed || !parentId) return null;
  const path = await pathOf(parentId).catch(() => null);
  return path?.length ? { ...toUpload(file), path, parentId } : null;
}

/** True for the hub's own folders ("_Location documents" and so on), which have their own rules about who can look. */
export function isPrivatePath(path: string[]): boolean {
  return !path.length || path[0].startsWith("_");
}

async function setProperties(fileId: string, appProperties: Record<string, string | null>): Promise<boolean> {
  const res = await googleFetch(
    `${API}/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ appProperties }) },
    "write",
  );
  return res.ok;
}

/** Google allows 124 bytes for each of these, name and value together. */
function property(text: string, max = 100): string {
  return Buffer.from(text.trim()).subarray(0, max).toString("utf8").replace(/\uFFFD+$/, "");
}

/** Changes whether a clip is someone on camera or B-roll. */
export async function setClipKind(fileId: string, folderId: string, clip: ClipKind): Promise<boolean> {
  await checkNotViewing();
  const found = await findUpload(fileId);
  if (found?.parentId !== folderId) return false;
  if (isDemo) {
    demoFind(fileId)!.file.clip = clip;
    return true;
  }
  return setProperties(fileId, { hubClip: clip });
}

/** Notes are stored with the file in Drive, which caps each property at about 120 bytes. */
export const MAX_REVIEW_NOTE = 100;

/** Records HQ's review of an uploaded clip. Passing null clears it. Returns the clip, or null if it isn't one of the hub's. */
export async function setReview(fileId: string, review: "approved" | "reshoot" | null, note: string): Promise<StoredClip | null> {
  await checkNotViewing();
  const clip = await findUpload(fileId);
  if (!clip || isPrivatePath(clip.path)) return null;
  const trimmed = property(note, MAX_REVIEW_NOTE);
  const next = { ...clip, review: review ?? undefined, reviewNote: (review && trimmed) || undefined };
  if (isDemo) {
    const { file } = demoFind(fileId)!;
    file.review = next.review;
    file.reviewNote = next.reviewNote;
    return next;
  }
  return (await setProperties(fileId, { hubReview: review, hubReviewNote: next.reviewNote ?? null })) ? next : null;
}

/** People choose what they upload, so only real photo and video types are shown in the browser. Anything else just downloads. */
function playableType(type: string): string {
  return /^(video\/[\w.+-]+|image\/(jpeg|png|webp|gif|heic|heif))\b/i.test(type) ? type : "application/octet-stream";
}

/** Streams an uploaded file. The caller checks that the person may see it. */
export async function streamUpload(file: Pick<Upload, "id" | "mimeType">, range: string | null): Promise<Response | null> {
  if (isDemo) return demoStream(file, range);
  const res = await googleFetch(
    `${API}/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`,
    { headers: range ? { Range: range } : {} },
    "write",
  );
  if (!res.ok && res.status !== 206) return null;
  const headers = new Headers({ "Content-Type": playableType(res.headers.get("Content-Type") ?? file.mimeType), "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" });
  for (const h of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers });
}

function demoStream(file: Pick<Upload, "id" | "mimeType">, range: string | null): Response | null {
  const bytes = demo.bytes.get(file.id);
  if (!bytes) return null;
  const m = range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = m ? Number(m[1]) : 0;
  const end = m?.[2] ? Math.min(Number(m[2]), bytes.length - 1) : bytes.length - 1;
  const headers = { "Content-Type": playableType(file.mimeType), "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1), "Cache-Control": "private, no-store" };
  const body = bytes.slice(start, end + 1) as Uint8Array<ArrayBuffer>;
  return m
    ? new Response(body, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${bytes.length}` } })
    : new Response(body, { headers });
}

/** Whether there's anything to play. Demo mode's sample clips are only names. */
export function canPlay(file: Pick<Upload, "id">): boolean {
  return !isDemo || demo.bytes.has(file.id);
}

/** What the hub notes on a file as it's uploaded. */
export interface UploadExtra {
  clip?: ClipKind;
  job?: JobDetails;
}

function extraProperties({ clip, job }: UploadExtra): Record<string, string> {
  return {
    ...(clip ? { hubClip: clip } : {}),
    ...(job
      ? {
          hubJobFile: "1",
          hubJob: property(job.location),
          hubProduct: property(job.product),
          hubTown: property(job.town),
          hubMoment: property(job.moment),
          hubConsentBy: property(job.consentBy),
        }
      : {}),
  };
}

/**
 * Starts a resumable upload into a script folder and returns the session URL that the
 * file's bytes are sent to. Sending `Origin` lets the browser upload straight to Google;
 * if the browser can't, it falls back to sending chunks through the hub.
 */
export async function startUpload(
  folderId: string,
  file: { name: string; size: number; type: string },
  uploader: { email: string; name: string },
  origin: string | null,
  extra: UploadExtra = {},
): Promise<string> {
  await checkNotViewing();
  if (isDemo) {
    const id = randomUUID();
    demo.sessions.set(id, { folderId, name: file.name, size: file.size, mimeType: file.type, received: 0, uploadedBy: uploader.name, extra, chunks: [] });
    return `demo:${id}`;
  }
  const headers: Record<string, string> = {
    ...JSON_HEADERS,
    "X-Upload-Content-Type": file.type || "application/octet-stream",
    "X-Upload-Content-Length": String(file.size),
  };
  if (origin) headers.Origin = origin;
  const res = await googleFetch(
    `${UPLOAD_API}?uploadType=resumable&supportsAllDrives=true&fields=id,name`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: file.name,
        parents: [folderId],
        description: `Uploaded by ${uploader.name} (${uploader.email}) through the Marketing Hub.`,
        // appProperties keys plus values are limited to 124 bytes each.
        appProperties: { hubUploader: property(uploader.name), hubUploaderEmail: property(uploader.email), ...extraProperties(extra) },
      }),
    },
    "write",
  );
  const sessionUrl = res.headers.get("Location");
  if (!res.ok || !sessionUrl) {
    throw new Error(`Google Drive didn't start the upload (${res.status}): ${(await res.text()).slice(0, 300)}`);
  }
  return sessionUrl;
}

export interface ChunkResult {
  done: boolean;
  /** Where the next chunk should start. */
  nextOffset: number;
}

/**
 * Sends one chunk of a resumable upload. `contentRange` is "bytes start-end/total".
 * "bytes *\/total" with an empty body asks how much Google has received, for resuming after an error.
 */
export async function sendChunk(sessionUrl: string, chunk: ArrayBuffer, contentRange: string): Promise<ChunkResult> {
  const status = contentRange.match(/^bytes \*\/(\d+)$/);
  if (status) {
    if (isDemo) {
      const session = demo.sessions.get(sessionUrl.slice("demo:".length));
      return session ? { done: false, nextOffset: session.received } : { done: true, nextOffset: Number(status[1]) };
    }
    const res = await fetch(sessionUrl, { method: "PUT", headers: { "Content-Range": contentRange }, redirect: "manual", cache: "no-store" });
    if (res.status === 200 || res.status === 201) return { done: true, nextOffset: Number(status[1]) };
    if (res.status !== 308) throw new Error(`Google Drive couldn't report upload progress (${res.status})`);
    const received = res.headers.get("Range")?.match(/bytes=0-(\d+)/);
    return { done: false, nextOffset: received ? Number(received[1]) + 1 : 0 };
  }

  const range = contentRange.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if (!range) throw new Error("Bad Content-Range");
  const [start, end, total] = range.slice(1).map(Number);
  if (end - start + 1 !== chunk.byteLength) throw new Error("Chunk size doesn't match its Content-Range");

  if (isDemo) {
    const session = demo.sessions.get(sessionUrl.slice("demo:".length));
    if (!session || session.received !== start || session.size !== total) throw new Error("Unknown or out-of-order upload");
    session.received = end + 1;
    if (total <= DEMO_KEEP_BYTES) session.chunks.push(new Uint8Array(chunk));
    if (session.received < total) return { done: false, nextOffset: session.received };
    const list = demo.files.get(session.folderId) ?? [];
    const id = randomUUID();
    list.unshift({ id, name: session.name, size: total, mimeType: session.mimeType, createdTime: new Date().toISOString(), uploadedBy: session.uploadedBy, ...session.extra });
    demo.files.set(session.folderId, list);
    if (session.chunks.length) demo.bytes.set(id, new Uint8Array(Buffer.concat(session.chunks)));
    demo.sessions.delete(sessionUrl.slice("demo:".length));
    return { done: true, nextOffset: total };
  }

  // 308 means "keep going" here, not a redirect, so don't let fetch follow it.
  const res = await fetch(sessionUrl, { method: "PUT", headers: { "Content-Range": contentRange }, body: chunk, redirect: "manual", cache: "no-store" });
  if (res.status === 200 || res.status === 201) return { done: true, nextOffset: total };
  if (res.status === 308) {
    const received = res.headers.get("Range")?.match(/bytes=0-(\d+)/);
    return { done: false, nextOffset: received ? Number(received[1]) + 1 : 0 };
  }
  throw new Error(`Google Drive rejected the chunk (${res.status}): ${(await res.text()).slice(0, 200)}`);
}

/** Moves an upload to the trash, but only if it's in the expected script folder. */
export async function trashUpload(fileId: string, folderId: string): Promise<boolean> {
  await checkNotViewing();
  if (isDemo) {
    const list = demo.files.get(folderId) ?? [];
    const next = list.filter((f) => f.id !== fileId);
    demo.files.set(folderId, next);
    demo.bytes.delete(fileId);
    return next.length !== list.length;
  }
  const file = await googleJson<{ parents?: string[] }>(`${API}/${encodeURIComponent(fileId)}?fields=parents&supportsAllDrives=true`, {}, "write").catch(() => null);
  if (!file?.parents?.includes(folderId)) return false;
  const res = await googleFetch(
    `${API}/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ trashed: true }) },
    "write",
  );
  return res.ok;
}
