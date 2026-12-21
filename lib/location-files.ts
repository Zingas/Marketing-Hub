import "server-only";
import { config, isDemo } from "./config";
import { googleFetch, googleJson } from "./google";
import type { LocationDoc } from "./types";
import { folderIn, listUploads, safeName, trashUpload } from "./uploads";

// Each location's private documents (the year-one plan and anything else HQ adds) live in
// the uploads Shared Drive, in a folder that is NOT shared with franchisees:
//   <uploads Shared Drive>/_Location documents/<Location>/<files>
// Franchisees only ever see these through the hub, which checks their location.
// HUB_LOCATION_DOCS_FOLDER_ID can point somewhere else instead.

const API = "https://www.googleapis.com/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
const ALL_DRIVES = "supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives";
const JSON_HEADERS = { "Content-Type": "application/json; charset=UTF-8" };
const DOCS_FOLDER_NAME = "_Location documents";

export function docsEnabled() {
  return isDemo || Boolean(config.locationDocsFolderId || config.uploadsFolderId);
}

async function docsRoot(): Promise<string> {
  if (config.locationDocsFolderId) return config.locationDocsFolderId;
  if (!config.uploadsFolderId) throw new Error("Set HUB_UPLOADS_FOLDER_ID (or HUB_LOCATION_DOCS_FOLDER_ID) to store location documents.");
  return folderIn(config.uploadsFolderId, DOCS_FOLDER_NAME);
}

/** The location's documents folder, created if needed. */
export async function docsFolder(location: string): Promise<string> {
  if (isDemo) return `demo-docs-${location}`;
  return folderIn(await docsRoot(), safeName(location));
}

// ---- Demo mode -------------------------------------------------------------------

const demoDocs = new Map<string, LocationDoc[]>();

async function demoList(location: string): Promise<LocationDoc[]> {
  if (!demoDocs.has(location)) {
    demoDocs.set(location, [
      {
        id: `demo-plan-${location}`,
        name: "Year-one marketing plan.pdf",
        mimeType: "application/pdf",
        size: 4_200_000,
        modifiedTime: "2026-12-10T15:00:00Z",
        pinned: true,
        hidden: false,
      },
    ]);
  }
  const list = demoDocs.get(location)!;
  // Files uploaded through the hub in demo mode land in the demo uploads store.
  for (const u of await listUploads(await docsFolder(location))) {
    if (!list.some((d) => d.id === u.id)) {
      list.push({ id: u.id, name: u.name, mimeType: u.mimeType, size: u.size, modifiedTime: u.createdTime, pinned: false, hidden: false });
    }
  }
  return list;
}

// ---- Reading ----------------------------------------------------------------------

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime: string;
  parents?: string[];
  appProperties?: Record<string, string>;
}

const toDoc = (f: DriveFile): LocationDoc => ({
  id: f.id,
  name: f.name,
  mimeType: f.mimeType,
  size: f.size ? Number(f.size) : null,
  modifiedTime: f.modifiedTime,
  pinned: f.appProperties?.hubPinned === "1",
  hidden: f.appProperties?.hubHidden === "1" || f.name.startsWith("_"),
});

/** Pinned first, then newest. Hidden files are left out unless `includeHidden`. */
export async function listDocs(location: string, includeHidden = false): Promise<LocationDoc[]> {
  const all = isDemo
    ? await demoList(location)
    : await (async () => {
        const folderId = await docsFolder(location);
        const q = `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER}'`;
        const data = await googleJson<{ files: DriveFile[] }>(
          `${API}?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,size,modifiedTime,appProperties)&pageSize=200&${ALL_DRIVES}`,
          {},
          "write",
        );
        return data.files.map(toDoc);
      })();
  return all
    .filter((d) => includeHidden || !d.hidden)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.modifiedTime.localeCompare(a.modifiedTime));
}

/** The document, if it's in this location's folder. */
async function docIn(location: string, fileId: string): Promise<LocationDoc | null> {
  if (isDemo) return (await demoList(location)).find((d) => d.id === fileId) ?? null;
  const folderId = await docsFolder(location);
  const file = await googleJson<DriveFile>(
    `${API}/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,parents,appProperties,trashed&supportsAllDrives=true`,
    {},
    "write",
  ).catch(() => null);
  if (!file || !file.parents?.includes(folderId) || (file as { trashed?: boolean }).trashed) return null;
  return toDoc(file);
}

// ---- Changes (admins only; the caller checks) ---------------------------------------

async function patch(fileId: string, body: object) {
  const res = await googleFetch(
    `${API}/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify(body) },
    "write",
  );
  if (!res.ok) throw new Error(`Google Drive didn't save the change (${res.status}).`);
}

export async function setDocFlag(location: string, fileId: string, flag: "pinned" | "hidden", on: boolean): Promise<boolean> {
  const doc = await docIn(location, fileId);
  if (!doc) return false;
  if (isDemo) {
    doc[flag] = on;
    return true;
  }
  const key = flag === "pinned" ? "hubPinned" : "hubHidden";
  await patch(fileId, { appProperties: { [key]: on ? "1" : null } });
  return true;
}

export async function trashDoc(location: string, fileId: string): Promise<boolean> {
  const doc = await docIn(location, fileId);
  if (!doc) return false;
  if (isDemo) {
    await trashUpload(fileId, await docsFolder(location));
    demoDocs.set(location, (await demoList(location)).filter((d) => d.id !== fileId));
    return true;
  }
  await patch(fileId, { trashed: true });
  return true;
}

// ---- Serving ----------------------------------------------------------------------

/** Streams a document. Google Docs, Sheets and Slides come out as PDF. Null if it isn't this location's. */
export async function streamDoc(location: string, fileId: string, range: string | null): Promise<{ res: Response; doc: LocationDoc } | null> {
  const doc = await docIn(location, fileId);
  if (!doc) return null;
  if (isDemo) {
    return { doc, res: new Response(`This is a demo file standing in for "${doc.name}".\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } }) };
  }
  const res = doc.mimeType.startsWith("application/vnd.google-apps.")
    ? await googleFetch(`${API}/${encodeURIComponent(fileId)}/export?mimeType=application%2Fpdf`, {}, "write")
    : await googleFetch(`${API}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, { headers: range ? { Range: range } : {} }, "write");
  return { doc, res };
}

/** Drive link for admins. */
export function docsFolderLink(folderId: string) {
  return isDemo ? null : `https://drive.google.com/drive/folders/${folderId}`;
}
