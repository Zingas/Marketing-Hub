import "server-only";
import { config, isDemo } from "./config";
import { googleFetch, googleJson } from "./google";
import type { LocationDoc } from "./types";
import { folderIn, listUploads, safeName, trashUpload } from "./uploads";
import { checkNotViewing } from "./view-as";

// Files HQ keeps for one location, in the uploads Shared Drive, in folders that are NOT shared
// with franchisees:
//   <uploads Shared Drive>/_Location documents/<Location>/<files>   the year-one plan and other private papers
//   <uploads Shared Drive>/_Location shelf/<Location>/<files>       its own logo, wrap, sign and card files
// Franchisees only ever see these through the hub, which checks their location.
// HUB_LOCATION_DOCS_FOLDER_ID can point the documents somewhere else instead.

export type Shelf = "docs" | "shelf";

const API = "https://www.googleapis.com/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
const ALL_DRIVES = "supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives";
const JSON_HEADERS = { "Content-Type": "application/json; charset=UTF-8" };
const FOLDER_NAMES: Record<Shelf, string> = { docs: "_Location documents", shelf: "_Location shelf" };

export function docsEnabled() {
  return isDemo || Boolean(config.locationDocsFolderId || config.uploadsFolderId);
}

async function docsRoot(shelf: Shelf): Promise<string> {
  if (shelf === "docs" && config.locationDocsFolderId) return config.locationDocsFolderId;
  if (!config.uploadsFolderId) throw new Error("Set HUB_UPLOADS_FOLDER_ID (or HUB_LOCATION_DOCS_FOLDER_ID) to store location documents.");
  return folderIn(config.uploadsFolderId, FOLDER_NAMES[shelf]);
}

/** The location's folder for these files, created if needed. */
export async function docsFolder(location: string, shelf: Shelf = "docs"): Promise<string> {
  if (isDemo) return `demo-${shelf}-${location}`;
  return folderIn(await docsRoot(shelf), safeName(location));
}

// ---- Demo mode -------------------------------------------------------------------

const demoGlobal = globalThis as typeof globalThis & { __hubDemoDocs?: Map<string, LocationDoc[]> };
const demoDocs = (demoGlobal.__hubDemoDocs ??= new Map<string, LocationDoc[]>());

const demoFile = (id: string, name: string, size: number, pinned = false): LocationDoc => ({
  id,
  name,
  mimeType: name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".png") ? "image/png" : "application/postscript",
  size,
  modifiedTime: "2026-12-10T15:00:00Z",
  pinned,
  hidden: false,
});

function demoStart(location: string, shelf: Shelf): LocationDoc[] {
  if (shelf === "docs") return [demoFile(`demo-plan-${location}`, "Year-one marketing plan.pdf", 4_200_000, true)];
  if (!/^vero/i.test(location)) return [];
  return [
    demoFile("demo-shelf-logo", "Zingas of Vero Beach logo.png", 180_000),
    demoFile("demo-shelf-sign", "Vero Beach yard sign 18x24.pdf", 2_600_000),
    demoFile("demo-shelf-card", "Vero Beach business cards.pdf", 900_000),
  ];
}

async function demoList(location: string, shelf: Shelf): Promise<LocationDoc[]> {
  const key = `${shelf}/${location}`;
  if (!demoDocs.has(key)) demoDocs.set(key, demoStart(location, shelf));
  const list = demoDocs.get(key)!;
  // Files uploaded through the hub in demo mode land in the demo uploads store.
  for (const u of await listUploads(await docsFolder(location, shelf))) {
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
export async function listDocs(location: string, includeHidden = false, shelf: Shelf = "docs"): Promise<LocationDoc[]> {
  const all = isDemo
    ? await demoList(location, shelf)
    : await (async () => {
        const folderId = await docsFolder(location, shelf);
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

/** The files made for one location, or null if Drive can't be read, so the page around them still opens. */
export async function readShelf(location: string): Promise<LocationDoc[] | null> {
  return listDocs(location, false, "shelf").catch((error) => {
    console.error("Shelf unavailable:", error);
    return null;
  });
}

/** The document, if it's in this location's folder. */
async function docIn(location: string, fileId: string, shelf: Shelf): Promise<LocationDoc | null> {
  if (isDemo) return (await demoList(location, shelf)).find((d) => d.id === fileId) ?? null;
  const folderId = await docsFolder(location, shelf);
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
  await checkNotViewing();
  const doc = await docIn(location, fileId, "docs");
  if (!doc) return false;
  if (isDemo) {
    doc[flag] = on;
    return true;
  }
  const key = flag === "pinned" ? "hubPinned" : "hubHidden";
  await patch(fileId, { appProperties: { [key]: on ? "1" : null } });
  return true;
}

export async function trashDoc(location: string, fileId: string, shelf: Shelf = "docs"): Promise<boolean> {
  await checkNotViewing();
  const doc = await docIn(location, fileId, shelf);
  if (!doc) return false;
  if (isDemo) {
    await trashUpload(fileId, await docsFolder(location, shelf));
    demoDocs.set(`${shelf}/${location}`, (await demoList(location, shelf)).filter((d) => d.id !== fileId));
    return true;
  }
  await patch(fileId, { trashed: true });
  return true;
}

// ---- Serving ----------------------------------------------------------------------

/** Streams a document. Google Docs, Sheets and Slides come out as PDF. Null if it isn't this location's. */
export async function streamDoc(location: string, fileId: string, range: string | null, shelf: Shelf = "docs"): Promise<{ res: Response; doc: LocationDoc } | null> {
  const doc = await docIn(location, fileId, shelf);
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
