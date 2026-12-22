import "server-only";
import { today } from "./dates";
import { getIndex } from "./drive";
import { libraryView } from "./library-view";
import { can } from "./permissions";
import { getRecordsOrEmpty } from "./records";
import type { Asset, HubIndex, Viewer } from "./types";

// The library every page and download goes through. HQ's changes show up within half a minute.

const RECORDS_MS = 30_000;

export async function getLibrary(): Promise<HubIndex> {
  const [index, records] = await Promise.all([getIndex(), getRecordsOrEmpty(RECORDS_MS)]);
  return libraryView(index, records, today());
}

/** One file this person may open, or why they can't. HQ can still open ended files and old wraps. */
export async function libraryFile(viewer: Viewer, id: string): Promise<Asset | "missing" | "locked"> {
  if (!can(viewer, "hub")) return "missing";
  const hq = can(viewer, "hq");
  const [index, records] = await Promise.all([getIndex(), getRecordsOrEmpty(RECORDS_MS)]);
  const asset = libraryView(index, records, today(), { withEnded: hq }).assets[id];
  if (!asset) return "missing";
  return asset.locked && !hq ? "locked" : asset;
}

export const savedId = (email: string, file: string) => `${email.toLowerCase()}/${file}`;

/** The files a person has saved. */
export async function savedFiles(viewer: Viewer, maxAgeMs = RECORDS_MS): Promise<string[]> {
  const email = viewer.email.toLowerCase();
  return (await getRecordsOrEmpty(maxAgeMs)).saved.filter((s) => s.email === email).map((s) => s.file);
}
