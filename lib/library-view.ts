import { displayName, isPhotographic } from "./assets";
import { splitList } from "./names";
import type { Records } from "./tables";
import type { Asset, Folder, HubIndex } from "./types";

// HQ's layer over the Drive folder: names, tags, end dates and the wrap sign-off. The files in
// Drive are never touched. Pure, so it can be tested without Google (tests/library.test.ts).

type Details = Pick<Records, "files" | "wraps">;

/** A file leaves the library the day after its end date. */
export const hasEnded = (ends: string | undefined, today: string) => Boolean(ends && ends < today);

export const currentWrap = (records: Pick<Records, "wraps">) => records.wraps.filter((w) => w.status === "Current");

function inWrapFolder(index: HubIndex, folderId: string): boolean {
  for (let f: Folder | undefined = index.folders[folderId]; f && f.parentId; f = index.folders[f.parentId]) {
    if (/\bwraps?\b/i.test(f.name)) return true;
  }
  return false;
}

/** The files HQ can sign off as the current wrap. */
export function wrapFiles(index: HubIndex): Asset[] {
  return Object.values(index.assets).filter((a) => inWrapFolder(index, a.folderId));
}

/**
 * Once HQ has signed off a wrap, every other file in a wrap folder, and every file from an
 * older sign-off, is an old version that only HQ can open.
 */
export function lockedWraps(index: HubIndex, records: Pick<Records, "wraps">): Set<string> {
  const current = new Set(currentWrap(records).map((w) => w.file));
  if (!current.size) return new Set();
  return new Set([...wrapFiles(index).map((a) => a.id), ...records.wraps.map((w) => w.file)].filter((id) => !current.has(id)));
}

/** The library as people see it: HQ's names and tags on, ended files out, old wraps marked. */
export function libraryView(index: HubIndex, records: Details, today: string, options: { withEnded?: boolean } = {}): HubIndex {
  const details = new Map(records.files.map((f) => [f.id, f]));
  const locked = lockedWraps(index, records);
  if (!details.size && !locked.size) return index;

  const assets: Record<string, Asset> = {};
  for (const a of Object.values(index.assets)) {
    const d = details.get(a.id);
    if (!options.withEnded && hasEnded(d?.ends, today)) continue;
    if (!d && !locked.has(a.id)) {
      assets[a.id] = a;
      continue;
    }
    assets[a.id] = {
      ...a,
      // The hub's name replaces the file's, but it keeps its type so downloads still open.
      name: d?.name ? (a.ext ? `${d.name}.${a.ext}` : d.name) : a.name,
      fileName: a.name,
      products: splitList(d?.products ?? ""),
      setting: d?.setting || undefined,
      tags: splitList(d?.tags ?? ""),
      ends: d?.ends || undefined,
      locked: locked.has(a.id) || undefined,
    };
  }

  const folders: Record<string, Folder> = {};
  for (const f of Object.values(index.folders)) folders[f.id] = { ...f, assetIds: f.assetIds.filter((id) => assets[id]) };
  const count = (id: string): number => {
    const f = folders[id];
    f.totalAssets = f.assetIds.length + f.folderIds.reduce((n, child) => n + count(child), 0);
    return f.totalAssets;
  };
  count(index.rootId);
  return { ...index, folders, assets };
}

/** What someone could look for a file by, beyond its name and folder. */
export const searchWords = (a: Asset) => [displayName(a.fileName ?? ""), ...(a.products ?? []), a.setting ?? "", ...(a.tags ?? [])].join(" ");

/** The folder itself and everything under it. */
export function isUnder(index: HubIndex, folderId: string, top: string): boolean {
  for (let f: Folder | undefined = index.folders[folderId]; f; f = f.parentId ? index.folders[f.parentId] : undefined) if (f.id === top) return true;
  return false;
}

const plainWords = (s: string) => ` ${s.toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Whether a folder, or one it's inside, is named for one location, like "Zingas of Omaha Logo Files". */
function isForOneLocation(index: HubIndex, folderId: string, locations: string[]): boolean {
  const names = locations.map(plainWords).filter((n) => n.trim());
  for (let f: Folder | undefined = index.folders[folderId]; f && f.parentId; f = index.folders[f.parentId]) {
    const name = plainWords(f.name);
    if (name.includes(" zingas of ") || names.some((n) => name.includes(n))) return true;
  }
  return false;
}

/**
 * The folder of logos every location uses. Of the folders with "logo" in the name, it's the one holding
 * the most images directly, so a parent like "Logos & Brand" (PDFs, subfolders) doesn't win over its
 * "Logos" subfolder. One location's own logos are never offered to the others.
 */
export function sharedLogoFolder(index: HubIndex, locations: string[]): Folder | undefined {
  const images = (f: Folder) => f.assetIds.filter((id) => index.assets[id].kind === "image").length;
  return Object.values(index.folders)
    .filter((f) => f.parentId && /logo/i.test(f.name) && images(f) > 0 && !isForOneLocation(index, f.id, locations))
    .sort((a, b) => images(b) - images(a))[0];
}

/** Photos and videos with a preview that have no product or setting yet, leaving out those with a suggestion to check. */
export function needsTags(index: HubIndex, records: Pick<Records, "files">, folder = ""): Asset[] {
  const details = new Map(records.files.map((f) => [f.id, f]));
  return Object.values(index.assets)
    .filter((a) => {
      const d = details.get(a.id);
      return (a.kind === "video" || isPhotographic(a)) && a.thumbnailLink && !d?.products && !d?.setting && d?.suggestion !== "Waiting" && (!folder || isUnder(index, a.folderId, folder));
    })
    .sort((a, b) => a.folderId.localeCompare(b.folderId) || a.name.localeCompare(b.name));
}
